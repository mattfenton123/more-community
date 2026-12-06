import { getEventUrl, SITE_ORIGIN } from './eventLinks';
import { cleanLocationName } from './location';

export const WEEKLY_DIGEST_STORE_KEY = 'weekly_digest_config';

export const DEFAULT_WEEKLY_DIGEST_CONFIG = {
  enabled: true,
  subjectTemplate: "🗓️ What's On This Week: {count} local {meetup_word} coming up",
  headerEyebrow: "WHAT'S ON THIS WEEK",
  greetingTemplate: "Hi {name}, here's what's happening this week",
  introText: 'Real-life meetups, walks, coffee socials, and group sessions coming up over the next 7 days.',
  editorsNoteTitle: '',
  editorsNoteBody: '',
  joinedSectionTitle: 'From Your Communities',
  localPicksSectionTitle: 'Also Happening Nearby',
  ctaButtonText: 'Browse All Upcoming Events →',
  footerNote: "You're receiving this weekly roundup as a More Community member.",
};

export const SAMPLE_WEEKLY_DIGEST_JOINED = [
  {
    id: 'sample-joined-1',
    title: 'Saturday Morning Coffee Walk',
    communityName: 'Tunbridge Wells Ramblers',
    date: '2026-12-12',
    time: '10:00',
    location: 'Dunorlan Park Main Gate, Tunbridge Wells',
    ticket_price: 0,
    description: 'Relaxed 5k morning park loop followed by coffee at the boathouse.',
  },
  {
    id: 'sample-joined-2',
    title: 'Breathe into Christmas',
    communityName: 'More Performance Breathing',
    date: '2026-12-13',
    time: '11:00',
    location: 'The Pantiles Studio, Tunbridge Wells',
    ticket_price: 30,
    description: 'Guided winter breathwork session to unwind and reset.',
  },
];

export const SAMPLE_WEEKLY_DIGEST_LOCAL = [
  {
    id: 'sample-local-1',
    title: 'Tuesday Evening Acoustic Jam & Social',
    communityName: 'TW Creative Collective',
    date: '2026-12-15',
    time: '19:00',
    location: 'The Forum Courtyard, Tunbridge Wells',
    ticket_price: 0,
    description: 'Bring an instrument or just grab a drink and listen.',
  },
];

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanField(val, fallback, maxLen) {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

export function normalizeWeeklyDigestConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: src.enabled !== false,
    subjectTemplate: cleanField(src.subjectTemplate, DEFAULT_WEEKLY_DIGEST_CONFIG.subjectTemplate, 160) || DEFAULT_WEEKLY_DIGEST_CONFIG.subjectTemplate,
    headerEyebrow: cleanField(src.headerEyebrow, DEFAULT_WEEKLY_DIGEST_CONFIG.headerEyebrow, 60) || DEFAULT_WEEKLY_DIGEST_CONFIG.headerEyebrow,
    greetingTemplate: cleanField(src.greetingTemplate, DEFAULT_WEEKLY_DIGEST_CONFIG.greetingTemplate, 140) || DEFAULT_WEEKLY_DIGEST_CONFIG.greetingTemplate,
    introText: cleanField(src.introText, DEFAULT_WEEKLY_DIGEST_CONFIG.introText, 400) || DEFAULT_WEEKLY_DIGEST_CONFIG.introText,
    editorsNoteTitle: cleanField(src.editorsNoteTitle, '', 100),
    editorsNoteBody: cleanField(src.editorsNoteBody, '', 600),
    joinedSectionTitle: cleanField(src.joinedSectionTitle, DEFAULT_WEEKLY_DIGEST_CONFIG.joinedSectionTitle, 80) || DEFAULT_WEEKLY_DIGEST_CONFIG.joinedSectionTitle,
    localPicksSectionTitle: cleanField(src.localPicksSectionTitle, DEFAULT_WEEKLY_DIGEST_CONFIG.localPicksSectionTitle, 80) || DEFAULT_WEEKLY_DIGEST_CONFIG.localPicksSectionTitle,
    ctaButtonText: cleanField(src.ctaButtonText, DEFAULT_WEEKLY_DIGEST_CONFIG.ctaButtonText, 80) || DEFAULT_WEEKLY_DIGEST_CONFIG.ctaButtonText,
    footerNote: cleanField(src.footerNote, DEFAULT_WEEKLY_DIGEST_CONFIG.footerNote, 240) || DEFAULT_WEEKLY_DIGEST_CONFIG.footerNote,
  };
}

export function buildWeeklyDigestEmailContent({
  name = 'there',
  joinedEvents = [],
  localPicks = [],
  unsubscribeUrl = '',
  config = DEFAULT_WEEKLY_DIGEST_CONFIG,
  baseUrl = SITE_ORIGIN,
} = {}) {
  const cfg = normalizeWeeklyDigestConfig(config);
  const cleanBase = String(baseUrl || SITE_ORIGIN).replace(/\/$/, '');
  const firstName = String(name || 'there').trim().split(/\s+/)[0] || 'there';
  const totalCount = joinedEvents.length + localPicks.length;
  const meetupWord = totalCount === 1 ? 'meetup' : 'meetups';

  const interpolate = (tpl) =>
    String(tpl || '')
      .replace(/\{name\}/gi, firstName)
      .replace(/\{count\}/gi, String(totalCount))
      .replace(/\{meetup_word\}/gi, meetupWord);

  const subject = interpolate(cfg.subjectTemplate);
  const greeting = interpolate(cfg.greetingTemplate);

  const renderEventRow = (ev) => {
    const evLink = getEventUrl(ev, { origin: cleanBase });
    const hasSecretLoc = String(ev.description || '').includes('[Host Approval Required]');
    const locLabel = hasSecretLoc
      ? 'Revealed on RSVP approval'
      : cleanLocationName(ev.location) || 'Tunbridge Wells';
    const priceNum = Number(ev.ticket_price ?? ev.ticketPrice ?? 0);
    const priceLabel = Number.isFinite(priceNum) && priceNum > 0
      ? `£${priceNum.toFixed(priceNum % 1 === 0 ? 0 : 2)}`
      : 'Free';
    const dateLabel = [ev.date, ev.time].filter(Boolean).join(' · ');

    return `
      <tr>
        <td style="padding:14px 16px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.09);border-radius:12px;">
          <div style="font-size:0.72rem;color:#F79984;font-weight:700;text-transform:uppercase;letter-spacing:0.4px;margin-bottom:3px;">
            ${escapeHtml(ev.communityName || 'More Community')} · ${escapeHtml(priceLabel)}
          </div>
          <div style="font-size:0.98rem;font-weight:800;color:#ffffff;margin-bottom:4px;">
            <a href="${escapeHtml(evLink)}" target="_blank" style="color:#ffffff;text-decoration:none;">
              ${escapeHtml(ev.title || 'Community Meetup')}
            </a>
          </div>
          <div style="font-size:0.82rem;color:#cbd5e1;line-height:1.45;">
            📅 ${escapeHtml(dateLabel)}<br/>
            📍 ${escapeHtml(locLabel)}
          </div>
          <div style="margin-top:9px;">
            <a href="${escapeHtml(evLink)}" target="_blank" style="display:inline-block;background:#EB5738;color:#ffffff;font-size:0.78rem;font-weight:700;text-decoration:none;padding:6px 13px;border-radius:999px;">
              View &amp; RSVP →
            </a>
          </div>
        </td>
      </tr>
      <tr><td style="height:10px;"></td></tr>`;
  };

  const editorsNoteHtml = cfg.editorsNoteBody ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:20px;">
      <tr>
        <td style="padding:14px 16px;background:rgba(235,87,56,0.12);border:1px solid rgba(235,87,56,0.35);border-radius:12px;">
          ${cfg.editorsNoteTitle ? `<div style="font-size:0.76rem;font-weight:800;color:#F79984;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">${escapeHtml(cfg.editorsNoteTitle)}</div>` : ''}
          <div style="font-size:0.86rem;color:#f4f1ea;line-height:1.5;white-space:pre-line;">${escapeHtml(cfg.editorsNoteBody)}</div>
        </td>
      </tr>
    </table>
  ` : '';

  const joinedSection = joinedEvents.length > 0 ? `
    <div style="font-size:0.76rem;color:#EB5738;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;margin:0 0 10px;">
      ${escapeHtml(cfg.joinedSectionTitle)}
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:16px;">
      ${joinedEvents.slice(0, 6).map(renderEventRow).join('')}
    </table>
  ` : '';

  const picksSection = localPicks.length > 0 ? `
    <div style="font-size:0.76rem;color:#38bdf8;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;margin:4px 0 10px;">
      ${escapeHtml(cfg.localPicksSectionTitle)}
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:16px;">
      ${localPicks.slice(0, 4).map(renderEventRow).join('')}
    </table>
  ` : '';

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#0e0e0e;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f1ea;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0e0e0e;padding:24px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:560px;background:#1B1B1B;border-radius:20px;overflow:hidden;border:1px solid rgba(255,255,255,0.08);" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding:22px 26px;background:linear-gradient(135deg,#2a1610 0%,#1B1B1B 100%);border-bottom:1px solid rgba(255,255,255,0.08);">
              <div style="font-size:1.3rem;font-weight:800;color:#ffffff;letter-spacing:-0.4px;">More Community</div>
              <div style="font-size:0.76rem;color:#F79984;margin-top:3px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(cfg.headerEyebrow)}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:26px;">
              <h1 style="margin:0 0 8px;font-size:1.3rem;line-height:1.3;color:#ffffff;font-weight:800;">
                ${escapeHtml(greeting)}
              </h1>
              <p style="margin:0 0 20px;color:#a8a29e;font-size:0.9rem;line-height:1.5;">
                ${escapeHtml(cfg.introText)}
              </p>

              ${editorsNoteHtml}
              ${joinedSection}
              ${picksSection}

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:8px;">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(`${cleanBase}/events`)}" target="_blank" style="display:block;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);color:#ffffff;font-weight:700;font-size:0.88rem;text-decoration:none;padding:12px 20px;border-radius:12px;text-align:center;">
                      ${escapeHtml(cfg.ctaButtonText)}
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 26px;background:rgba(0,0,0,0.22);border-top:1px solid rgba(255,255,255,0.06);text-align:center;font-size:0.74rem;color:#78716c;line-height:1.5;">
              ${escapeHtml(cfg.footerNote)}<br/>
              <a href="${escapeHtml(`${cleanBase}/settings`)}" style="color:#a8a29e;text-decoration:underline;">Manage preferences</a>
              ${unsubscribeUrl ? ` · <a href="${escapeHtml(unsubscribeUrl)}" style="color:#a8a29e;text-decoration:underline;">Unsubscribe in 1 click</a>` : ''}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html, config: cfg };
}
