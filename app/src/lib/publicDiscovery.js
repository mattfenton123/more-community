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

function summarize(text, maxLen = 240) {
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

/**
 * Zero-Admin Signal Extraction:
 * Extracts truthful, structured "human-fit" signals strictly from what the
 * leader already wrote in the event + community description (never invented).
 */
function extractMatchSignals({ title = '', description = '', location = '', community = null, isFree = true, openCarpoolSeats = 0 }) {
  const hostTags = extractCleanTags(community?.tags);
  const text = `${title} ${description} ${community?.name || ''} ${community?.description || ''} ${hostTags.join(' ')}`.toLowerCase();
  const eventOnly = `${title} ${description}`.toLowerCase();

  const beginnerFriendly = /\b(beginner|all levels|all abilities|no experience|gentle|no pressure|everyone(?:\s+is)?\s+welcome|all welcome|relaxed pace|accessible)\b/i.test(text);
  const soloFriendly = /\b(welcoming|inclusive|meet new people|friendly|open conversations|newcomers|anyone welcome|come alone|solo|without judgement|good company)\b/i.test(text);
  const dogFriendly = /\b(dog|dogs|dog-friendly|golden retriever|puppy|puppies|four-legged|canine)\b/i.test(text);
  const outdoor = /\b(walk|walking|hike|hiking|trail|park|woods|woodland|forest|reservoir|bewl|beach|common|outdoor|outdoors|nature|cuckoo trail|beachy head)\b/i.test(text);
  const mentionsPubOrBar = /\b(pub|inn|bar|pint|beer|wine|cocktail|brewery|taproom)\b/i.test(`${text} ${location.toLowerCase()}`);
  const isWellnessOrSupport = /\b(breathwork|breathing|wellness|wellbeing|mental health|peer support|meditation|mindfulness|yoga|walking)\b/i.test(text);
  const alcoholFree = isWellnessOrSupport && !mentionsPubOrBar;

  const whatToBring = [];
  if (/\b(yoga mat|bring a mat|exercise mat|mat)\b/i.test(eventOnly)) whatToBring.push('Mat');
  if (/\b(walking boots|sturdy shoes|hiking boots|comfortable shoes|trainers|footwear)\b/i.test(eventOnly)) whatToBring.push('Comfortable footwear');
  if (/\b(blanket|warm layer|layers|waterproof)\b/i.test(eventOnly)) whatToBring.push('Warm/weather-appropriate layers');
  if (/\b(water bottle|bring water)\b/i.test(eventOnly)) whatToBring.push('Water');
  if (/\b(instrument|guitar|bring your own)\b/i.test(eventOnly)) whatToBring.push('Instrument (optional)');

  const traits = [];
  if (isFree) traits.push('free');
  if (beginnerFriendly) traits.push('beginner-friendly');
  if (soloFriendly) traits.push('welcoming to solo newcomers');
  if (dogFriendly) traits.push('dog-friendly');
  if (alcoholFree) traits.push('alcohol-free');
  if (outdoor) traits.push('outdoors');
  if (openCarpoolSeats > 0) traits.push(`${openCarpoolSeats} carpool seat${openCarpoolSeats === 1 ? '' : 's'} offered`);

  const bestFor = traits.length > 0
    ? `Great fit for people looking for a ${traits.slice(0, 4).join(', ')} local meetup.`
    : `Real-life local gathering hosted by ${community?.name || 'More Community'}.`;

  return {
    beginnerFriendly,
    soloFriendly,
    dogFriendly,
    alcoholFree,
    outdoor,
    whatToBring,
    bestFor,
  };
}

export async function loadPublicDiscoveryData(options = {}) {
  const baseUrl = (options.baseUrl || process.env.NEXT_PUBLIC_BASE_URL || SITE_ORIGIN).replace(/\/$/, '');
  const now = new Date();
  const todayIso = now.toISOString().split('T')[0];
  const sixtyDaysAgoIso = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const [
    { data: commRows, error: commErr },
    { data: eventRows, error: eventErr },
    { data: recentRows },
  ] = await Promise.all([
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
    supabase
      .from('events')
      .select('id, community_id, date, status')
      .eq('status', 'published')
      .gte('date', sixtyDaysAgoIso)
      .lte('date', todayIso)
      .limit(400),
  ]);

  if (commErr) console.error('Public discovery communities error:', commErr.message);
  if (eventErr) console.error('Public discovery events error:', eventErr.message);

  const publicComms = (commRows || []).filter(isPublicCommunity);
  const commById = new Map(publicComms.map((c) => [c.id, c]));
  const publicCommIds = publicComms.map((c) => c.id);

  const hostedLast60DaysByComm = {};
  for (const r of recentRows || []) {
    if (r.community_id && commById.has(r.community_id)) {
      hostedLast60DaysByComm[r.community_id] = (hostedLast60DaysByComm[r.community_id] || 0) + 1;
    }
  }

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
  const openCarpoolSeatsByEvent = {};
  const carpoolDriversByEvent = {};

  const [memRes, rsvpRes, carpoolRes, carpoolPassRes] = await Promise.all([
    publicCommIds.length > 0
      ? supabase.from('community_memberships').select('community_id').in('community_id', publicCommIds)
      : Promise.resolve({ data: [] }),
    eventIds.length > 0
      ? supabase.from('event_rsvps').select('event_id, status').in('event_id', eventIds)
      : Promise.resolve({ data: [] }),
    eventIds.length > 0
      ? supabase.from('event_carpools').select('id, event_id, seats_total').in('event_id', eventIds)
      : Promise.resolve({ data: [] }),
    eventIds.length > 0
      ? supabase.from('event_carpool_passengers').select('carpool_id, event_id').in('event_id', eventIds)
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

  const takenByCarpool = {};
  for (const p of carpoolPassRes?.data || []) {
    if (p.carpool_id) {
      takenByCarpool[p.carpool_id] = (takenByCarpool[p.carpool_id] || 0) + 1;
    }
  }
  for (const cp of carpoolRes?.data || []) {
    if (!cp?.event_id) continue;
    const seatsTotal = Math.max(0, Number(cp.seats_total) || 0);
    const taken = takenByCarpool[cp.id] || 0;
    const open = Math.max(0, seatsTotal - taken);
    openCarpoolSeatsByEvent[cp.event_id] = (openCarpoolSeatsByEvent[cp.event_id] || 0) + open;
    carpoolDriversByEvent[cp.event_id] = (carpoolDriversByEvent[cp.event_id] || 0) + 1;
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
      const location = formatPublicLocation(c.location_name, c);
      const hostedLast60Days = hostedLast60DaysByComm[c.id] || 0;
      const upcomingEventsCount = upcomingByComm[c.id] || 0;
      const signals = extractMatchSignals({
        title: c.name,
        description: c.description || '',
        location,
        community: c,
        isFree: true,
      });

      return {
        id: c.id,
        name: c.name,
        category: stripEmojiPrefix(c.category) || tags[0] || 'Community Group',
        tags,
        description: summarize(c.description, 240) || `Join ${c.name} on More Community.`,
        location,
        verified: Boolean(c.verified),
        featured: Boolean(c.featured),
        memberCount: memberCounts[c.id] || 0,
        upcomingEventsCount,
        proof: {
          verifiedHost: Boolean(c.verified),
          hostedLast60Days,
          isActiveCommunity: hostedLast60Days > 0 || upcomingEventsCount > 0,
        },
        signals,
        image: toAbsoluteUrl(baseUrl, c.cover_image || c.image),
        url: `${baseUrl}${path}`,
        _searchText: getCommunitySearchText(c),
      };
    });

  const serializedEvents = upcomingEvents.map((e) => {
    const host = commById.get(e.community_id) || null;
    const hostTags = extractCleanTags(host?.tags);
    const rawDesc = String(e.description || '');
    const hasSecretLocation = rawDesc.includes('[Host Approval Required]');
    const rsvpQuestion = rawDesc.match(/\[RSVP Question:\s*([^\]]+)\]/i)?.[1]?.trim() || null;
    const location = hasSecretLocation
      ? 'Location revealed on RSVP approval'
      : formatPublicLocation(e.location, host);
    const ticketPrice = Number(e.ticket_price) || 0;
    const isFree = ticketPrice <= 0;
    const maxCapacity = e.max_capacity ? Number(e.max_capacity) : null;
    const attendeesCount = rsvpCounts[e.id] || 0;
    const spotsRemaining = maxCapacity ? Math.max(0, maxCapacity - attendeesCount) : null;
    const openCarpoolSeats = openCarpoolSeatsByEvent[e.id] || 0;
    const carpoolDrivers = carpoolDriversByEvent[e.id] || 0;
    const allowCarpool = !rawDesc.includes('[Carpool: disabled]');
    const hostedLast60Days = host ? (hostedLast60DaysByComm[host.id] || 0) : 0;
    const path = getEventPath(e, upcomingEvents);
    const hostUrl = host ? `${baseUrl}${getCommunityPath(host, publicComms)}` : baseUrl;

    const signals = extractMatchSignals({
      title: e.title,
      description: rawDesc,
      location,
      community: host,
      isFree,
      openCarpoolSeats,
    });

    return {
      id: e.id,
      slug: path.replace(/^\/events\//, ''),
      title: e.title,
      date: e.date,
      time: e.time || null,
      location,
      description: summarize(rawDesc, 260) || `In-person meetup hosted by ${host?.name || 'More Community'}.`,
      fullDescription: stripExperienceMeta(rawDesc).replace(/\[[^\]]+\]/g, '').replace(/\s+/g, ' ').trim(),
      category: stripEmojiPrefix(host?.category) || hostTags[0] || 'Community Event',
      isFree,
      priceGbp: !isFree ? Number(ticketPrice.toFixed(2)) : 0,
      attendeesCount,
      maxCapacity,
      spotsRemaining,
      allowCarpool,
      openCarpoolSeats,
      carpoolDrivers,
      rsvpQuestion,
      signals,
      proof: {
        verifiedHost: Boolean(host?.verified),
        hostedLast60Days,
        isActiveCommunity: hostedLast60Days > 0 || (host ? (upcomingByComm[host.id] || 0) > 0 : true),
        attendeesCount,
        spotsRemaining,
        openCarpoolSeats,
      },
      image: toAbsoluteUrl(baseUrl, e.image || host?.cover_image || host?.image),
      url: `${baseUrl}${path}`,
      rsvpUrl: `${baseUrl}${path}`,
      calendarFeedUrl: host ? `${baseUrl}/api/calendar/${encodeURIComponent(host.id)}` : null,
      community: host
        ? {
            id: host.id,
            name: host.name,
            verified: Boolean(host.verified),
            memberCount: memberCounts[host.id] || 0,
            url: hostUrl,
          }
        : null,
      _searchText: `${e.title} ${rawDesc} ${location} ${host?.name || ''} ${getCommunitySearchText(host)}`.toLowerCase(),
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
