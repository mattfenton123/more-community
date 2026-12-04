import { getLocationSearchRank, stripUkPostcode } from './location.js';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'in', 'on', 'at', 'of', 'for', 'to', 'and', 'or', 'with',
  'near', 'around', 'by', 'me', 'my', 'local', 'group', 'groups', 'club', 'clubs',
  'community', 'communities', 'meetup', 'meetups', 'event', 'events', 'find', 'looking',
]);

// Concept synonym clusters for UK local communities
const SYNONYM_GROUPS = [
  ['dog', 'dogs', 'puppy', 'puppies', 'pup', 'pet', 'pets', 'canine', 'hound', 'golden', 'retriever', 'labrador', 'spaniel', 'dogwalk', 'dogwalking', 'dog-friendly'],
  ['walk', 'walks', 'walking', 'walker', 'hike', 'hikes', 'hiking', 'hiker', 'trail', 'trails', 'ramble', 'rambling', 'stroll', 'trek', 'footpath', 'outdoors', 'nature'],
  ['breath', 'breathing', 'breathwork', 'mindfulness', 'meditation', 'calm', 'wellness', 'wellbeing', 'stress', 'nervous', 'relax', 'yoga', 'pilates'],
  ['men', 'mens', 'man', 'mankind', 'blokes', 'dads', 'brotherhood', 'mental', 'health', 'support', 'peer', 'talk'],
  ['music', 'jam', 'acoustic', 'guitar', 'band', 'gig', 'openmic', 'singing', 'choir', 'vinyl', 'pub', 'inn'],
  ['run', 'runs', 'running', 'runner', 'jog', 'jogging', '5k', '10k', 'parkrun', 'fitness', 'workout'],
  ['swim', 'swimming', 'dip', 'coldwater', 'sea', 'coastal', 'beach', 'beachy', 'water', 'sauna'],
  ['social', 'coffee', 'cafe', 'pub', 'drinks', 'friends', 'chat', 'networking', 'casual', 'lunch'],
  ['creative', 'art', 'craft', 'photography', 'writing', 'book', 'books', 'reading', 'workshop', 'pottery'],
  ['cycle', 'cycling', 'bike', 'biking', 'gravel', 'mtb', 'ride', 'riding'],
  ['women', 'womens', 'ladies', 'mum', 'mums', 'female', 'sisterhood'],
];

const SYNONYM_MAP = new Map();
for (const group of SYNONYM_GROUPS) {
  for (const term of group) {
    const existing = SYNONYM_MAP.get(term) || new Set();
    for (const peer of group) existing.add(peer);
    SYNONYM_MAP.set(term, existing);
  }
}

export function normalizeSearchText(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stemToken(word = '') {
  const w = String(word || '').toLowerCase().trim();
  if (w.length <= 3) return w;
  if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
  if (w.endsWith('ing') && w.length > 5) return w.slice(0, -3);
  if (w.endsWith('ers') && w.length > 5) return w.slice(0, -3);
  if (w.endsWith('ed') && w.length > 4) return w.slice(0, -2);
  if (w.endsWith('es') && w.length > 4) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) return w.slice(0, -1);
  return w;
}

export function expandTokenSynonyms(token) {
  const norm = normalizeSearchText(token);
  const stem = stemToken(norm);
  const expanded = new Set([norm, stem].filter(Boolean));
  if (SYNONYM_MAP.has(norm)) {
    for (const s of SYNONYM_MAP.get(norm)) expanded.add(s);
  }
  if (SYNONYM_MAP.has(stem)) {
    for (const s of SYNONYM_MAP.get(stem)) expanded.add(s);
  }
  return [...expanded];
}

/**
 * Computes a semantic relevance rank (0 = no match, higher = better match)
 * across community name, description, category, tags, location, and upcoming event titles.
 */
export function scoreCommunitySearch(community, rawQuery, { locationText = '', eventTexts = [] } = {}) {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return 1;

  const nameNorm = normalizeSearchText(community?.name);
  const descNorm = normalizeSearchText(community?.description);
  const catNorm = normalizeSearchText(community?.category);
  const tagsNorm = normalizeSearchText(
    Array.isArray(community?.tags) ? community.tags.join(' ') : ''
  );
  const locNorm = normalizeSearchText(
    `${locationText} ${stripUkPostcode(community?.location_name || '')} ${community?.town || ''}`
  );
  const eventsNorm = normalizeSearchText((eventTexts || []).join(' '));
  const fullCorpus = `${nameNorm} ${tagsNorm} ${catNorm} ${descNorm} ${locNorm} ${eventsNorm}`;

  // 1. Exact full-phrase match
  if (nameNorm.includes(qNorm)) return 100;
  if (tagsNorm.includes(qNorm) || catNorm.includes(qNorm)) return 90;
  if (descNorm.includes(qNorm) || locNorm.includes(qNorm)) return 80;
  if (eventsNorm.includes(qNorm)) return 70;

  // 2. Multi-word tokenized semantic + synonym matching
  const rawTokens = qNorm.split(' ').filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  const tokens = rawTokens.length > 0 ? rawTokens : qNorm.split(' ').filter(Boolean);
  if (tokens.length === 0) return 0;

  let matchedTokens = 0;
  let totalScore = 0;

  for (const token of tokens) {
    const stem = stemToken(token);
    // Direct token or stem match
    if (nameNorm.includes(token) || nameNorm.includes(stem)) {
      matchedTokens += 1;
      totalScore += 35;
      continue;
    }
    if (tagsNorm.includes(token) || tagsNorm.includes(stem) || catNorm.includes(token) || catNorm.includes(stem)) {
      matchedTokens += 1;
      totalScore += 30;
      continue;
    }
    if (descNorm.includes(token) || descNorm.includes(stem) || eventsNorm.includes(token) || eventsNorm.includes(stem)) {
      matchedTokens += 1;
      totalScore += 22;
      continue;
    }
    // Regional location match for this token (e.g. "sussex" in "dog walks sussex")
    const tokenLocRank = getLocationSearchRank(`${locationText} ${community?.location_name || ''} ${descNorm}`, token);
    if (tokenLocRank > 0 || locNorm.includes(token)) {
      matchedTokens += 1;
      totalScore += 20;
      continue;
    }
    // Synonym / concept expansion match (e.g. "dog" -> "golden retriever", "puppy", "dog walking")
    const synonyms = expandTokenSynonyms(token);
    const matchedSyn = synonyms.some((syn) => syn.length >= 3 && fullCorpus.includes(syn));
    if (matchedSyn) {
      matchedTokens += 1;
      totalScore += 18;
      continue;
    }
  }

  // Require all meaningful tokens to match (for 1-2 words), or at least 2/3 for longer natural-language queries
  const requiredMatches = tokens.length <= 2 ? tokens.length : Math.ceil(tokens.length * 0.65);
  if (matchedTokens >= requiredMatches) {
    return totalScore;
  }

  // 3. Pure regional phrase fallback (e.g. "Kent & East Sussex", "High Weald")
  const hasTopicToken = tokens.some((t) => SYNONYM_MAP.has(t) || SYNONYM_MAP.has(stemToken(t)));
  if (!hasTopicToken) {
    const fullLocRank = getLocationSearchRank(`${locationText} ${community?.location_name || ''} ${descNorm}`, rawQuery);
    if (fullLocRank > 0) return 50 + fullLocRank * 10;
  }

  return 0;
}
