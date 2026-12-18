/**
 * Shared Geographic & Location Utilities for More Community
 * Provides verified coordinates, parsing, geocoding, and map utilities.
 */

export const DEFAULT_TW_CENTER = [51.1322, 0.2637];
export const DEFAULT_REGION_CENTER = [51.0800, 0.3000];

export const REGIONAL_KNOWN_LOCATIONS = [
  // Cuckoo Trail & Heathfield
  {
    name: 'Cuckoo Trail Car Park, Heathfield',
    area: 'Heathfield, East Sussex',
    lat: 50.9685,
    lng: 0.2520,
    aliases: [
      'cuckoo trail',
      'cuckoo trail car park',
      'cuckoo trail heathfield',
      'cuckoo',
      'waitrose heathfield',
      'heathfield walk',
      'station road heathfield'
    ]
  },
  {
    name: 'Heathfield, East Sussex',
    area: 'East Sussex',
    lat: 50.9680,
    lng: 0.2530,
    aliases: ['heathfield', 'heathfield high street', 'heathfield east sussex', 'mankind heathfield']
  },
  {
    name: 'Heathfield Community Hub, High Street',
    area: 'Heathfield, East Sussex',
    lat: 50.9680,
    lng: 0.2530,
    aliases: ['community hub heathfield', 'heathfield hub', 'high st heathfield']
  },

  // Bewl Water & Surrounds (Visitor Centre & Main Car Park)
  {
    name: 'Bewl Water Car Park & Visitor Centre',
    area: 'Bewlbridge Lane, Lamberhurst TN3 8JH',
    lat: 51.0793,
    lng: 0.3914,
    aliases: [
      'bewl',
      'bewl reservoir',
      'bewl water',
      'bewl water reservoir',
      'bewl water car park',
      'bewl car park',
      'bewl visitor centre',
      'bewl water visitor centre',
      'bewl water / bewl reservoir',
      'bewlbridge lane',
      'lamberhurst'
    ]
  },

  // Coastal / St Leonards & Hastings
  {
    name: 'St Leonards-on-Sea',
    area: 'East Sussex Coast',
    lat: 50.8560,
    lng: 0.5560,
    aliases: [
      'st leonards',
      'st leonards-on-sea',
      'st leonards on sea',
      'ruth breathes',
      'hastings'
    ]
  },

  // Tunbridge Wells Parks & Common
  {
    name: 'Dunorlan Park (Main Car Park)',
    area: 'Pembury Road, Royal Tunbridge Wells TN2 3QA',
    lat: 51.1313,
    lng: 0.2867,
    aliases: ['dunorlan', 'dunorlan park', 'dunorlan park gate', 'dunorlan car park', 'dunorlan cafe', 'dunorlan park (main car park)']
  },
  {
    name: 'Calverley Grounds',
    area: 'Royal Tunbridge Wells TN1 1BT',
    lat: 51.1305,
    lng: 0.2663,
    aliases: ['calverley', 'calverley grounds', 'calverley park']
  },
  {
    name: 'The Pantiles',
    area: 'Royal Tunbridge Wells TN2 5TN',
    lat: 51.1263,
    lng: 0.2577,
    aliases: ['pantiles', 'the pantiles', 'lower pantiles', 'upper pantiles', 'the pantiles tunbridge wells', 'pantiles tunbridge wells']
  },
  {
    name: 'The Pantiles Bandstand',
    area: 'The Pantiles, Royal Tunbridge Wells TN2 5TN',
    lat: 51.1257,
    lng: 0.2573,
    aliases: ['the pantiles bandstand', 'pantiles bandstand', 'bandstand the pantiles']
  },
  {
    name: 'Tunbridge Wells Common',
    area: 'Wellington Rocks, Royal Tunbridge Wells',
    lat: 51.1302,
    lng: 0.2541,
    aliases: ['tw common', 'tunbridge wells common', 'wellington rocks']
  },
  {
    name: 'Grosvenor & Hilbert Park',
    area: 'Tunbridge Wells',
    lat: 51.1280,
    lng: 0.2680,
    aliases: ['hilbert', 'grosvenor park', 'grosvenor & hilbert', 'hilbert woods']
  },
  {
    name: 'St Johns Park',
    area: 'Tunbridge Wells',
    lat: 51.1370,
    lng: 0.2560,
    aliases: ['st johns', 'st johns park', 'st john\'s']
  },
  {
    name: 'Hawkenbury Recreation Ground',
    area: 'Tunbridge Wells',
    lat: 51.1400,
    lng: 0.2770,
    aliases: ['hawkenbury', 'hawkenbury rec']
  },

  // Culture & Social Venues
  {
    name: 'The Forum',
    area: 'Tunbridge Wells Common',
    lat: 51.1310,
    lng: 0.2650,
    aliases: ['forum', 'the forum', 'the forum tw']
  },
  {
    name: 'Trinity Theatre & Arts Centre',
    area: 'Tunbridge Wells',
    lat: 51.1315,
    lng: 0.2640,
    aliases: ['trinity', 'trinity theatre', 'trinity arts centre']
  },
  {
    name: 'Assembly Hall Theatre',
    area: 'Tunbridge Wells',
    lat: 51.1340,
    lng: 0.2625,
    aliases: ['assembly hall', 'the assembly hall', 'assembly hall theatre']
  },
  {
    name: 'Camden Road',
    area: 'Tunbridge Wells',
    lat: 51.1330,
    lng: 0.2630,
    aliases: ['camden rd', 'camden road']
  },
  {
    name: 'High Street, Tunbridge Wells',
    area: 'Tunbridge Wells',
    lat: 51.1295,
    lng: 0.2615,
    aliases: ['high street', 'tw high street', 'chapel place']
  },
  {
    name: 'The Beacon',
    area: 'Rusthall / Tunbridge Wells',
    lat: 51.1410,
    lng: 0.2410,
    aliases: ['the beacon', 'beacon', 'tea garden lane']
  },

  // Country Parks, Forests & Castles
  {
    name: 'Bedgebury National Pinetum & Forest',
    area: 'Goudhurst / Kent',
    lat: 51.0827,
    lng: 0.4578,
    aliases: ['bedgebury', 'pinetum', 'bedgebury forest', 'bedgebury pinetum']
  },
  {
    name: 'Haysden Country Park',
    area: 'Tonbridge',
    lat: 51.1895,
    lng: 0.2520,
    aliases: ['haysden', 'haysden park', 'haysden country park']
  },
  {
    name: 'Tonbridge Castle',
    area: 'Tonbridge',
    lat: 51.1965,
    lng: 0.2740,
    aliases: ['tonbridge castle', 'tonbridge']
  },
  {
    name: 'Penshurst Place',
    area: 'Penshurst',
    lat: 51.1744,
    lng: 0.1828,
    aliases: ['penshurst', 'penshurst place']
  },
  {
    name: 'Kingdom (Penshurst)',
    area: 'Penshurst',
    lat: 51.1685,
    lng: 0.1795,
    aliases: ['kingdom', 'kingdom penshurst']
  },
  {
    name: 'Groombridge Place',
    area: 'Groombridge',
    lat: 51.1189,
    lng: 0.1878,
    aliases: ['groombridge', 'groombridge place']
  },
  {
    name: 'Eridge Rocks',
    area: 'Eridge Green',
    lat: 51.1039,
    lng: 0.2078,
    aliases: ['eridge', 'eridge rocks', 'eridge green']
  },
  {
    name: 'Harrison\'s Rocks',
    area: 'Groombridge',
    lat: 51.1011,
    lng: 0.1972,
    aliases: ['harrisons rocks', 'harrison rocks', 'harrisons']
  },
  {
    name: 'High Rocks',
    area: 'Tunbridge Wells',
    lat: 51.1278,
    lng: 0.2319,
    aliases: ['high rocks']
  },
  {
    name: 'Scotney Castle',
    area: 'Lamberhurst',
    lat: 51.0931,
    lng: 0.4069,
    aliases: ['scotney', 'scotney castle']
  },
  {
    name: 'Ashdown Forest',
    area: 'East Sussex',
    lat: 51.0667,
    lng: 0.0667,
    aliases: ['ashdown', 'ashdown forest', 'pooh corner', 'hartfield']
  },
  {
    name: 'Broadwater Warren',
    area: 'Groombridge',
    lat: 51.1095,
    lng: 0.2480,
    aliases: ['broadwater', 'broadwater warren', 'rspb broadwater warren']
  },
  {
    name: 'Southborough Common',
    area: 'Southborough',
    lat: 51.1578,
    lng: 0.2742,
    aliases: ['southborough', 'southborough common']
  },
  {
    name: 'Rusthall Common',
    area: 'Rusthall',
    lat: 51.1390,
    lng: 0.2310,
    aliases: ['rusthall', 'rusthall common', 'toad rock']
  },
  {
    name: 'Crowborough, East Sussex',
    area: 'Crowborough',
    lat: 51.0550,
    lng: 0.1600,
    aliases: ['crowborough', 'goldsmiths center']
  },
  {
    name: 'Mayfield, East Sussex',
    area: 'Mayfield',
    lat: 51.0200,
    lng: 0.2600,
    aliases: ['mayfield', 'mayfield village']
  },
  {
    name: 'Wadhurst, East Sussex',
    area: 'Wadhurst',
    lat: 51.0620,
    lng: 0.3400,
    aliases: ['wadhurst']
  },
  {
    name: 'Etchingham, East Sussex',
    area: 'East Sussex',
    lat: 51.0080,
    lng: 0.4400,
    aliases: ['etchingham', 'etchingham east sussex', 'etchingham station']
  }
];

/**
 * Extracts coordinates embedded in a location string:
 * e.g. "Cuckoo Trail Car Park • @50.96850,0.25200" -> { lat: 50.9685, lng: 0.252 }
 * e.g. "Dunorlan Park [51.1345, 0.2710]" -> { lat: 51.1345, lng: 0.271 }
 */
export function parseLocationCoords(locationStr) {
  if (!locationStr || typeof locationStr !== 'string') return null;

  // Match @lat,lng format
  const atMatch = locationStr.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (atMatch) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (!isNaN(lat) && !isNaN(lng)) return { lat, lng };
  }

  // Match [lat, lng] or (lat, lng)
  const bracketMatch = locationStr.match(/[\[\(](-?\d+\.\d+),\s*(-?\d+\.\d+)[\]\)]/);
  if (bracketMatch) {
    const lat = parseFloat(bracketMatch[1]);
    const lng = parseFloat(bracketMatch[2]);
    if (!isNaN(lat) && !isNaN(lng)) return { lat, lng };
  }

  return null;
}

/**
 * Extracts radius in km embedded in a community location string:
 * e.g. "Bewl Water & High Weald [r=6km]" -> 6
 * e.g. "Tunbridge Wells (5km radius)" -> 5
 */
export function parseLocationRadius(locationStr) {
  if (!locationStr || typeof locationStr !== 'string') return 4;
  const match = locationStr.match(/\[r=(\d+(?:\.\d+)?)km\]/i) || locationStr.match(/(\d+(?:\.\d+)?)\s*km\s*radius/i);
  if (match) {
    const r = parseFloat(match[1]);
    if (!isNaN(r) && r > 0) return r;
  }
  return 4; // default 4km radius for local communities
}

/**
 * Cleans the human-facing location string by removing internal coordinate and radius tokens.
 * e.g. "Bewl Water Car Park opp. Visitor Centre [r=5km] • @51.07630,0.38750" -> "Bewl Water Car Park opp. Visitor Centre"
 */
export function normalizeCoords(coords) {
  if (!coords) return null;
  if (Array.isArray(coords) && coords.length >= 2) {
    const lat = Number(coords[0]);
    const lng = Number(coords[1]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) return [lat, lng];
  }
  if (typeof coords === 'object' && coords.lat != null && coords.lng != null) {
    const lat = Number(coords.lat);
    const lng = Number(coords.lng);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) return [lat, lng];
  }
  return null;
}

export function stripUkPostcode(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    // Full UK postcodes (e.g. TN19 7AG, BA2 7BH, IV36 2QL, NW5 1LT, SW1A 1AA)
    .replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/gi, '')
    // Standalone or trailing outward UK postcode prefixes nationwide
    .replace(/(?:^|[\s,])(?:AB|AL|B|BA|BB|BD|BH|BL|BN|BR|BS|BT|CA|CB|CF|CH|CM|CO|CR|CT|CV|CW|DA|DD|DE|DG|DH|DL|DN|DT|DY|E|EC|EH|EN|EX|FK|FY|G|GL|GU|HA|HD|HG|HP|HR|HS|HU|HX|IG|IP|IV|KA|KT|KW|KY|L|LA|LD|LE|LL|LN|LS|LU|M|ME|MK|ML|N|NE|NG|NN|NP|NR|NW|OL|OX|PA|PE|PH|PL|PO|PR|RG|RH|RM|S|SA|SE|SG|SK|SL|SM|SN|SO|SP|SR|SS|ST|SW|SY|TA|TD|TF|TN|TQ|TR|TS|TW|UB|W|WA|WC|WD|WF|WN|WR|WS|WV|YO|ZE)\d{1,2}[A-Z]?(?=$|[\s,])/gi, ' ')
    .replace(/\s*,\s*,\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^,\s*|\s*,\s*$/g, '');
}

export function cleanLocationName(locationStr) {
  if (!locationStr || typeof locationStr !== 'string') return '';
  return locationStr
    .replace(/\s*•\s*@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/g, '')
    .replace(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/g, '')
    .replace(/[\[\(]-?\d+(?:\.\d+)?,\s*-?\d+(?:\.\d+)?[\]\)]/g, '')
    .replace(/\b(?:Pinned )?Spot\s*$/i, '')
    .replace(/\s*\[r=\d+(?:\.\d+)?km\]/gi, '')
    .replace(/\s*\(\d+(?:\.\d+)?km\s*radius\)/gi, '')
    .trim()
    .replace(/\s*•\s*$/, '')
    .replace(/,\s*$/, '');
}

/**
 * Formats a location for public sharing, invites, emails, and badges.
 * Strips embedded map coordinates whenever an address/place name exists.
 * If literally NO address exists (e.g. an off-grid pin), returns a Google Maps link or coordinate string.
 */
export function formatShareLocation(locationStr, fallback = '') {
  const clean = cleanLocationName(locationStr);
  if (clean && !/^(?:pinned )?spot$/i.test(clean)) {
    return clean;
  }
  const coords = parseLocationCoords(locationStr);
  if (coords) {
    return `https://maps.google.com/?q=${coords.lat.toFixed(5)},${coords.lng.toFixed(5)}`;
  }
  return fallback;
}

/**
 * Encodes human name with precise pinpoint coordinates and optional coverage radius.
 */
export function encodeLocationWithCoords(name, lat, lng, radius = null) {
  const clean = cleanLocationName(name);
  if (!clean || !clean.trim()) return '';
  let result = clean.trim();
  if (radius && radius > 0) {
    result += ` [r=${radius}km]`;
  }
  if (lat != null && lng != null) {
    result += ` • @${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`;
  }
  return result;
}

/**
 * Resolves a clear, human-friendly location display text for a community.
 */
export function getCommunityLocation(comm) {
  if (!comm) return 'United Kingdom';
  const raw = comm.location_name || comm.location || '';
  const cleaned = cleanLocationName(raw);
  const lower = cleaned.toLowerCase();
  if (cleaned && lower !== 'global' && lower !== 'various locations - check events' && lower !== 'various locations') {
    return cleaned;
  }
  if (comm.id === 'ruth-breathes-acut8') return 'St Leonards-on-Sea, East Sussex';
  if (comm.id === 'mankind-heathfield-ymow0') return 'The Community Hub, Heathfield';
  if (comm.id === 'more-shades-of-golden-0rhnh') return 'Heathfield & Cuckoo Trail';
  if (comm.id === 'more-community-walks-qubcx') return 'Bewl Water, Kent & East Sussex';
  if (comm.id === 'more-performance-bresthing-6i2uv') return 'Tunbridge Wells, Kent';
  if (comm.id === 'more-leaders-network') return 'UK Community Leaders Network';
  return cleaned || 'United Kingdom';
}

/**
 * Searches local verified spot registry.
 */
export function searchKnownLocations(query) {
  if (!query || typeof query !== 'string') return [];
  const qLower = cleanLocationName(query).toLowerCase().trim();
  if (qLower.length < 2) return [];
  const matches = [];
  for (const spot of REGIONAL_KNOWN_LOCATIONS) {
    const nameL = spot.name.toLowerCase();
    const areaL = (spot.area || '').toLowerCase();
    const aliasHit = (spot.aliases || []).some((a) => {
      const al = a.toLowerCase();
      return al.includes(qLower) || (qLower.length >= 4 && qLower.includes(al));
    });
    if (nameL.includes(qLower) || areaL.includes(qLower) || aliasHit) {
      matches.push({
        id: `local_${spot.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: spot.name,
        address: spot.area ? `${spot.name}, ${spot.area}` : spot.name,
        area: spot.area || 'Kent & East Sussex',
        lat: spot.lat,
        lon: spot.lng,
        source: 'local',
      });
    }
  }
  return matches;
}

export function findKnownLocation(query) {
  if (!query || typeof query !== 'string') return null;
  const cleaned = cleanLocationName(query).toLowerCase().trim();
  if (!cleaned) return null;
  const primaryPart = cleaned.split(',')[0].trim();

  // 1. Exact match on full query or primary comma-part (when qualifier is town/county)
  for (const spot of REGIONAL_KNOWN_LOCATIONS) {
    const sName = spot.name.toLowerCase();
    if (cleaned === sName || primaryPart === sName) return spot;
    if (spot.aliases) {
      for (const alias of spot.aliases) {
        const al = alias.toLowerCase();
        if (cleaned === al || primaryPart === al) return spot;
      }
    }
  }

  // 2. Longest-alias substring match (only when query doesn't name a different sub-venue)
  if (cleaned.length >= 4) {
    let bestSpot = null;
    let bestLen = 0;
    for (const spot of REGIONAL_KNOWN_LOCATIONS) {
      const candidates = [spot.name, ...(spot.aliases || [])];
      for (const cand of candidates) {
        const cLow = cand.toLowerCase();
        if (cleaned.includes(cLow) && cLow.length > bestLen) {
          bestSpot = spot;
          bestLen = cLow.length;
        }
      }
    }
    if (bestSpot) return bestSpot;
  }

  return null;
}

// In-memory geocode cache to prevent redundant OSM queries
const geocodeCache = new Map();

/**
 * Robust geocoding: handles exact coordinates, known spots, and smart OSM queries.
 */
export async function geocodeLocation(query, options = {}) {
  if (!query || typeof query !== 'string') return { lat: DEFAULT_TW_CENTER[0], lng: DEFAULT_TW_CENTER[1] };

  // 1. Check embedded coordinates
  const parsed = parseLocationCoords(query);
  if (parsed) return parsed;

  const cleanQuery = cleanLocationName(query);

  // 2. Check known spots registry
  const known = findKnownLocation(cleanQuery);
  if (known) return { lat: known.lat, lng: known.lng, name: known.name, area: known.area };

  // 3. Check memory cache
  const cacheKey = cleanQuery.toLowerCase();
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey);
  }

  // 4. Clean search term for OpenStreetMap Nominatim
  // Remove noisy prepositions that confuse geocoders (e.g. "opp. Waitrose", "gate 2", "car park opp.")
  const normalized = cleanQuery
    .replace(/\bopp\.?\b/gi, '')
    .replace(/\bopposite\b/gi, '')
    .replace(/\bnext to\b/gi, '')
    .replace(/\bnear\b/gi, '')
    .replace(/\bby\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const candidates = [
    cleanQuery,
    normalized !== cleanQuery ? normalized : null,
    !cleanQuery.toLowerCase().includes('uk') ? `${normalized}, UK` : null
  ].filter(Boolean);

  for (const cand of candidates) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(cand)}&countrycodes=gb&limit=1`;
      const res = await fetch(url, {
        headers: { 'Accept': 'application/json' },
        signal: options.signal
      });
      const data = await res.json();
      if (data && data.length > 0) {
        const result = {
          lat: parseFloat(data[0].lat),
          lng: parseFloat(data[0].lon),
          displayName: data[0].display_name
        };
        geocodeCache.set(cacheKey, result);
        return result;
      }
    } catch (e) {
      // Aborted or network error, continue to fallback
    }
  }

  if (options.allowFallback === false) {
    return null;
  }

  // 5. Fallback to UK/regional center only when explicitly permitted
  const fallback = { lat: DEFAULT_TW_CENTER[0], lng: DEFAULT_TW_CENTER[1] };
  geocodeCache.set(cacheKey, fallback);
  return fallback;
}

/**
 * Comprehensive Kent & Sussex town, village, landmark & county vocabulary
 * so typing ANY location in Kent or Sussex surfaces surrounding Kent & Sussex results.
 */
const EAST_SUSSEX_TERMS = [
  'east sussex', 'heathfield', 'etchingham', 'st leonards', 'st leonards-on-sea', 'st leonards on sea',
  'hastings', 'eastbourne', 'beachy head', 'brighton', 'hove', 'brighton & hove', 'lewes', 'rye', 'battle',
  'crowborough', 'uckfield', 'bexhill', 'bexhill-on-sea', 'wadhurst', 'mayfield', 'burwash',
  'robertsbridge', 'ticehurst', 'hurst green', 'flimwell', 'forest row', 'hartfield', 'buxted',
  'hailsham', 'polegate', 'seaford', 'newhaven', 'peacehaven', 'herstmonceux', 'ninfield',
  'sedlescombe', 'winchelsea', 'camber', 'ashdown forest', 'cuckoo trail', 'pevensey',
  'ringmer', 'alfriston', 'frant', 'groombridge', 'eridge', 'rotherfield', 'cross in hand',
  'horam', 'hellingly', 'punnetts town', 'broad oak', 'stones cross',
];

const KENT_ONLY_TERMS = [
  'kent', 'tunbridge wells', 'royal tunbridge wells', 'tonbridge', 'sevenoaks', 'bewl water', 'bewl',
  'lamberhurst', 'bedgebury', 'goudhurst', 'cranbrook', 'hawkhurst', 'tenterden', 'paddock wood',
  'pembury', 'southborough', 'rusthall', 'penshurst', 'edenbridge', 'westerham', 'maidstone',
  'canterbury', 'ashford', 'folkestone', 'dover', 'dartford', 'deal', 'ramsgate', 'margate',
  'broadstairs', 'whitstable', 'herne bay', 'faversham', 'sittingbourne', 'chatham', 'rochester',
  'gillingham', 'gravesend', 'medway', 'hythe', 'sandwich', 'staplehurst',
  'marden', 'headcorn', 'yalding', 'hadlow', 'hildenborough', 'speldhurst', 'langton green',
  'brenchley', 'matfield', 'horsmonden', 'kilndown', 'benenden', 'rolvenden', 'sissinghurst',
  'scotney', 'pantiles', 'dunorlan', 'calverley', 'high rocks', 'broadwater warren',
];

const WEST_SUSSEX_TERMS = [
  'west sussex', 'east grinstead', 'haywards heath', 'burgess hill', 'crawley', 'horsham', 'worthing',
  'chichester', 'arundel', 'bognor', 'bognor regis', 'littlehampton', 'shoreham', 'shoreham-by-sea',
  'steyning', 'petworth', 'midhurst', 'billingshurst', 'pulborough', 'hassocks', 'hurstpierpoint',
  'cuckfield', 'lindfield', 'turners hill', 'copthorne', 'gatwick',
];

export const KENT_AND_SUSSEX_TERMS = [
  // Counties & regions
  'kent', 'sussex', 'east sussex', 'west sussex', 'kent & east sussex', 'kent and east sussex',
  'kent & sussex', 'kent and sussex', 'high weald', 'weald', 'south east',
  ...EAST_SUSSEX_TERMS,
  ...KENT_ONLY_TERMS,
  ...WEST_SUSSEX_TERMS,
];

const KENT_SUSSEX_POSTCODE_RE = /^(?:tn|bn|me|ct|rh|da)\d{1,2}(?:\s*\d[a-z]{2})?$/i;

const SURROUNDING_AREA_CATCHMENTS = {
  kent_sussex: KENT_AND_SUSSEX_TERMS,
  surrey: [
    'surrey', 'guildford', 'reigate', 'redhill', 'dorking', 'oxted', 'caterham', 'epsom',
    'farnham', 'woking', 'leatherhead', 'godalming', 'haslemere', 'banstead', 'weybridge'
  ],
  london: [
    'london', 'greater london', 'south london', 'east london', 'west london', 'north london',
    'central london', 'croydon', 'bromley', 'greenwich', 'richmond', 'wimbledon', 'clapham'
  ]
};

/**
 * Regional hierarchy mapping for UK county & broad region searches.
 * Enables sponsors (e.g., law firms, clinics, regional brands) to search
 * broad catchments like 'Kent', 'East Sussex', or 'South East' and match all
 * local towns and clubs operating within that region.
 */
export const UK_REGIONAL_CATCHMENTS = {
  'south east': [
    ...KENT_AND_SUSSEX_TERMS,
    ...SURROUNDING_AREA_CATCHMENTS.surrey,
    'oxford', 'oxfordshire', 'port meadow', 'reading', 'berkshire', 'hampshire', 'southampton', 'portsmouth', 'winchester', 'buckinghamshire', 'milton keynes', 'isle of wight',
    'regional'
  ],
  'se': [
    ...KENT_AND_SUSSEX_TERMS
  ],
  'kent and sussex': KENT_AND_SUSSEX_TERMS,
  'kent & sussex': KENT_AND_SUSSEX_TERMS,
  'kent': KENT_ONLY_TERMS,
  'east sussex': EAST_SUSSEX_TERMS,
  'sussex': ['sussex', ...EAST_SUSSEX_TERMS, ...WEST_SUSSEX_TERMS],
  'west sussex': WEST_SUSSEX_TERMS,
  'surrey': SURROUNDING_AREA_CATCHMENTS.surrey,
  'london': [
    ...SURROUNDING_AREA_CATCHMENTS.london,
    'hampstead', 'hampstead heath', 'parliament hill', 'highgate', 'camden', 'islington', 'hackney', 'brixton', 'shoreditch', 'kensington', 'chelsea', 'fulham', 'wandsworth', 'stratford', 'nw5', 'sw', 'se', 'e1', 'n1',
  ],
  'south west': [
    'south west', 'bath', 'claverton', 'warleigh weir', 'bristol', 'conham', 'frome', 'oakhill', 'somerset',
    'bude', 'cornwall', 'summerleaze', 'devon', 'exeter', 'plymouth', 'torquay', 'dorset', 'bournemouth', 'poole',
    'wiltshire', 'salisbury', 'swindon', 'gloucester', 'cheltenham', 'gloucestershire', 'cotswolds', 'taunton', 'stroud',
  ],
  'east of england': [
    'east of england', 'cambridge', 'cambridgeshire', 'norwich', 'norfolk', 'ipswich', 'suffolk', 'essex', 'chelmsford', 'colchester', 'southend', 'hertfordshire', 'st albans', 'watford', 'bedford', 'luton', 'peterborough',
  ],
  'midlands': [
    'midlands', 'west midlands', 'east midlands', 'birmingham', 'coventry', 'wolverhampton', 'warwick', 'leamington', 'stratford',
    'nottingham', 'nottinghamshire', 'leicester', 'leicestershire', 'derby', 'derbyshire', 'peak district', 'lincoln', 'northampton', 'worcester', 'shrewsbury', 'stoke', 'stafford',
  ],
  'north west': [
    'north west', 'manchester', 'greater manchester', 'salford', 'liverpool', 'merseyside', 'chester', 'cheshire', 'lancaster', 'preston', 'lancashire', 'lake district', 'cumbria', 'windermere', 'keswick', 'kendal', 'blackpool', 'bolton', 'stockport', 'wirral',
  ],
  'yorkshire': [
    'yorkshire', 'york', 'leeds', 'sheffield', 'bradford', 'hull', 'harrogate', 'scarborough', 'whitby', 'huddersfield', 'wakefield', 'doncaster', 'yorkshire dales', 'north york moors',
  ],
  'north east': [
    'north east', 'newcastle', 'tyne', 'gateshead', 'durham', 'sunderland', 'middlesbrough', 'northumberland', 'alnwick', 'tynemouth',
  ],
  'wales': [
    'wales', 'cardiff', 'swansea', 'newport', 'bangor', 'aberytwyth', 'aberystwyth', 'snowdonia', 'eryri', 'pembrokeshire', 'brecon', 'gower', 'tenby', 'wrexham', 'conwy',
  ],
  'scotland': [
    'scotland', 'scottish highlands', 'highlands', 'moray', 'forres', 'river findhorn', 'findhorn', 'sluie', 'inverness', 'nairn', 'elgin', 'aviemore', 'cairngorms',
    'edinburgh', 'glasgow', 'aberdeen', 'dundee', 'stirling', 'perth', 'st andrews', 'fort william', 'oban', 'skye', 'fife', 'lothian',
  ],
  'northern ireland': [
    'northern ireland', 'belfast', 'derry', 'londonderry', 'lisburn', 'newry', 'bangor', 'antrim', 'causeway',
  ],
};

/**
 * Detects whether a free-text search query refers to a geographic location
 * (town, village, county, region, or UK postcode) and returns its surrounding area terms.
 */
export function detectSurroundingArea(query) {
  if (!query || typeof query !== 'string') return null;
  const raw = query.trim().toLowerCase();
  if (raw.length < 2) return null;

  // Strip trailing ", uk" / ", england" and normalize "&" / "and"
  const q = raw
    .replace(/,\s*(uk|united kingdom|england)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!q) return null;

  // 1. Kent & Sussex postcode check (e.g. "TN19", "TN19 7AG", "BN1", "ME14")
  if (KENT_SUSSEX_POSTCODE_RE.test(q)) {
    return { area: 'kent_sussex', terms: KENT_AND_SUSSEX_TERMS };
  }

  // 2. Check known area catchments (exact match or whole-word match inside query, e.g. "etchingham, east sussex" or "walks in kent")
  const checkTerms = (terms) =>
    terms.some((term) => {
      if (q === term) return true;
      if (term.length >= 4 && q.includes(term)) {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(?:^|[\\s,&/-])${escaped}(?:$|[\\s,&/-])`, 'i').test(q);
      }
      return false;
    });

  if (checkTerms(KENT_AND_SUSSEX_TERMS)) {
    return { area: 'kent_sussex', terms: KENT_AND_SUSSEX_TERMS };
  }

  if (checkTerms(SURROUNDING_AREA_CATCHMENTS.surrey)) {
    return { area: 'surrey', terms: [...SURROUNDING_AREA_CATCHMENTS.surrey, ...KENT_AND_SUSSEX_TERMS] };
  }

  if (checkTerms(SURROUNDING_AREA_CATCHMENTS.london)) {
    return { area: 'london', terms: SURROUNDING_AREA_CATCHMENTS.london };
  }

  // 3. Also check REGIONAL_KNOWN_LOCATIONS names/aliases (all are in Kent & Sussex)
  const known = findKnownLocation(q);
  if (known) {
    return { area: 'kent_sussex', terms: KENT_AND_SUSSEX_TERMS };
  }

  return null;
}

/**
 * Returns a match score for a searchable item against a query:
 * - 2: Direct text/location match
 * - 1: Surrounding area match (e.g. user typed "Kent", "Sussex", "Etchingham", "TN19", etc.
 *      and the item is anywhere in Kent & Sussex)
 * - 0: No match
 */
export function getLocationSearchRank(itemSearchText, query) {
  if (!query || !query.trim()) return 2;
  const q = query.trim().toLowerCase();
  const corpus = String(itemSearchText || '').toLowerCase();

  if (corpus.includes(q)) return 2;

  const areaMatch = detectSurroundingArea(q);
  if (areaMatch) {
    if (areaMatch.terms.some((term) => corpus.includes(term))) {
      return 1;
    }
    // Also match Kent & Sussex postcodes inside item corpus (e.g. "TN19 7AG")
    if (areaMatch.area === 'kent_sussex' && /\b(?:tn|bn|me|ct|rh|da)\d{1,2}\b/i.test(corpus)) {
      return 1;
    }
  }

  return 0;
}

/**
 * Returns comprehensive searchable location and regional keywords for a community.
 */
export function getCommunitySearchText(comm) {
  if (!comm) return '';
  const parts = [
    comm.name,
    comm.description,
    comm.category,
    comm.location_name,
    comm.location,
    comm.city,
    comm.county,
    comm.region,
    comm.postcode,
    ...(Array.isArray(comm.tags) ? comm.tags : [])
  ];

  const id = comm.id || '';
  if (id.includes('mankind') || id.includes('heathfield') || id.includes('golden')) {
    parts.push('heathfield', 'east sussex', 'sussex', 'high weald', 'south east', 'se', 'cuckoo trail');
  }
  if (id.includes('walks') || id.includes('bewl')) {
    parts.push('bewl water', 'lamberhurst', 'kent', 'east sussex', 'sussex', 'south east', 'se', 'wadhurst');
  }
  if (id.includes('breathe') || id.includes('ruth') || id.includes('acut8')) {
    parts.push('st leonards', 'st leonards-on-sea', 'hastings', 'east sussex', 'sussex', 'coast', 'south east', 'se');
  }
  if (id.includes('performance') || id.includes('6i2uv') || id.includes('tunbridge')) {
    parts.push('tunbridge wells', 'kent', 'south east', 'se', 'pantiles', 'common');
  }
  if (id.includes('network') || id.includes('leaders')) {
    parts.push('kent', 'east sussex', 'west sussex', 'sussex', 'south east', 'se', 'regional', 'uk', 'global', 'all');
  }

  const locName = ((comm.location_name || comm.location || '')).toLowerCase();
  if (locName.includes('heathfield')) {
    parts.push('east sussex', 'sussex', 'south east', 'high weald');
  }
  if (locName.includes('tunbridge wells') || locName.includes('tonbridge') || locName.includes('sevenoaks')) {
    parts.push('kent', 'south east');
  }
  if (locName.includes('st leonards') || locName.includes('hastings') || locName.includes('eastbourne')) {
    parts.push('east sussex', 'sussex', 'south east', 'coast');
  }
  if (locName.includes('bewl')) {
    parts.push('kent', 'east sussex', 'sussex', 'south east');
  }

  return parts.filter(Boolean).join(' ').toLowerCase();
}

/**
 * Intelligent regional & keyword matcher for partner and discovery searches.
 * Handles exact town names, club names, county names, and broad umbrella regions
 * (e.g. 'South East', 'Kent', 'Sussex').
 */
export function matchCommunityLocation(comm, query) {
  if (!query || !query.trim()) return true;
  const q = query.trim().toLowerCase();

  let searchCorpus = getCommunitySearchText(comm);
  // Avoid matching street names like "London Road" in Kent/Sussex as Greater London
  if (q === 'london') {
    searchCorpus = searchCorpus.replace(/\blondon\s+(?:rd|road|st|street|ln|lane|ave|avenue|way|hill)\b/gi, '');
  }

  // 1. Direct substring match
  if (searchCorpus.includes(q)) return true;

  // 2. Check catchment expansions (e.g. 'south east', 'kent', 'east sussex', 'london')
  const catchmentTerms = UK_REGIONAL_CATCHMENTS[q];
  if (catchmentTerms) {
    if (catchmentTerms.some((term) => searchCorpus.includes(term))) {
      return true;
    }
    return false;
  }

  for (const [region, subTerms] of Object.entries(UK_REGIONAL_CATCHMENTS)) {
    if (q.includes(region) && region.length >= 4) {
      if (subTerms.some((term) => searchCorpus.includes(term))) {
        return true;
      }
    }
  }

  // 3. Multi-word search (every token >= 2 chars must match)
  const tokens = q.split(/\s+/).filter(t => t.length > 1);
  if (tokens.length > 1 && tokens.every(t => searchCorpus.includes(t))) {
    return true;
  }

  return false;
}


// =============================================================================
// NATIONAL UK GEOGRAPHIC UTILITIES (Haversine Miles, UK Cities & UK Regions)
// =============================================================================

export const DEFAULT_UK_CENTER = [54.2, -2.4];
export const DEFAULT_UK_ZOOM = 6;
export const DEFAULT_RADIUS_MILES = 20;

export const RADIUS_MILES_OPTIONS = [
  { value: 5, label: '5 miles' },
  { value: 10, label: '10 miles' },
  { value: 20, label: '20 miles' },
  { value: 50, label: '50 miles' },
  { value: 'all', label: 'All UK' },
];

/**
 * Great-circle Haversine distance in statute miles between two lat/lng pairs.
 */
export function haversineMiles(lat1, lng1, lat2, lng2) {
  const a1 = Number(lat1);
  const o1 = Number(lng1);
  const a2 = Number(lat2);
  const o2 = Number(lng2);
  if ([a1, o1, a2, o2].some((v) => Number.isNaN(v))) return null;

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 3958.7613; // Earth mean radius in miles
  const dLat = toRad(a2 - a1);
  const dLng = toRad(o2 - o1);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a1)) * Math.cos(toRad(a2)) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatDistanceMiles(miles) {
  if (miles == null || Number.isNaN(Number(miles))) return '';
  const m = Number(miles);
  if (m < 0.8) return '< 1 mi';
  if (m < 10) return `${m.toFixed(1)} mi`;
  return `${Math.round(m)} mi`;
}

/**
 * Fast synchronous coordinate lookup for major UK cities, towns & active hubs
 * so signed-in user locations and search queries resolve without waiting on a network call.
 */
export const UK_TOWN_COORDS = [
  // Active & South East hubs
  { name: 'Tunbridge Wells', lat: 51.1322, lng: 0.2637, region: 'South East', aliases: ['royal tunbridge wells', 'tw', 'southborough', 'rusthall', 'pembury'] },
  { name: 'Tonbridge', lat: 51.1965, lng: 0.2740, region: 'South East', aliases: ['hildenborough'] },
  { name: 'Sevenoaks', lat: 51.2720, lng: 0.1880, region: 'South East', aliases: [] },
  { name: 'Heathfield', lat: 50.9680, lng: 0.2530, region: 'South East', aliases: ['cuckoo trail', 'horam', 'mayfield'] },
  { name: 'Brighton & Hove', lat: 50.8225, lng: -0.1372, region: 'South East', aliases: ['brighton', 'hove', 'aldrington', 'portslade'] },
  { name: 'Hastings', lat: 50.8540, lng: 0.5730, region: 'South East', aliases: ['st leonards', 'st leonards-on-sea', 'bexhill'] },
  { name: 'Eastbourne', lat: 50.7684, lng: 0.2905, region: 'South East', aliases: ['beachy head', 'seaford'] },
  { name: 'Lewes', lat: 50.8738, lng: 0.0088, region: 'South East', aliases: [] },
  { name: 'Crowborough', lat: 51.0550, lng: 0.1600, region: 'South East', aliases: ['uckfield', 'ashdown forest'] },
  { name: 'Robertsbridge', lat: 50.9854, lng: 0.4715, region: 'South East', aliases: ['battle', 'etchingham', 'wadhurst', 'lamberhurst', 'bewl water'] },
  { name: 'Canterbury', lat: 51.2802, lng: 1.0789, region: 'South East', aliases: ['whitstable', 'herne bay', 'faversham'] },
  { name: 'Maidstone', lat: 51.2720, lng: 0.5290, region: 'South East', aliases: ['ashford', 'medway', 'rochester'] },
  { name: 'Guildford', lat: 51.2362, lng: -0.5704, region: 'South East', aliases: ['surrey', 'reigate', 'dorking', 'farnham', 'woking'] },
  { name: 'Oxford', lat: 51.7520, lng: -1.2577, region: 'South East', aliases: ['port meadow', 'oxfordshire', 'abingdon', 'witney'] },
  { name: 'Reading', lat: 51.4543, lng: -0.9781, region: 'South East', aliases: ['berkshire', 'henley', 'maidenhead', 'windsor'] },
  { name: 'Southampton', lat: 50.9097, lng: -1.4044, region: 'South East', aliases: ['winchester', 'new forest', 'hampshire'] },
  { name: 'Portsmouth', lat: 50.8198, lng: -1.0880, region: 'South East', aliases: ['southsea', 'chichester'] },
  { name: 'Milton Keynes', lat: 52.0406, lng: -0.7594, region: 'South East', aliases: ['buckinghamshire'] },
  // London
  { name: 'London', lat: 51.5074, lng: -0.1278, region: 'London', aliases: ['greater london', 'central london', 'south london', 'east london', 'west london'] },
  { name: 'North London', lat: 51.5563, lng: -0.1514, region: 'London', aliases: ['hampstead', 'hampstead heath', 'parliament hill', 'highgate', 'camden', 'islington', 'crouch end', 'muswell hill'] },
  { name: 'Richmond', lat: 51.4613, lng: -0.3037, region: 'London', aliases: ['kingston', 'wimbledon', 'putney', 'clapham'] },
  // South West
  { name: 'Bath', lat: 51.3758, lng: -2.3599, region: 'South West', aliases: ['claverton', 'warleigh weir', 'bathampton', 'keynsham'] },
  { name: 'Bristol', lat: 51.4545, lng: -2.5879, region: 'South West', aliases: ['conham', 'conham river park', 'clifton', 'bedminster'] },
  { name: 'Frome', lat: 51.2308, lng: -2.3201, region: 'South West', aliases: ['oakhill', 'oakhill ponds', 'somerset', 'glastonbury', 'wells', 'bruton'] },
  { name: 'Bude', lat: 50.8266, lng: -4.5446, region: 'South West', aliases: ['bude sea pool', 'summerleaze', 'cornwall', 'widemouth'] },
  { name: 'Exeter', lat: 50.7184, lng: -3.5339, region: 'South West', aliases: ['devon', 'exmouth', 'topsham'] },
  { name: 'Plymouth', lat: 50.3755, lng: -4.1427, region: 'South West', aliases: ['dartmoor', 'totnes', 'salcombe'] },
  { name: 'Newquay', lat: 50.4155, lng: -5.0737, region: 'South West', aliases: ['st ives', 'falmouth', 'truro', 'penzance', 'padstow'] },
  { name: 'Bournemouth', lat: 50.7192, lng: -1.8808, region: 'South West', aliases: ['poole', 'dorset', 'christchurch', 'weymouth'] },
  { name: 'Cheltenham', lat: 51.8994, lng: -2.0783, region: 'South West', aliases: ['gloucester', 'stroud', 'cotswolds', 'cirencester'] },
  { name: 'Salisbury', lat: 51.0688, lng: -1.7945, region: 'South West', aliases: ['wiltshire', 'swindon', 'marlborough'] },
  // East of England
  { name: 'Cambridge', lat: 52.2053, lng: 0.1218, region: 'East of England', aliases: ['cambridgeshire', 'ely'] },
  { name: 'Norwich', lat: 52.6309, lng: 1.2974, region: 'East of England', aliases: ['norfolk', 'cromer'] },
  { name: 'Ipswich', lat: 52.0567, lng: 1.1482, region: 'East of England', aliases: ['suffolk', 'aldeburgh', 'southwold', 'bury st edmunds'] },
  { name: 'Chelmsford', lat: 51.7356, lng: 0.4685, region: 'East of England', aliases: ['essex', 'colchester', 'southend', 'leigh-on-sea'] },
  { name: 'St Albans', lat: 51.7520, lng: -0.3360, region: 'East of England', aliases: ['hertfordshire', 'watford', 'hitchin'] },
  // Midlands
  { name: 'Birmingham', lat: 52.4862, lng: -1.8904, region: 'Midlands', aliases: ['west midlands', 'solihull', 'sutton coldfield', 'coventry'] },
  { name: 'Nottingham', lat: 52.9548, lng: -1.1581, region: 'Midlands', aliases: ['east midlands', 'nottinghamshire'] },
  { name: 'Leicester', lat: 52.6369, lng: -1.1398, region: 'Midlands', aliases: ['leicestershire'] },
  { name: 'Derby', lat: 52.9225, lng: -1.4746, region: 'Midlands', aliases: ['derbyshire', 'peak district', 'buxton', 'matlock'] },
  { name: 'Warwick', lat: 52.2823, lng: -1.5849, region: 'Midlands', aliases: ['leamington spa', 'stratford-upon-avon'] },
  { name: 'Worcester', lat: 52.1936, lng: -2.2216, region: 'Midlands', aliases: ['malvern', 'hereford', 'shrewsbury'] },
  // North West
  { name: 'Manchester', lat: 53.4808, lng: -2.2426, region: 'North West', aliases: ['greater manchester', 'salford', 'stockport', 'altrincham', 'didsbury'] },
  { name: 'Liverpool', lat: 53.4084, lng: -2.9916, region: 'North West', aliases: ['merseyside', 'wirral'] },
  { name: 'Chester', lat: 53.1930, lng: -2.8931, region: 'North West', aliases: ['cheshire', 'knutsford', 'macclesfield'] },
  { name: 'Lake District', lat: 54.4609, lng: -3.0886, region: 'North West', aliases: ['windermere', 'keswick', 'ambleside', 'kendal', 'cumbria', 'lancaster'] },
  // Yorkshire
  { name: 'Leeds', lat: 53.8008, lng: -1.5491, region: 'Yorkshire', aliases: ['west yorkshire', 'ilkley', 'otley'] },
  { name: 'Sheffield', lat: 53.3811, lng: -1.4701, region: 'Yorkshire', aliases: ['south yorkshire'] },
  { name: 'York', lat: 53.9591, lng: -1.0815, region: 'Yorkshire', aliases: ['north yorkshire', 'harrogate', 'scarborough', 'whitby'] },
  // North East
  { name: 'Newcastle', lat: 54.9783, lng: -1.6178, region: 'North East', aliases: ['newcastle upon tyne', 'tynemouth', 'whitley bay', 'gateshead', 'durham', 'northumberland'] },
  // Wales
  { name: 'Cardiff', lat: 51.4816, lng: -3.1791, region: 'Wales', aliases: ['penarth', 'south wales', 'newport'] },
  { name: 'Swansea', lat: 51.6214, lng: -3.9436, region: 'Wales', aliases: ['gower', 'mumbles', 'pembrokeshire', 'tenby'] },
  { name: 'Snowdonia', lat: 53.0685, lng: -4.0763, region: 'Wales', aliases: ['eryri', 'bangor', 'conwy', 'north wales', 'aberystwyth', 'brecon'] },
  // Scotland
  { name: 'River Findhorn', lat: 57.5425, lng: -3.6435, region: 'Scotland', aliases: ['forres', 'sluie', 'sluie walks', 'findhorn', 'moray', 'nairn', 'elgin'] },
  { name: 'Inverness', lat: 57.4778, lng: -4.2247, region: 'Scotland', aliases: ['highlands', 'scottish highlands', 'aviemore', 'cairngorms'] },
  { name: 'Edinburgh', lat: 55.9533, lng: -3.1883, region: 'Scotland', aliases: ['portobello', 'leith', 'lothian', 'north berwick'] },
  { name: 'Glasgow', lat: 55.8642, lng: -4.2518, region: 'Scotland', aliases: ['loch lomond', 'stirling'] },
  { name: 'Aberdeen', lat: 57.1497, lng: -2.0943, region: 'Scotland', aliases: ['stonehaven', 'dundee', 'st andrews', 'perth'] },
  // Northern Ireland
  { name: 'Belfast', lat: 54.5973, lng: -5.9301, region: 'Northern Ireland', aliases: ['northern ireland', 'derry', 'antrim', 'portrush'] },
];

export const UK_NATIONS_AND_REGIONS = [
  { id: 'South East', label: 'South East', center: [51.15, 0.15], zoom: 9, bounds: [[50.65, -1.65], [51.95, 1.50]] },
  { id: 'London', label: 'London', center: [51.5074, -0.1278], zoom: 11, bounds: [[51.28, -0.52], [51.70, 0.30]] },
  { id: 'South West', label: 'South West', center: [51.10, -3.10], zoom: 8, bounds: [[49.95, -5.75], [52.05, -1.60]] },
  { id: 'East of England', label: 'East of England', center: [52.20, 0.55], zoom: 8, bounds: [[51.45, -0.55], [53.00, 1.80]] },
  { id: 'Midlands', label: 'Midlands', center: [52.65, -1.55], zoom: 8, bounds: [[51.95, -3.05], [53.45, -0.10]] },
  { id: 'North West', label: 'North West', center: [53.75, -2.65], zoom: 8, bounds: [[53.00, -3.65], [55.15, -1.95]] },
  { id: 'Yorkshire', label: 'Yorkshire', center: [53.85, -1.25], zoom: 8, bounds: [[53.30, -2.35], [54.55, 0.15]] },
  { id: 'North East', label: 'North East', center: [54.95, -1.70], zoom: 8, bounds: [[54.45, -2.70], [55.82, -1.00]] },
  { id: 'Wales', label: 'Wales', center: [52.30, -3.75], zoom: 8, bounds: [[51.35, -5.45], [53.45, -2.65]] },
  { id: 'Scotland', label: 'Scotland', center: [56.75, -4.10], zoom: 7, bounds: [[54.65, -7.65], [58.75, -1.65]] },
  { id: 'Northern Ireland', label: 'Northern Ireland', center: [54.65, -6.70], zoom: 8, bounds: [[54.00, -8.25], [55.35, -5.40]] },
];

/**
 * Synchronously resolves a free-text UK location string (e.g. "Tunbridge Wells", "Bath", "North London")
 * into { lat, lng, name, region } if matched in our embedded coords, known spots, or UK towns registry.
 */
export function resolveLocationStringCoords(locationStr) {
  if (!locationStr || typeof locationStr !== 'string') return null;

  const embedded = parseLocationCoords(locationStr);
  if (embedded) {
    return { lat: embedded.lat, lng: embedded.lng, name: cleanLocationName(locationStr), region: getUkRegionForCoords(embedded.lat, embedded.lng) };
  }

  const cleaned = cleanLocationName(locationStr).toLowerCase().trim();
  if (!cleaned) return null;

  // Check exact / alias match in UK_TOWN_COORDS (prefer longest match)
  let bestTown = null;
  let bestLen = 0;
  for (const t of UK_TOWN_COORDS) {
    const candidates = [t.name.toLowerCase(), ...(t.aliases || [])];
    for (const cand of candidates) {
      if (cleaned === cand || (cand.length >= 4 && cleaned.includes(cand))) {
        if (cand.length > bestLen) {
          bestTown = t;
          bestLen = cand.length;
        }
      }
    }
  }
  if (bestTown) {
    return { lat: bestTown.lat, lng: bestTown.lng, name: bestTown.name, region: bestTown.region };
  }

  const localSpot = findKnownLocation(cleaned);
  if (localSpot) {
    return { lat: localSpot.lat, lng: localSpot.lng, name: localSpot.name, region: 'South East' };
  }

  return null;
}

/**
 * Accurately resolves { lat, lng } for any community or event without faking Tunbridge Wells coords.
 * Returns null if no reliable coordinates exist.
 */
export function resolveEntityCoords(entity, fallbackCommunity = null) {
  if (!entity) return fallbackCommunity ? resolveEntityCoords(fallbackCommunity, null) : null;

  if (entity.lat != null && entity.lng != null && !Number.isNaN(Number(entity.lat)) && !Number.isNaN(Number(entity.lng))) {
    const lat = Number(entity.lat);
    const lng = Number(entity.lng);
    if (lat !== 0 || lng !== 0) return { lat, lng };
  }

  const rawLoc = entity.location_name || entity.location || '';
  const parsed = parseLocationCoords(rawLoc);
  if (parsed) return parsed;

  const fromStr = resolveLocationStringCoords(rawLoc) || resolveLocationStringCoords(entity.name || entity.title || '');
  if (fromStr) return { lat: fromStr.lat, lng: fromStr.lng };

  if (fallbackCommunity && fallbackCommunity !== entity) {
    return resolveEntityCoords(fallbackCommunity, null);
  }

  return null;
}

/**
 * Classifies a UK lat/lng coordinate into one of the standard UK Nations & Regions.
 */
export function getUkRegionForCoords(lat, lng) {
  const la = Number(lat);
  const lo = Number(lng);
  if (Number.isNaN(la) || Number.isNaN(lo)) return 'United Kingdom';

  if (la >= 55.15) return 'Scotland';
  if (lo <= -5.35 && la >= 53.95 && la <= 55.45) return 'Northern Ireland';
  // Greater London core
  if (la >= 51.30 && la <= 51.69 && lo >= -0.49 && lo <= 0.25) return 'London';
  // Wales
  if (lo <= -2.75 && la >= 51.35 && la <= 53.45) return 'Wales';
  // South West (Bath, Bristol, Frome, Bude, Devon, Cornwall, Dorset, Somerset, Glos)
  if (la < 52.05 && lo <= -1.65) return 'South West';
  // South East (Kent, Sussex, Surrey, Hants, Oxon, Berks, Bucks)
  if (la < 52.05 && lo > -1.65) return 'South East';
  // North East
  if (la >= 54.45 && lo > -2.30) return 'North East';
  // North West
  if (la >= 53.05 && lo <= -1.95) return 'North West';
  // Yorkshire
  if (la >= 53.30 && la < 54.55 && lo > -1.95) return 'Yorkshire';
  // East of England
  if (la >= 51.65 && la < 53.05 && lo >= -0.30) return 'East of England';
  // Midlands
  if (la >= 52.00 && la < 53.35) return 'Midlands';

  return 'United Kingdom';
}

export function getUkRegionForEntity(entity, fallbackCommunity = null) {
  const coords = resolveEntityCoords(entity, fallbackCommunity);
  if (coords) return getUkRegionForCoords(coords.lat, coords.lng);
  const text = `${entity?.location_name || entity?.location || ''} ${entity?.name || ''}`.toLowerCase();
  for (const reg of UK_NATIONS_AND_REGIONS) {
    const terms = UK_REGIONAL_CATCHMENTS[reg.id.toLowerCase()] || [];
    if (terms.some((t) => t.length >= 4 && text.includes(t))) return reg.id;
  }
  return 'United Kingdom';
}

/**
 * Finds the closest known UK town from UK_TOWN_COORDS within maxMiles (instant, zero network).
 */
export function findNearestUkTown(lat, lng, maxMiles = 14) {
  const la = Number(lat);
  const lo = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return null;
  let best = null;
  let bestDist = Infinity;
  for (const town of UK_TOWN_COORDS) {
    const d = haversineMiles(la, lo, town.lat, town.lng);
    if (d < bestDist) {
      bestDist = d;
      best = town;
    }
  }
  if (best && bestDist <= maxMiles) {
    return { name: best.name, region: best.region, distanceMiles: bestDist };
  }
  return null;
}

/**
 * Resolves device (lat, lng) into a clean human-readable UK town name.
 * Uses instant local lookup if right in a known town, and calls /api/geo/me reverse-geocode for exact villages/towns.
 */
export async function resolveCoordsToUkPlaceName(lat, lng) {
  const nearest = findNearestUkTown(lat, lng, 6);
  try {
    const res = await fetch(`/api/geo/me?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`);
    if (res.ok) {
      const data = await res.json();
      if (data?.available && data?.label && data.label !== 'Near You') {
        return data.label;
      }
    }
  } catch {}
  if (nearest?.name) return nearest.name;
  const broader = findNearestUkTown(lat, lng, 18);
  return broader?.name || 'Near You';
}
