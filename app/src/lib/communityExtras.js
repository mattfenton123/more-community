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
];

export const VALID_MODULE_IDS = COMMUNITY_MODULES.map((m) => m.id);

export const DEFAULT_CLUB_WAIVER_TEXT =
  'I confirm that I am aged 18+ (or accompanied by a responsible parent/guardian where permitted), my participation is voluntary, and I consider myself in suitable physical health to take part. I will follow safety briefings from the volunteer leads, listen to my own body, bring appropriate clothing/kit, and take responsibility for my own safety and belongings. Nothing in this waiver excludes statutory rights or liability for death or personal injury caused by negligence.';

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

export function hasUserSignedClubWaiver(community, userId) {
  if (!community || !userId) return false;
  const map = community.waiver_signatures || {};
  return Boolean(map[userId]);
}

export function getUserWaiverSignature(community, userId) {
  if (!community || !userId) return null;
  const map = community.waiver_signatures || {};
  return map[userId] || null;
}
