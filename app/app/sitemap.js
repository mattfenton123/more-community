import { supabase } from '../src/lib/supabaseClient';
import { SITE_ORIGIN, getEventPath } from '../src/lib/eventLinks';
import { getCommunityPath } from '../src/lib/communityLinks';
import { collapseRecurringEvents } from '../src/lib/eventSeries';

export const revalidate = 3600;

function isPrivateCommunity(community) {
  if (!community) return false;
  const tags = Array.isArray(community.tags) ? community.tags : [];
  const cfgTag = tags.find((t) => typeof t === 'string' && t.startsWith('__cfg:')) || '';
  return Boolean(
    community.id === 'more-leaders-network' ||
    community.visibility === 'private' ||
    community.visibility === 'invite-only' ||
    community.is_private ||
    community.is_banned ||
    cfgTag.includes('mode=draft')
  );
}

function parseDateSafe(value) {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export default async function sitemap() {
  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || SITE_ORIGIN).replace(/\/$/, '');
  const now = new Date();

  const staticEntries = [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${baseUrl}/discover`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/events`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/leaders`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/tunbridge-wells`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/sponsorship`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/yentw`, lastModified: now, changeFrequency: 'monthly', priority: 0.65 },
    { url: `${baseUrl}/accelerator`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/hackathons`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/experiences`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/partner`, lastModified: now, changeFrequency: 'monthly', priority: 0.65 },
    { url: `${baseUrl}/leaderboard`, lastModified: now, changeFrequency: 'weekly', priority: 0.5 },
    { url: `${baseUrl}/legal/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/legal/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${baseUrl}/legal/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${baseUrl}/legal/cookies`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ];

  let communities = [];
  let events = [];

  try {
    const result = await Promise.race([
      Promise.all([
        supabase
          .from('communities')
          .select('id, name, visibility, is_private, is_banned, tags, created_at')
          .limit(500),
        supabase
          .from('events')
          .select('id, title, date, time, location, status, community_id, created_at')
          .gte('date', new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10))
          .order('date', { ascending: true })
          .limit(2000),
      ]),
      new Promise((resolve) => setTimeout(() => resolve(null), 4000)),
    ]);

    if (result) {
      communities = Array.isArray(result[0]?.data) ? result[0].data : [];
      events = Array.isArray(result[1]?.data) ? result[1].data : [];
    }
  } catch {
    return staticEntries;
  }

  const privateCommunityIds = new Set(
    communities.filter(isPrivateCommunity).map((c) => c.id)
  );

  const publicCommunities = communities.filter((c) => !isPrivateCommunity(c));

  const communityEntries = publicCommunities.map((community) => ({
    url: `${baseUrl}${getCommunityPath(community, publicCommunities)}`,
    lastModified: parseDateSafe(community.created_at) || now,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  // Keep upcoming and recent public events (past 30 days onward) for search discovery
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const publicEvents = events.filter((ev) => {
    if (!ev?.id || !ev?.title) return false;
    if (/^\s*test\b/i.test(String(ev.title))) return false;
    if (ev.community_id && privateCommunityIds.has(ev.community_id)) return false;
    const status = String(ev.status || '').toLowerCase();
    if (status === 'cancelled' || status === 'draft' || status === 'proposed') return false;
    const evDate = parseDateSafe(ev.date);
    if (evDate && evDate < thirtyDaysAgo) return false;
    return true;
  });

  const canonicalEvents = collapseRecurringEvents(
    publicEvents.map((ev) => ({ ...ev, communityId: ev.community_id }))
  );

  const seenEventUrls = new Set();
  const eventEntries = [];
  for (const ev of canonicalEvents) {
    const url = `${baseUrl}${getEventPath(ev, canonicalEvents)}`;
    if (seenEventUrls.has(url)) continue;
    seenEventUrls.add(url);
    eventEntries.push({
      url,
      lastModified: parseDateSafe(ev.created_at) || now,
      changeFrequency: 'daily',
      priority: 0.75,
    });
  }

  return [...staticEntries, ...communityEntries, ...eventEntries];
}
