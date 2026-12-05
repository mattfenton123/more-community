/**
 * Shared Audience Eligibility & Relevance Engine
 *
 * Single source of truth used by:
 * - Discover: Featured Community & "For You" recommendations
 * - Events: Featured Event ("Picked for You")
 * - Future Weekly Digest emails & push recommendations
 */

export const AUDIENCE_PRESETS = [
  'Everyone Welcome',
  'Women Only',
  'Men Only',
  'Parents & Families',
  'Dog Owners',
  '20s & 30s',
  'Over 50s',
  'Beginners Welcome',
];

const MIXED_OVERRIDE_RE = /\b(all genders|everyone welcome|men and women|women and men|mixed|open to all)\b/i;
const WOMEN_ONLY_RE = /\b(women[\u2019']?s?\s*only|female[\s-]*only|women[\u2019']s\s+(circle|group|club|walk|run|swim|social|meetup|network|wellbeing)|ladies\s*(only|night|walk|run|social|club|group)|mums?\s*(only|group|club|walk|meetup)|sisterhood|girls[\u2019']?\s*only)\b/i;
const MEN_ONLY_RE = /\b(men[\u2019']?s?\s*only|male[\s-]*only|men[\u2019']s\s+(circle|group|club|walk|run|swim|social|meetup|network|wellbeing|shed|talk)|dads?\s*(only|group|club|walk|meetup)|brotherhood|blokes\s*(only|walk|group|club)|gents\s*(only|club|group))\b/i;

export function normalizeUserGender(user) {
  const raw = String(user?.gender || '').trim().toLowerCase();
  if (!raw) return 'unknown';
  if (raw === 'male' || raw === 'man' || raw === 'm') return 'male';
  if (raw === 'female' || raw === 'woman' || raw === 'f') return 'female';
  if (raw.includes('non-binary') || raw.includes('nonbinary') || raw === 'other') return 'non_binary';
  return 'unknown';
}

/**
 * Detect gender restriction ('men_only' | 'women_only' | 'all') from a community or event.
 */
export function detectGenderRestriction(item) {
  if (!item) return 'all';
  const explicitAudience = String(item.target_audience || item.targetAudience || '').trim();

  // 1. Respect explicit structured target_audience first
  if (explicitAudience) {
    if (MIXED_OVERRIDE_RE.test(explicitAudience)) return 'all';
    if (WOMEN_ONLY_RE.test(explicitAudience) || /^women\b/i.test(explicitAudience)) return 'women_only';
    if (MEN_ONLY_RE.test(explicitAudience) || /^men\b/i.test(explicitAudience)) return 'men_only';
  }

  // 2. Fallback to name/title + tags + description for existing communities/events
  const corpus = [
    item.name || item.title || '',
    Array.isArray(item.tags) ? item.tags.filter((t) => typeof t === 'string' && !t.startsWith('__cfg:')).join(' ') : '',
    item.description || '',
  ]
    .filter(Boolean)
    .join(' ');

  if (!corpus) return 'all';
  if (MIXED_OVERRIDE_RE.test(corpus)) return 'all';

  const isWomen = WOMEN_ONLY_RE.test(corpus);
  const isMen = MEN_ONLY_RE.test(corpus);
  if (isWomen && !isMen) return 'women_only';
  if (isMen && !isWomen) return 'men_only';
  return 'all';
}

/**
 * Returns true if a community is eligible to be shown as Featured / Recommended for this user.
 * Note: Users can still explicitly search for any public community.
 */
export function isCommunityEligibleForUser(community, user, { strictForUnknownGender = true } = {}) {
  if (!community) return false;
  const restriction = detectGenderRestriction(community);
  if (restriction === 'all') return true;

  // Always allow if user already joined or leads this community
  if (user?.id) {
    if (
      user.joinedCommunities?.includes(community.id) ||
      user.ledCommunities?.includes(community.id) ||
      community.leader_id === user.id ||
      community.creator_id === user.id
    ) {
      return true;
    }
  }

  const gender = normalizeUserGender(user);
  if (restriction === 'men_only') {
    if (gender === 'female') return false;
    if (strictForUnknownGender && gender !== 'male') return false;
    return true;
  }
  if (restriction === 'women_only') {
    if (gender === 'male') return false;
    if (strictForUnknownGender && gender !== 'female') return false;
    return true;
  }
  return true;
}

/**
 * Returns true if an event (checking BOTH the parent community and the event's own title/description)
 * is eligible to be featured/recommended for this user.
 */
export function isEventEligibleForUser(event, community, user, { strictForUnknownGender = true } = {}) {
  if (!event) return false;
  if (community && !isCommunityEligibleForUser(community, user, { strictForUnknownGender })) {
    return false;
  }
  const eventRestriction = detectGenderRestriction(event);
  if (eventRestriction === 'all') return true;

  const gender = normalizeUserGender(user);
  if (eventRestriction === 'men_only') {
    if (gender === 'female') return false;
    if (strictForUnknownGender && gender !== 'male') return false;
    return true;
  }
  if (eventRestriction === 'women_only') {
    if (gender === 'male') return false;
    if (strictForUnknownGender && gender !== 'female') return false;
    return true;
  }
  return true;
}

/**
 * Soft relevance boost from existing user vibes & interests (dog owner, singles, pace, etc.)
 */
export function getSoftAudienceBoost(item, user) {
  if (!item || !user) return 0;
  let boost = 0;
  const hay = [
    item.name || item.title || '',
    item.target_audience || item.targetAudience || '',
    item.category || '',
    Array.isArray(item.tags) ? item.tags.join(' ') : '',
    item.description || '',
  ]
    .join(' ')
    .toLowerCase();

  const vibes = Array.isArray(user.vibes) ? user.vibes.join(' ').toLowerCase() : '';
  const interests = Array.isArray(user.interests) ? user.interests.join(' ').toLowerCase() : '';

  if (vibes.includes('dog') && /\b(dog|puppy|golden|retriever|hound|canine)\b/.test(hay)) {
    boost += 20;
  }
  if (interests.includes('singles') && /\b(singles|dating|mixer)\b/.test(hay)) {
    boost += 20;
  }
  if (vibes.includes('carpool') && item.allowCarpool !== false) {
    boost += 5;
  }
  return boost;
}

const DISMISS_STORAGE_PREFIX = 'more_dismissed_featured_';

export function getDismissedFeaturedIds(kind = 'community') {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${DISMISS_STORAGE_PREFIX}${kind}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDismissedFeaturedId(kind = 'community', id) {
  if (typeof window === 'undefined' || !id) return [];
  try {
    const existing = getDismissedFeaturedIds(kind);
    const next = Array.from(new Set([...existing, id])).slice(-50);
    localStorage.setItem(`${DISMISS_STORAGE_PREFIX}${kind}`, JSON.stringify(next));
    return next;
  } catch {
    return [id];
  }
}
