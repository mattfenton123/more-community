import { getLocationSearchRank, stripUkPostcode } from './location.js';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'in', 'on', 'at', 'of', 'for', 'to', 'and', 'or', 'with',
  'near', 'around', 'by', 'me', 'my', 'local', 'group', 'groups', 'club', 'clubs',
  'community', 'communities', 'meetup', 'meetups', 'event', 'events', 'find', 'looking',
]);

// Concept synonym clusters for UK local communities (Tier 1 instant 0ms layer)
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

function editDistanceWithin(a, b, maxDist) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > maxDist) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return false;
    prev = curr;
  }
  return prev[b.length] <= maxDist;
}

export function hasFuzzyWordMatch(token, corpusWords) {
  if (!token || token.length < 4) return false;
  const maxDist = token.length >= 7 ? 2 : 1;
  for (const w of corpusWords) {
    if (w.length < 4) continue;
    if (editDistanceWithin(token, w, maxDist)) return true;
  }
  return false;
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

function scoreTextFields({
  rawQuery,
  primaryNorm,
  tagsNorm,
  secondaryNorm,
  locNorm,
  extraNorm = '',
  rawLocationCorpus = '',
}) {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return 1;

  const fullCorpus = `${primaryNorm} ${tagsNorm} ${secondaryNorm} ${locNorm} ${extraNorm}`.trim();
  const corpusWords = fullCorpus.split(' ').filter((w) => w.length >= 3);

  // 1. Exact full-phrase match
  if (primaryNorm.includes(qNorm)) return 100;
  if (tagsNorm.includes(qNorm)) return 90;
  if (secondaryNorm.includes(qNorm) || locNorm.includes(qNorm)) return 80;
  if (extraNorm && extraNorm.includes(qNorm)) return 70;

  // 2. Multi-word tokenized semantic + synonym + fuzzy typo matching
  const rawTokens = qNorm.split(' ').filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  const tokens = rawTokens.length > 0 ? rawTokens : qNorm.split(' ').filter(Boolean);
  if (tokens.length === 0) return 0;

  let matchedTokens = 0;
  let totalScore = 0;

  for (const token of tokens) {
    const stem = stemToken(token);
    if (primaryNorm.includes(token) || primaryNorm.includes(stem)) {
      matchedTokens += 1;
      totalScore += 35;
      continue;
    }
    if (tagsNorm.includes(token) || tagsNorm.includes(stem)) {
      matchedTokens += 1;
      totalScore += 30;
      continue;
    }
    if (secondaryNorm.includes(token) || secondaryNorm.includes(stem) || (extraNorm && (extraNorm.includes(token) || extraNorm.includes(stem)))) {
      matchedTokens += 1;
      totalScore += 22;
      continue;
    }
    const tokenLocRank = getLocationSearchRank(rawLocationCorpus, token);
    if (tokenLocRank > 0 || locNorm.includes(token)) {
      matchedTokens += 1;
      totalScore += 20;
      continue;
    }
    const synonyms = expandTokenSynonyms(token);
    if (synonyms.some((syn) => syn.length >= 3 && fullCorpus.includes(syn))) {
      matchedTokens += 1;
      totalScore += 18;
      continue;
    }
    // Typo tolerance (e.g. "holden" -> "golden", "heathfeild" -> "heathfield")
    if (hasFuzzyWordMatch(token, corpusWords)) {
      matchedTokens += 1;
      totalScore += 14;
      continue;
    }
  }

  const requiredMatches = tokens.length <= 2 ? tokens.length : Math.ceil(tokens.length * 0.65);
  if (matchedTokens >= requiredMatches) {
    return totalScore;
  }

  // 3. Pure regional phrase fallback (e.g. "Kent & East Sussex", "High Weald")
  const hasTopicToken = tokens.some((t) => SYNONYM_MAP.has(t) || SYNONYM_MAP.has(stemToken(t)));
  if (!hasTopicToken) {
    const fullLocRank = getLocationSearchRank(rawLocationCorpus, rawQuery);
    if (fullLocRank > 0) return 50 + fullLocRank * 10;
  }

  return 0;
}

export function scoreCommunitySearch(community, rawQuery, { locationText = '', eventTexts = [] } = {}) {
  const primaryNorm = normalizeSearchText(community?.name);
  const tagsNorm = normalizeSearchText(
    `${community?.category || ''} ${Array.isArray(community?.tags) ? community.tags.join(' ') : ''}`
  );
  const secondaryNorm = normalizeSearchText(community?.description);
  const locNorm = normalizeSearchText(
    `${locationText} ${stripUkPostcode(community?.location_name || '')} ${community?.town || ''}`
  );
  const extraNorm = normalizeSearchText((eventTexts || []).join(' '));
  const rawLocationCorpus = `${locationText} ${community?.location_name || ''} ${secondaryNorm}`;

  return scoreTextFields({
    rawQuery,
    primaryNorm,
    tagsNorm,
    secondaryNorm,
    locNorm,
    extraNorm,
    rawLocationCorpus,
  });
}

export function scoreEventSearch(event, community, rawQuery, { locationText = '' } = {}) {
  const primaryNorm = normalizeSearchText(`${event?.title || ''} ${community?.name || ''}`);
  const tagsNorm = normalizeSearchText(
    `${community?.category || ''} ${Array.isArray(community?.tags) ? community.tags.join(' ') : ''}`
  );
  const secondaryNorm = normalizeSearchText(`${event?.description || ''} ${community?.description || ''}`);
  const locNorm = normalizeSearchText(
    `${locationText} ${stripUkPostcode(event?.location || '')} ${stripUkPostcode(community?.location_name || '')}`
  );
  const rawLocationCorpus = `${locationText} ${event?.location || ''} ${community?.location_name || ''} ${secondaryNorm}`;

  return scoreTextFields({
    rawQuery,
    primaryNorm,
    tagsNorm,
    secondaryNorm,
    locNorm,
    rawLocationCorpus,
  });
}
