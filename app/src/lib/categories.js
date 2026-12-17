/**
 * Unified UK Community & Event Category Taxonomy
 * Shared across /discover, /events, and MapView so pills stay consistent nationwide.
 */

export const ACTIVITY_CATEGORIES = [
  {
    id: 'Cold Water & Swim',
    label: 'Cold Water & Swim',
    iconName: 'trail',
    tone: 'spruce',
    keywords: [
      'cold water', 'coldwater', 'dip', 'wild swim', 'swim', 'swimming',
      'sea pool', 'lido', 'sauna', 'ice breaker', 'icebreaker', 'plunge',
    ],
  },
  {
    id: 'Walking & Trails',
    label: 'Walking & Trails',
    iconName: 'walk',
    tone: 'spruce',
    keywords: ['walk', 'walking', 'hike', 'hiking', 'trail', 'ramble', 'stroll', 'trek', 'footpath'],
  },
  {
    id: 'Wellness & Mind',
    label: 'Wellness & Mind',
    iconName: 'wellness',
    tone: 'spruce',
    keywords: [
      'wellbeing', 'wellness', 'mindful', 'meditat', 'breath', 'yoga', 'pilates',
      'mental health', 'peer support', 'talking group', 'men', 'mankind', 'calm', 'chill',
    ],
  },
  {
    id: 'Running',
    label: 'Running',
    iconName: 'run',
    tone: 'accent',
    keywords: ['run', 'running', 'jog', 'track', 'marathon', '5k', '10k', 'parkrun'],
  },
  {
    id: 'Dog Walking',
    label: 'Dog Walking',
    iconName: 'paw',
    tone: 'amber',
    keywords: ['dog', 'pup', 'golden', 'hound', 'canine', 'dog-friendly'],
  },
  {
    id: 'Social & Coffee',
    label: 'Social & Coffee',
    iconName: 'sparkles',
    tone: 'amber',
    keywords: ['social', 'coffee', 'cafe', 'pub', 'lunch', 'brunch', 'dinner', 'drinks', 'chat', 'meet'],
  },
  {
    id: 'Outdoors & Adventure',
    label: 'Outdoors & Adventure',
    iconName: 'trail',
    tone: 'spruce',
    keywords: ['adventure', 'climb', 'camp', 'cycle', 'cycling', 'bike', 'outdoor', 'nature', 'ecology', 'coastal'],
  },
  {
    id: 'Creative & Arts',
    label: 'Creative & Arts',
    iconName: 'palette',
    tone: 'amber',
    keywords: ['creative', 'art', 'craft', 'photo', 'music', 'book', 'theatre', 'write', 'pottery', 'dance', 'workshop'],
  },
  {
    id: 'Volunteering',
    label: 'Volunteering',
    iconName: 'volunteering',
    tone: 'accent',
    keywords: ['volunteer', 'charity', 'community support', 'ambassador', 'cic', 'litter', 'conservation'],
  },
  {
    id: 'Business & Networking',
    label: 'Business & Networking',
    iconName: 'briefcase',
    tone: 'spruce',
    keywords: ['business', 'network', 'startup', 'founder', 'career', 'finance', 'entrepreneur', 'leader'],
  },
];

export function stripEmojiAndNormalize(str) {
  return String(str || '')
    .replace(/\uFE0F/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function matchesActivityCategory(categoryId, { tags = [], category = '', title = '', name = '', description = '' } = {}) {
  if (!categoryId || categoryId === 'All' || categoryId === 'all') return true;
  const catConfig = ACTIVITY_CATEGORIES.find((c) => c.id === categoryId);
  const keywords = catConfig?.keywords || [String(categoryId).toLowerCase()];
  const searchable = [
    ...tags.filter((t) => typeof t === 'string' && !t.startsWith('__cfg:')).map(stripEmojiAndNormalize),
    stripEmojiAndNormalize(category),
    stripEmojiAndNormalize(title),
    stripEmojiAndNormalize(name),
    stripEmojiAndNormalize(description),
  ].join(' ');
  return keywords.some((kw) => searchable.includes(kw));
}
