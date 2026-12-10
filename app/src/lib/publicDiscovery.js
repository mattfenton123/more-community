import { supabase } from './supabaseClient';
import { isEventUpcoming } from './calendar';
import { cleanLocationName, getCommunityLocation, getCommunitySearchText } from './location';
import { getCommunityPath } from './communityLinks';
import { SITE_ORIGIN, getEventPath } from './eventLinks';
import { stripExperienceMeta } from './experiencePricing';

function stripEmojiPrefix(text) {
  return String(text || '')
    .replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\u200d\ufe0f\s]+/gu, '')
    .trim();
}

export function extractCleanTags(tags) {
  if (!Array.isArray(tags)) return [];
  return tags
    .map((t) => String(t || '').trim())
    .filter((t) => t && !t.startsWith('__cfg:'))
    .map(stripEmojiPrefix)
    .filter(Boolean);
}

export function formatPublicLocation(rawLocation, community = null) {
  const cleaned = cleanLocationName(rawLocation || '')
    .replace(/,\s*,+/g, ',')
    .replace(/\s+/g, ' ')
    .trim();
  const lower = cleaned.toLowerCase();

  if (
    !cleaned ||
    lower === 'my local area' ||
    lower === 'global' ||
    lower === 'various locations' ||
    lower === 'various locations - check events'
  ) {
    if (community) {
      const resolved = getCommunityLocation({ ...community, location_name: '' });
      if (resolved && resolved.toLowerCase() !== 'my local area') {
        return resolved;
      }
    }
    return 'Tunbridge Wells & Kent';
  }
  return cleaned;
}

function summarize(text, maxLen = 220) {
  const clean = stripExperienceMeta(String(text || ''))
    .replace(/\[[^\]]+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen - 3).trimEnd() + '...';
}

function isPublicCommunity(c) {
  if (!c?.id || !c?.name) return false;
  if (c.id === 'more-leaders-network') return false;
  if (c.is_banned || c.is_private) return false;
  if (c.visibility && c.visibility !== 'public') return false;
  return true;
}

function toAbsoluteUrl(baseUrl, pathOrUrl) {
  if (!pathOrUrl) return null;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${baseUrl}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
}

export async function loadPublicDiscoveryData(options = {}) {
  const baseUrl = (options.baseUrl || process.env.NEXT_PUBLIC_BASE_URL || SITE_ORIGIN).replace(/\/$/, '');
  const todayIso = new Date().toISOString().split('T')[0];

  const [{ data: commRows, error: commErr }, { data: eventRows, error: eventErr }] = await Promise.all([
    supabase
      .from('communities')
      .select('id, name, description, category, tags, location_name, image, cover_image, verified, featured, visibility, is_private, is_banned, created_at')
      .limit(200),
    supabase
      .from('events')
      .select('id, community_id, title, description, date, time, location, image, status, max_capacity, ticket_price')
      .eq('status', 'published')
      .gte('date', todayIso)
      .order('date', { ascending: true })
      .order('time', { ascending: true })
      .limit(200),
  ]);

  if (commErr) console.error('Public discovery communities error:', commErr.message);
  if (eventErr) console.error('Public discovery events error:', eventErr.message);

  const publicComms = (commRows || []).filter(isPublicCommunity);
  const commById = new Map(publicComms.map((c) => [c.id, c]));
  const publicCommIds = publicComms.map((c) => c.id);

  const upcomingEvents = (eventRows || []).filter((e) => {
    if (!e?.id || !e?.title) return false;
    if (/^\s*test\b/i.test(String(e.title))) return false;
    if (!isEventUpcoming(e)) return false;
    if (e.community_id && !commById.has(e.community_id)) return false;
    return true;
  });

  const eventIds = upcomingEvents.map((e) => e.id);
  const memberCounts = {};
  const rsvpCounts = {};

  const [memRes, rsvpRes] = await Promise.all([
    publicCommIds.length > 0
      ? supabase.from('community_memberships').select('community_id').in('community_id', publicCommIds)
      : Promise.resolve({ data: [] }),
    eventIds.length > 0
      ? supabase.from('event_rsvps').select('event_id, status').in('event_id', eventIds)
      : Promise.resolve({ data: [] }),
  ]);

  for (const m of memRes?.data || []) {
    if (m.community_id) {
      memberCounts[m.community_id] = (memberCounts[m.community_id] || 0) + 1;
    }
  }
  for (const r of rsvpRes?.data || []) {
    if (r.event_id && (!r.status || r.status === 'going' || r.status === 'checked_in')) {
      rsvpCounts[r.event_id] = (rsvpCounts[r.event_id] || 0) + 1;
    }
  }

  const upcomingByComm = {};
  for (const ev of upcomingEvents) {
    if (ev.community_id) {
      upcomingByComm[ev.community_id] = (upcomingByComm[ev.community_id] || 0) + 1;
    }
  }

  const serializedCommunities = [...publicComms]
    .sort((a, b) => {
      const f = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
      if (f !== 0) return f;
      const m = (memberCounts[b.id] || 0) - (memberCounts[a.id] || 0);
      if (m !== 0) return m;
      return Number(Boolean(b.verified)) - Number(Boolean(a.verified));
    })
    .map((c) => {
      const tags = extractCleanTags(c.tags);
      const path = getCommunityPath(c, publicComms);
      return {
        id: c.id,
        name: c.name,
        category: stripEmojiPrefix(c.category) || tags[0] || 'Community Group',
        tags,
        description: summarize(c.description, 240) || `Join ${c.name} on More Community.`,
        location: formatPublicLocation(c.location_name, c),
        verified: Boolean(c.verified),
        featured: Boolean(c.featured),
        memberCount: memberCounts[c.id] || 0,
        upcomingEventsCount: upcomingByComm[c.id] || 0,
        image: toAbsoluteUrl(baseUrl, c.cover_image || c.image),
        url: `${baseUrl}${path}`,
        _searchText: getCommunitySearchText(c),
      };
    });

  const serializedEvents = upcomingEvents.map((e) => {
    const host = commById.get(e.community_id) || null;
    const hostTags = extractCleanTags(host?.tags);
    const hasSecretLocation = String(e.description || '').includes('[Host Approval Required]');
    const location = hasSecretLocation
      ? 'Location revealed on RSVP approval'
      : formatPublicLocation(e.location, host);
    const ticketPrice = Number(e.ticket_price) || 0;
    const maxCapacity = e.max_capacity ? Number(e.max_capacity) : null;
    const attendeesCount = rsvpCounts[e.id] || 0;
    const spotsRemaining = maxCapacity ? Math.max(0, maxCapacity - attendeesCount) : null;
    const path = getEventPath(e, upcomingEvents);
    const hostUrl = host ? `${baseUrl}${getCommunityPath(host, publicComms)}` : baseUrl;

    return {
      id: e.id,
      title: e.title,
      date: e.date,
      time: e.time || null,
      location,
      description: summarize(e.description, 240) || `In-person meetup hosted by ${host?.name || 'More Community'}.`,
      category: stripEmojiPrefix(host?.category) || hostTags[0] || 'Community Event',
      isFree: ticketPrice <= 0,
      priceGbp: ticketPrice > 0 ? Number(ticketPrice.toFixed(2)) : 0,
      attendeesCount,
      maxCapacity,
      spotsRemaining,
      allowCarpool: !String(e.description || '').includes('[Carpool: disabled]'),
      image: toAbsoluteUrl(baseUrl, e.image || host?.cover_image || host?.image),
      url: `${baseUrl}${path}`,
      rsvpUrl: `${baseUrl}${path}`,
      community: host
        ? {
            id: host.id,
            name: host.name,
            verified: Boolean(host.verified),
            url: hostUrl,
          }
        : null,
      _searchText: `${e.title} ${e.description || ''} ${location} ${host?.name || ''} ${getCommunitySearchText(host)}`.toLowerCase(),
    };
  });

  const totalMembers = Object.values(memberCounts).reduce((sum, n) => sum + n, 0);

  return {
    baseUrl,
    communities: serializedCommunities,
    events: serializedEvents,
    stats: {
      totalCommunities: serializedCommunities.length,
      totalMembers,
      totalUpcomingEvents: serializedEvents.length,
    },
    generatedAt: new Date().toISOString(),
  };
}
