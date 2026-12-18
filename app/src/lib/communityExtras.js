/**
 * Modular Community Add-Ons ("Installable Modules") Architecture.
 * Keeps the core UI ultra-clean for casual clubs while letting outdoor, fitness,
 * wellbeing, and multi-chapter clubs install only the modules they actually need.
 */

export const COMMUNITY_MODULES = [
  {
    id: 'waiver',
    name: 'Digital Member Waiver',
    badge: 'Safety',
    icon: '🛡️',
    shortDesc: '1-time per-club participation waiver with a green ✓ Waiver badge in Roll Call & QR Check-In.',
    bestFor: 'Cold-water, fitness, outdoor & adventure clubs',
  },
  {
    id: 'outdoor',
    name: 'Outdoor Logistics & Weather Alerts',
    badge: 'Field Ops',
    icon: '🧭',
    shortDesc: 'Unlocks what3words (///), Parking notes, Bad-Weather Backup spots & 1-Tap Weather Swap Alerts on events.',
    bestFor: 'Wild swimming, trail running, walking & coastal groups',
  },
  {
    id: 'first_timer',
    name: 'First-Timer Guide & Kit List',
    badge: 'Onboarding',
    icon: '👋',
    shortDesc: 'Adds a clean "How a Session Runs" rhythm & "What to Bring" checklist to welcome nervous newcomers.',
    bestFor: 'All welcoming clubs & structured sessions',
  },
  {
    id: 'team_rota',
    name: 'Volunteer Team & Lead on Duty',
    badge: 'Governance',
    icon: '👥',
    shortDesc: 'Displays a "Meet the Team" grid of Co-Leaders and lets you tag who is Lead on Duty for each session.',
    bestFor: 'Committee-run clubs & multi-chapter networks',
  },
  {
    id: 'safeguarding',
    name: 'Safeguarding & Crisis Helplines',
    badge: 'Wellbeing',
    icon: '💚',
    shortDesc: 'Adds a Safeguarding commitment (Notice · Respond · Record · Escalate) & 24/7 Samaritans, Mind & CALM footer.',
    bestFor: 'Mental health, men’s/women’s wellbeing & peer-support clubs',
  },
  {
    id: 'fundraising',
    name: 'Club Support, Donations & Merch',
    badge: 'Funding',
    icon: '💛',
    shortDesc: 'Accept 0%-fee Stripe Connect donations (optional donor tip to More) and/or link JustGiving & Merch Shop.',
    bestFor: 'Free grassroots clubs, CICs & charities',
  },
  {
    id: 'crew_roster',
    name: 'Event Crew & Volunteer Shifts',
    badge: 'Big Events',
    icon: '🦺',
    shortDesc: 'Coordinate marshals, 1-tap shift signups, committee task checklists, and crew-only briefings for large events.',
    bestFor: 'Bonfire societies, fetes, parkruns, PTAs & charity events',
  },
];

export const VALID_MODULE_IDS = COMMUNITY_MODULES.map((m) => m.id);

export const MORE_PLATFORM_WAIVER_NOTICE =
  'Platform Notice: More Community Ltd provides software tools only and is not the organiser, host, medical adviser, or insurer of any community session or event.';

export const UK_GENERAL_CLUB_WAIVER_TEMPLATE = `PARTICIPATION ACKNOWLEDGEMENT & SAFETY WAIVER (UK)

1. Voluntary Participation & Inherent Risks
I confirm I am aged 18+ (or accompanied by a responsible parent/guardian where permitted) and am taking part voluntarily at my own risk. I understand this is a peer-led community group run by volunteers, not professional coaches or medical staff, and that physical/social activities carry inherent risks including slips, trips, falls, sprains, exertion-related injury, and changing weather or ground conditions.

2. Health, Readiness & Conduct
I consider myself in suitable physical health to take part and have sought medical advice from my GP where appropriate for any pre-existing conditions. I will not participate under the influence of alcohol or impairing drugs, will bring appropriate clothing/kit, will listen to my body, and accept an ongoing duty to sit out or update a volunteer lead if my health or circumstances change.

3. Emergency Contact & First Aid Consent
I have provided an accurate In Case of Emergency (ICE) contact and consent to volunteer leads calling 999, administering basic first aid where trained/appropriate, and sharing my emergency contact details with paramedics or emergency services if needed.

4. Personal Property
Any personal belongings, valuables, or equipment brought to a session are left entirely at my own risk.

5. Data Protection (UK GDPR) & Photography
I understand my waiver confirmation and emergency contact are stored securely for club safety and attendance administration only. I can opt out of group photography/social media below or tell a volunteer lead on the day.

6. Statutory Rights & Platform Notice
Nothing in this acknowledgement excludes or limits statutory rights or liability for death or personal injury caused by negligence (Unfair Contract Terms Act 1977 / Consumer Rights Act 2015). ${MORE_PLATFORM_WAIVER_NOTICE}`;

export const UK_COLD_WATER_WAIVER_TEMPLATE = `COLD-WATER & OUTDOOR PARTICIPATION ACKNOWLEDGEMENT (UK)

1. Voluntary Participation & Inherent Outdoor/Water Risks
I confirm I am aged 18+ and am taking part voluntarily in cold-water dipping and outdoor sessions at my own risk. I understand this is a peer-led community run by volunteers — not lifeguards, coaches, or medical professionals — and that open-water and outdoor activities involve serious inherent risks including cold-water shock, hypothermia, afterdrop, drowning, currents, tides, waves, submerged hazards, slips/trips on wet or rocky terrain, and waterborne illness or variable water quality.

2. Medical Fitness, Water Confidence & Safe Conduct
I have consulted my GP before taking part if I have any heart condition, high blood pressure, asthma, epilepsy, Raynaud’s, or other medical condition affected by cold water. I confirm I will not enter the water under the influence of alcohol or impairing drugs, will enter slowly to manage cold-water shock, stay within safe depth for my ability, never dip alone, follow safety briefings from volunteer leads, and accept an ongoing duty to sit out if my health or conditions change.

3. Emergency Contact & First Aid Consent
I have provided an accurate In Case of Emergency (ICE) contact and consent to volunteer leads calling 999/Coastguard, administering basic first aid or rewarming assistance, and sharing my emergency contact details with paramedics or emergency services if needed.

4. Personal Property
Clothing, bags, phones, keys, and personal belongings left ashore or at the meeting point are entirely at my own risk.

5. Data Protection (UK GDPR) & Photography
I understand my waiver record and emergency contact are stored securely solely for session safety and roll-call administration. I may opt out of group photos/social media below or notify a lead on the day.

6. Statutory Rights & Platform Notice
Nothing in this acknowledgement excludes or limits statutory rights or liability for death or personal injury caused by negligence (Unfair Contract Terms Act 1977 / Consumer Rights Act 2015). ${MORE_PLATFORM_WAIVER_NOTICE}`;

export const WAIVER_TEMPLATES = [
  {
    id: 'general',
    label: 'General Grassroots Club (UK)',
    description: 'Running, walking, cycling, sports, social & outdoor clubs',
    text: UK_GENERAL_CLUB_WAIVER_TEMPLATE,
  },
  {
    id: 'cold_water',
    label: 'Cold-Water & Wild Swimming (UK)',
    description: 'Includes cold-water shock, hypothermia, afterdrop, tides & water quality clauses',
    text: UK_COLD_WATER_WAIVER_TEMPLATE,
  },
];

export const DEFAULT_CLUB_WAIVER_TEXT = UK_GENERAL_CLUB_WAIVER_TEMPLATE;
export const WAIVER_VALIDITY_DAYS = 365;

export function getEffectiveWaiverText(community) {
  const custom = String(community?.waiver_text || '').trim();
  return custom || DEFAULT_CLUB_WAIVER_TEXT;
}

/**
 * Lightweight deterministic fingerprint of normalized waiver text
 * so any edit to a club's waiver automatically prompts members to re-confirm.
 */
export function computeWaiverVersion(text = '') {
  const normalized = String(text || DEFAULT_CLUB_WAIVER_TEXT)
    .replace(/\r\n/g, '\n')
    .replace(/\s+/g, ' ')
    .trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (ch + i);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex = `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
  return `wv-${hex.slice(0, 10)}`;
}

export const UK_CRISIS_HELPLINES = [
  { name: 'Samaritans', detail: '116 123 (24/7 free)', href: 'tel:116123' },
  { name: 'Mind', detail: '0300 123 3393', href: 'tel:03001233393' },
  { name: 'CALM Helpline', detail: '0800 58 58 58', href: 'tel:0800585858' },
];

export const DEFAULT_SAFEGUARDING_SUMMARY =
  'Notice · Respond · Record · Escalate — We are committed to creating a safe, welcoming, zero-hierarchy environment for everyone. If you or someone else is in immediate crisis, call 999 or speak to a volunteer lead privately.';

export function getEnabledModules(community) {
  if (!community) return [];
  const raw = Array.isArray(community.enabled_modules) ? community.enabled_modules : [];
  const set = new Set(raw.filter((id) => VALID_MODULE_IDS.includes(id)));
  // Graceful auto-detection if data was saved directly
  if (community.require_waiver) set.add('waiver');
  if (community.safeguarding_enabled || community.show_helpline_footer) set.add('safeguarding');
  if (
    (Array.isArray(community.first_timer_rhythm) && community.first_timer_rhythm.length > 0) ||
    (Array.isArray(community.first_timer_kit) && community.first_timer_kit.length > 0)
  ) {
    set.add('first_timer');
  }
  if (community.support_enabled || community.donate_url || community.shop_url) {
    set.add('fundraising');
  }
  return Array.from(set);
}

export function hasCommunityModule(community, moduleId) {
  if (!community || !moduleId) return false;
  return getEnabledModules(community).includes(moduleId);
}

export function sanitizeExternalUrl(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^(javascript|data|vbscript):/i.test(s)) return '';
  if (/^https?:\/\//i.test(s)) return s.slice(0, 400);
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(s)) return `https://${s}`.slice(0, 400);
  return '';
}

export function parseWelcomeVideo(rawUrl = '') {
  const clean = sanitizeExternalUrl(rawUrl);
  if (!clean) return null;
  // Direct HTML5 video file
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(clean)) {
    return { type: 'video', src: clean };
  }
  // YouTube watch / share / shorts / embed URLs (privacy-enhanced embed)
  const ytMatch = clean.match(
    /(?:(?:youtube|youtube-nocookie)\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i
  );
  if (ytMatch) {
    return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?rel=0` };
  }
  // Vimeo URLs
  const vimeoMatch = clean.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeoMatch) {
    return { type: 'iframe', src: `https://player.vimeo.com/video/${vimeoMatch[1]}` };
  }
  return { type: 'iframe', src: clean };
}

export function normalizeWhat3Words(raw = '') {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?what3words\.com\//i, '')
    .replace(/^\/+/, '')
    .replace(/\s+/g, '');
  if (!cleaned) return '';
  return cleaned;
}

export function getWhat3WordsUrl(w3w = '') {
  const clean = normalizeWhat3Words(w3w);
  return clean ? `https://what3words.com/${encodeURIComponent(clean)}` : '';
}

export function parseEventExtras(rawDescription = '') {
  const desc = String(rawDescription || '');
  const extract = (label) => {
    const m = desc.match(new RegExp(`\\[${label}:\\s*([^\\]]+)\\]`, 'i'));
    return m ? m[1].trim() : '';
  };

  return {
    w3w: normalizeWhat3Words(extract('W3W')),
    parking: extract('Parking'),
    backupVenue: extract('BackupVenue'),
    leadOnDuty: extract('LeadOnDuty'),
    venueAlert: extract('VenueAlert'),
    venueAlertAt: extract('VenueAlertAt'),
  };
}

export function stripEventExtrasTags(rawDescription = '') {
  return String(rawDescription || '')
    .replace(/\s*\[W3W:\s*[^\]]+\]/gi, '')
    .replace(/\s*\[Parking:\s*[^\]]+\]/gi, '')
    .replace(/\s*\[BackupVenue:\s*[^\]]+\]/gi, '')
    .replace(/\s*\[LeadOnDuty:\s*[^\]]+\]/gi, '')
    .replace(/\s*\[VenueAlert:\s*[^\]]+\]/gi, '')
    .replace(/\s*\[VenueAlertAt:\s*[^\]]+\]/gi, '')
    .trim();
}

export function applyEventExtrasTags(baseDescription = '', extras = {}) {
  let out = stripEventExtrasTags(baseDescription);
  const appendTag = (label, value) => {
    const clean = String(value || '').replace(/[[\]\r\n]+/g, ' ').trim();
    if (!clean) return;
    out = out ? `${out}\n[${label}: ${clean}]` : `[${label}: ${clean}]`;
  };
  appendTag('W3W', normalizeWhat3Words(extras.w3w));
  appendTag('Parking', extras.parking);
  appendTag('BackupVenue', extras.backupVenue);
  appendTag('LeadOnDuty', extras.leadOnDuty);
  appendTag('VenueAlert', extras.venueAlert);
  appendTag('VenueAlertAt', extras.venueAlertAt);
  return out;
}

export function getUserWaiverSignature(community, userId) {
  if (!community || !userId) return null;
  const map = community.waiver_signatures || {};
  return map[userId] || null;
}

export function getUserWaiverStatus(community, userId) {
  const sig = getUserWaiverSignature(community, userId);
  const currentVersion = computeWaiverVersion(getEffectiveWaiverText(community));
  if (!sig || !sig.signed_at) {
    return {
      signed: false,
      current: false,
      expired: false,
      versionMismatch: false,
      needsResign: false,
      photoOptOut: false,
      signature: null,
      currentVersion,
    };
  }
  const signedMs = new Date(sig.signed_at).getTime();
  const ageDays = Number.isFinite(signedMs) ? (Date.now() - signedMs) / (1000 * 60 * 60 * 24) : 0;
  const expired = ageDays > WAIVER_VALIDITY_DAYS;
  const versionMismatch = !sig.waiver_version || sig.waiver_version !== currentVersion;
  const current = !expired && !versionMismatch;
  return {
    signed: true,
    current,
    expired,
    versionMismatch,
    needsResign: !current,
    photoOptOut: Boolean(sig.photo_opt_out),
    typedName: sig.typed_name || sig.name || '',
    signedAt: sig.signed_at,
    signature: sig,
    currentVersion,
  };
}

export function hasUserSignedClubWaiver(community, userId) {
  return getUserWaiverStatus(community, userId).current;
}

// =============================================================================
// VERIFIED ATTENDEE REVIEWS & NEWCOMER VIBE TAGS
// =============================================================================

export const NEWCOMER_REVIEW_TAGS = [
  'Welcoming to solo newcomers',
  'Easy to find',
  'Great post-session coffee',
  'Zero cliques',
  'Beginner friendly',
  'Great host',
];

export function encodeReviewWithTags(text = '', tags = []) {
  const cleanBody = String(text || '').trim();
  const cleanTags = Array.from(
    new Set((Array.isArray(tags) ? tags : []).map((t) => String(t || '').replace(/[[\]|]+/g, '').trim()).filter(Boolean))
  ).slice(0, 6);
  if (cleanTags.length === 0) return cleanBody;
  const tagBlock = `[Vibes: ${cleanTags.join(' | ')}]`;
  return cleanBody ? `${cleanBody}\n${tagBlock}` : tagBlock;
}

export function parseReviewContent(raw = '') {
  const src = String(raw || '').trim();
  if (!src) return { body: '', tags: [] };
  const match = src.match(/\[Vibes:\s*([^\]]+)\]/i);
  if (match) {
    const tags = match[1]
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    const body = src.replace(/\s*\[Vibes:\s*[^\]]+\]/gi, '').trim();
    return { body, tags };
  }
  return { body: src, tags: [] };
}

export function isVerifiedCommunityAttendee(userId, communityId, events = [], eventRsvps = {}) {
  if (!userId || !communityId) return false;
  const nowMs = Date.now();
  return (events || []).some((ev) => {
    if (!ev || (ev.communityId !== communityId && !(ev.collabCommunityIds || []).includes(communityId))) {
      return false;
    }
    const rsvps = eventRsvps?.[ev.id] || [];
    const mine = rsvps.find((r) => (r.userId || r.user_id) === userId && r.status !== 'declined');
    if (!mine) return false;
    if (mine.checkedIn || mine.checked_in || mine.status === 'checked_in') return true;
    const evDate = ev.date ? new Date(ev.date).getTime() : NaN;
    return Number.isFinite(evDate) && evDate <= nowMs;
  });
}

// =============================================================================
// MODULE #7: EVENT CREW, VOLUNTEER SHIFTS & COMMITTEE CHECKLISTS
// =============================================================================

export const CREW_EVENT_PRESETS = [
  {
    id: 'bonfire_parade',
    label: '🔥 Bonfire Society / Parade',
    roles: [
      { id: 'road-marshals', title: 'Road & Junction Marshals', shift: '18:00–21:30', slots: 12, brief: 'Collect radio & hi-vis from HQ at 17:30. Hold closure barriers cleanly.' },
      { id: 'torch-stewards', title: 'Torch & Barrier Stewards', shift: '18:30–21:00', slots: 8, brief: 'Keep procession spacing safe and watch crowd line along main street.' },
      { id: 'bucket-gate', title: 'Bucket Collectors & Gate', shift: '18:00–20:30', slots: 6, brief: 'Official society buckets & contactless tins — hand in to Treasurer at HQ.' },
      { id: 'first-aid', title: 'First Aid & Welfare', shift: '17:30–22:00', slots: 4, brief: 'Stationed at HQ tent & procession rear; keep emergency lane clear.' },
      { id: 'clear-up', title: 'Next-Morning Clear-Up Crew', shift: '08:30–10:30', slots: 10, brief: 'Gloves, sacks & hot bacon rolls provided at the bonfire site.' },
    ],
    tasks: [
      { id: 't-road', text: 'Council road closure permit & diversion signs confirmed', owner: 'Safety Lead', done: false },
      { id: 't-radios', text: 'Radios charged, channel tested & hi-vis vests packed', owner: 'Quartermaster', done: false },
      { id: 't-firstaid', text: 'First Aid team & emergency vehicle access lane briefed', owner: 'Welfare Lead', done: false },
      { id: 't-site', text: 'Bonfire perimeter fencing & fire extinguisher check signed off', owner: 'Site Marshal', done: false },
      { id: 't-sweep', text: 'Next-morning litter sweep & landowner sign-off', owner: 'Clear-Up Crew', done: false },
    ],
  },
  {
    id: 'village_fete',
    label: '🎪 Village Fete / Market',
    roles: [
      { id: 'setup-crew', title: 'Morning Gazebo & Stall Setup', shift: '07:30–10:00', slots: 8, brief: 'Unload tables, pitch gazebos & guide stallholders to pitch numbers.' },
      { id: 'car-park', title: 'Car Park Marshals', shift: '09:30–14:00', slots: 6, brief: 'Hi-vis at field gate; keep disabled bays & emergency lane clear.' },
      { id: 'info-desk', title: 'Info Desk & Lost Children', shift: '10:00–16:00', slots: 3, brief: 'Central gazebo — PA mic, first aid log & lost property.' },
      { id: 'pack-down', title: 'Pack-Down & Litter Sweep', shift: '16:00–18:00', slots: 8, brief: 'Strike gazebos, stack tables & clear bins before gates lock.' },
    ],
    tasks: [
      { id: 't-pitch', text: 'Stallholder pitch map & arrival times emailed out', owner: 'Organiser', done: false },
      { id: 't-pli', text: 'Public Liability & council TEN / permits in event folder', owner: 'Secretary', done: false },
      { id: 't-float', text: 'Gate cash float & card readers charged', owner: 'Treasurer', done: false },
    ],
  },
  {
    id: 'charity_run',
    label: '🏃 Charity Run / Parkrun',
    roles: [
      { id: 'course-marshals', title: 'Course Marshals', shift: '08:15–10:30', slots: 10, brief: 'Point turns, cheer runners & report any incidents by phone/radio.' },
      { id: 'timekeepers', title: 'Start / Finish Timekeepers', shift: '08:30–10:30', slots: 3, brief: 'Briefing at start line 08:30 sharp.' },
      { id: 'water-station', title: 'Water Station & Finish Refreshments', shift: '08:30–10:30', slots: 4, brief: 'Set up cups & clear recycling sacks once tail walker passes.' },
      { id: 'tail-walker', title: 'Tail Walker', shift: '08:50–10:30', slots: 2, brief: 'Walk behind the final participant so nobody ever finishes last alone.' },
    ],
    tasks: [
      { id: 't-course', text: 'Morning course hazard check & directional arrows placed', owner: 'Run Director', done: false },
      { id: 't-defib', text: 'First aid kit & defibrillator checked at start/finish', owner: 'Safety Lead', done: false },
    ],
  },
];

export function getEventCrewPlan(community, eventId) {
  if (!community || !eventId) return { roles: [], tasks: [] };
  const map = community.event_crew_plans || {};
  const plan = map[eventId];
  if (!plan || typeof plan !== 'object') return { roles: [], tasks: [] };
  return {
    roles: Array.isArray(plan.roles) ? plan.roles : [],
    tasks: Array.isArray(plan.tasks) ? plan.tasks : [],
  };
}
