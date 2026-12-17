/**
 * Recurring Event Series De-Saturation & Multi-Chapter Grouping Utilities
 * Keeps /events, Home sidebar, and MapView crisp instead of repeating 25+ weekly rows.
 */

import { cleanLocationName } from './location';
import { parseEventDateTime } from './calendar';

function normalizeSeriesTitle(title) {
  const cleaned = String(title || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  // Group generic "weekly session" / "weekly cold water dip" within the same club+time+venue
  if (/^weekly\b/.test(cleaned)) {
    return '__weekly_session__';
  }
  return cleaned;
}

function getEventTimestamp(ev) {
  const dt = parseEventDateTime(ev?.date, ev?.time);
  return dt ? dt.getTime() : Number.MAX_SAFE_INTEGER;
}

function detectCadenceLabel(sortedGroup) {
  if (!Array.isArray(sortedGroup) || sortedGroup.length < 2) return '';
  const t0 = getEventTimestamp(sortedGroup[0]);
  const t1 = getEventTimestamp(sortedGroup[1]);
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0) return 'Recurring';
  const diffDays = Math.round((t1 - t0) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) return 'Daily';
  if (diffDays >= 6 && diffDays <= 8) return 'Weekly';
  if (diffDays >= 13 && diffDays <= 15) return 'Fortnightly';
  if (diffDays >= 27 && diffDays <= 32) return 'Monthly';
  return 'Recurring';
}

/**
 * Collapses repeating upcoming occurrences of the same event into one representative entry
 * (the soonest upcoming date) annotated with `_seriesCount`, `_moreDatesCount`, `_cadenceLabel`,
 * and `_seriesDates` so users can inspect or jump to future dates without saturating the feed.
 */
export function collapseRecurringEvents(eventsList = []) {
  if (!Array.isArray(eventsList) || eventsList.length === 0) return [];

  const groups = new Map();
  const orderedKeys = [];

  for (const ev of eventsList) {
    if (!ev) continue;
    const commKey = ev.communityId || ev.community_id || 'solo';
    const titleKey = normalizeSeriesTitle(ev.title);
    const timeKey = String(ev.time || '').trim().slice(0, 5);
    // Group by community + normalized title + time (handles seasonal spot swaps like Hampstead Lido -> Pond)
    const seriesKey = `${commKey}::${titleKey}::${timeKey}`;
    if (!groups.has(seriesKey)) {
      groups.set(seriesKey, []);
      orderedKeys.push(seriesKey);
    }
    groups.get(seriesKey).push(ev);
  }

  const collapsed = [];
  for (const key of orderedKeys) {
    const items = groups.get(key);
    if (!items || items.length === 0) continue;
    items.sort((a, b) => getEventTimestamp(a) - getEventTimestamp(b));

    const primary = items[0];
    if (items.length === 1) {
      collapsed.push({
        ...primary,
        _seriesKey: key,
        _seriesCount: 1,
        _moreDatesCount: 0,
        _cadenceLabel: '',
        _seriesDates: [],
      });
      continue;
    }

    // Prefer a more descriptive title if the first occurrence is generic "Weekly Session" and later ones have a richer title
    const richer = items.find((i) => i.title && i.title.toLowerCase() !== 'weekly session');
    const cadenceLabel = detectCadenceLabel(items);

    collapsed.push({
      ...primary,
      title: primary.title?.toLowerCase() === 'weekly session' && richer ? richer.title : primary.title,
      _seriesKey: key,
      _seriesCount: items.length,
      _moreDatesCount: items.length - 1,
      _cadenceLabel: cadenceLabel,
      _seriesDates: items.map((item) => ({
        id: item.id,
        date: item.date,
        time: item.time,
        location: cleanLocationName(item.location),
      })),
    });
  }

  return collapsed;
}

/**
 * In broad "All UK" mode (no local radius filter or search query), collapses multi-chapter
 * sister events sharing the same parent chapter network (e.g., all 8 Ice Breakers UK chapters)
 * into one primary card with `_networkChapters` metadata so a single multi-town brand never
 * dominates the top of the national /events feed.
 */
export function groupNetworkEventsForNationalView(collapsedEvents = [], communities = []) {
  if (!Array.isArray(collapsedEvents) || collapsedEvents.length === 0) return [];
  const commById = new Map((communities || []).map((c) => [c.id, c]));

  const networkBuckets = new Map();
  const output = [];

  for (const ev of collapsedEvents) {
    const comm = commById.get(ev.communityId || ev.community_id);
    const rootId = comm?.parent_community_id || comm?.id || null;
    if (!rootId) {
      output.push(ev);
      continue;
    }

    // Check if this community is actually part of a multi-chapter network (has a parent or children)
    const isNetwork =
      Boolean(comm?.parent_community_id) ||
      (communities || []).some((c) => c.parent_community_id === rootId);

    if (!isNetwork) {
      output.push(ev);
      continue;
    }

    const bucketKey = `${rootId}::${normalizeSeriesTitle(ev.title)}`;
    if (!networkBuckets.has(bucketKey)) {
      const entry = {
        ...ev,
        _networkRootId: rootId,
        _networkChapters: [
          {
            eventId: ev.id,
            communityId: comm?.id,
            communityName: comm?.name || 'Local Chapter',
            location: cleanLocationName(ev.location || comm?.location_name || comm?.location),
            date: ev.date,
            time: ev.time,
            seriesCount: ev._seriesCount || 1,
          },
        ],
      };
      networkBuckets.set(bucketKey, entry);
      output.push(entry);
    } else {
      const existing = networkBuckets.get(bucketKey);
      existing._networkChapters.push({
        eventId: ev.id,
        communityId: comm?.id,
        communityName: comm?.name || 'Local Chapter',
        location: cleanLocationName(ev.location || comm?.location_name || comm?.location),
        date: ev.date,
        time: ev.time,
        seriesCount: ev._seriesCount || 1,
      });
    }
  }

  return output;
}
