import { getEventUrl, SITE_ORIGIN } from './eventLinks';
import { getCommunityPath } from './communityLinks';
import { cleanLocationName } from './location';

export const DEFAULT_COMMUNITY_EMAIL_CONFIG = {
  weeklyEnabled: false,
  subjectTemplate: "🗓️ What's On This Week with {community}",
  headerEyebrow: 'WEEKLY GROUP UPDATE',
  greetingTemplate: "Hi {name}, here's what's coming up with {community}",
  introText: "Here's our latest group update and upcoming in-person meetups. Tap any event below to grab your spot.",
  leaderNoteTitle: '',
  leaderNoteBody: '',
  eventsSectionTitle: 'Upcoming Meetups',
  ctaButtonText: 'Visit {community} →',
  footerNote: "You're receiving this update as a member of {community} on More Community.",
  rsvpNoteTitle: 'A Note From Your Host',
  rsvpNoteBody: '',
};

export const SAMPLE_COMMUNITY_EVENTS = [
  {
    id: 'sample-group-1',
    title: 'Saturday Morning Community Meetup',
    date: '2026-12-12',
    time: '10:00',
    location: 'Main Entrance, Local Park',
    ticket_price: 0,
    description: 'Friendly in-person gathering — all members welcome.',
  },
  {
    id: 'sample-group-2',
    title: 'Midweek Social & Coffee Catch-Up',
    date: '2026-12-16',
    time: '18:30',
    location: 'The High Street Coffee House',
    ticket_price: 0,
    description: 'Relaxed midweek catch-up with the group.',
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

export function normalizeCommunityEmailConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    weeklyEnabled: Boolean(src.weeklyEnabled),
    subjectTemplate:
      cleanField(src.subjectTemplate, DEFAULT_COMMUNITY_EMAIL_CONFIG.subjectTemplate, 160) ||
      DEFAULT_COMMUNITY_EMAIL_CONFIG.subjectTemplate,
    headerEyebrow:
      cleanField(src.headerEyebrow, DEFAULT_COMMUNITY_EMAIL_CONFIG.headerEyebrow, 60) ||
      DEFAULT_COMMUNITY_EMAIL_CONFIG.headerEyebrow,
    greetingTemplate:
      cleanField(src.greetingTemplate, DEFAULT_COMMUNITY_EMAIL_CONFIG.greetingTemplate, 140) ||
      DEFAULT_COMMUNITY_EMAIL_CONFIG.greetingTemplate,
    introText:
      cleanField(src.introText, DEFAULT_COMMUNITY_EMAIL_CONFIG.introText, 400) ||
      DEFAULT_COMMUNITY_EMAIL_CONFIG.introText,
    leaderNoteTitle: cleanField(src.leaderNoteTitle, '', 100),
    leaderNoteBody: cleanField(src.leaderNoteBody, '', 900),
    eventsSectionTitle:
      cleanField(src.eventsSectionTitle, DEFAULT_COMMUNITY_EMAIL_CONFIG.eventsSectionTitle, 80) ||
      DEFAULT_COMMUNITY_EMAIL_CONFIG.eventsSectionTitle,
    ctaButtonText:
      cleanField(src.ctaButtonText, DEFAULT_COMMUNITY_EMAIL_CONFIG.ctaButtonText, 80) ||
      DEFAULT_COMMUNITY_EMAIL_CONFIG.ctaButtonText,
    footerNote:
      cleanField(src.footerNote, DEFAULT_COMMUNITY_EMAIL_CONFIG.footerNote, 240) ||
      DEFAULT_COMMUNITY_EMAIL_CONFIG.footerNote,
    rsvpNoteTitle: cleanField(src.rsvpNoteTitle, DEFAULT_COMMUNITY_EMAIL_CONFIG.rsvpNoteTitle, 90),
    rsvpNoteBody: cleanField(src.rsvpNoteBody, '', 800),
  };
}

export function buildCommunityRoundupEmailContent({
  name = 'there',
  community = {},
  events = [],
  unsubscribeUrl = '',
  config = DEFAULT_COMMUNITY_EMAIL_CONFIG,
  baseUrl = SITE_ORIGIN,
  sponsor = null,
} = {}) {
  const cfg = normalizeCommunityEmailConfig(config);
  const cleanBase = String(baseUrl || SITE_ORIGIN).replace(/\/$/, '');
  const firstName = String(name || 'there').trim().split(/\s+/)[0] || 'there';
  const communityName = String(community?.name || 'Your Community').trim();
  const communityLink = community?.id
    ? `${cleanBase}${getCommunityPath(community)}`
    : `${cleanBase}/discover`;
  const totalCount = Array.isArray(events) ? events.length : 0;
  const meetupWord = totalCount === 1 ? 'meetup' : 'meetups';

  const interpolate = (tpl) =>
    String(tpl || '')
      .replace(/\{name\}/gi, firstName)
      .replace(/\{community\}/gi, communityName)
      .replace(/\{count\}/gi, String(totalCount))
      .replace(/\{meetup_word\}/gi, meetupWord);

  const subject = interpolate(cfg.subjectTemplate);
  const greeting = interpolate(cfg.greetingTemplate);
  const ctaText = interpolate(cfg.ctaButtonText);
  const footerText = interpolate(cfg.footerNote);

  const renderEventRow = (ev) => {
    const evLink = getEventUrl(ev, { origin: cleanBase });
    const hasSecretLoc = String(ev.description || '').includes('[Host Approval Required]');
    const locLabel = hasSecretLoc
      ? 'Revealed on RSVP approval'
      : cleanLocationName(ev.location) || cleanLocationName(community?.location_name) || 'See event page';
    const priceNum = Number(ev.ticket_price ?? ev.ticketPrice ?? 0);
    const priceLabel =
      Number.isFinite(priceNum) && priceNum > 0
        ? `£${priceNum.toFixed(priceNum % 1 === 0 ? 0 : 2)}`
        : 'Free';
    const dateLabel = [ev.date, ev.time].filter(Boolean).join(' · ');

    return `
      <tr>
        <td style="padding:14px 16px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.09);border-radius:12px;">
          <div style="font-size:0.72rem;color:#F79984;font-weight:700;text-transform:uppercase;letter-spacing:0.4px;margin-bottom:3px;">
            ${escapeHtml(communityName)} · ${escapeHtml(priceLabel)}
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

  const leaderNoteHtml = cfg.leaderNoteBody
    ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:20px;">
      <tr>
        <td style="padding:14px 16px;background:rgba(235,87,56,0.12);border:1px solid rgba(235,87,56,0.35);border-radius:12px;">
          ${cfg.leaderNoteTitle ? `<div style="font-size:0.76rem;font-weight:800;color:#F79984;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">${escapeHtml(cfg.leaderNoteTitle)}</div>` : ''}
          <div style="font-size:0.86rem;color:#f4f1ea;line-height:1.55;white-space:pre-line;">${escapeHtml(cfg.leaderNoteBody)}</div>
        </td>
      </tr>
    </table>
  `
    : '';

  const eventsSection =
    totalCount > 0
      ? `
    <div style="font-size:0.76rem;color:#EB5738;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;margin:0 0 10px;">
      ${escapeHtml(cfg.eventsSectionTitle)}
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:16px;">
      ${events.slice(0, 6).map(renderEventRow).join('')}
    </table>
  `
      : '';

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
              <div style="font-size:1.3rem;font-weight:800;color:#ffffff;letter-spacing:-0.4px;">${escapeHtml(communityName)}</div>
              <div style="font-size:0.74rem;color:#F79984;margin-top:3px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(cfg.headerEyebrow)} · MORE COMMUNITY</div>
            </td>
          </tr>
          <tr>
            <td style="padding:26px;">
              <h1 style="margin:0 0 8px;font-size:1.28rem;line-height:1.3;color:#ffffff;font-weight:800;">
                ${escapeHtml(greeting)}
              </h1>
              <p style="margin:0 0 20px;color:#a8a29e;font-size:0.9rem;line-height:1.5;">
                ${escapeHtml(cfg.introText)}
              </p>

              ${leaderNoteHtml}
              ${eventsSection}

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:8px;">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(communityLink)}" target="_blank" style="display:block;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);color:#ffffff;font-weight:700;font-size:0.88rem;text-decoration:none;padding:12px 20px;border-radius:12px;text-align:center;">
                      ${escapeHtml(ctaText)}
                    </a>
                  </td>
                </tr>
              </table>

              ${sponsor?.name ? `
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:20px;">
                <tr>
                  <td style="padding:12px 14px;background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.22);border-radius:12px;font-size:0.78rem;color:#cbd5e1;line-height:1.45;">
                    <span style="color:#fbbf24;font-weight:800;text-transform:uppercase;font-size:0.68rem;letter-spacing:0.05em;">Supported by</span><br/>
                    <a href="${escapeHtml(sponsor.id ? `${cleanBase}/sponsors/${encodeURIComponent(sponsor.id)}` : (sponsor.cta_url || sponsor.url || `${cleanBase}/partner`))}" target="_blank" style="color:#ffffff;font-weight:800;text-decoration:none;">
                      ${escapeHtml(sponsor.name)} →
                    </a>
                    ${sponsor.perk ? `<div style="color:#d6d3d1;margin-top:2px;">${escapeHtml(sponsor.perk)}</div>` : ''}
                  </td>
                </tr>
              </table>
              ` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 26px;background:rgba(0,0,0,0.22);border-top:1px solid rgba(255,255,255,0.06);text-align:center;font-size:0.74rem;color:#78716c;line-height:1.5;">
              ${escapeHtml(footerText)}<br/>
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

export function buildRsvpConfirmationPreviewHtml({
  name = 'Alex',
  community = {},
  event = SAMPLE_COMMUNITY_EVENTS[0],
  config = DEFAULT_COMMUNITY_EMAIL_CONFIG,
} = {}) {
  const cfg = normalizeCommunityEmailConfig(config);
  const communityName = escapeHtml(community?.name || 'Your Community');
  const title = escapeHtml(event?.title || 'Saturday Morning Meetup');
  const date = escapeHtml(event?.date || '2026-12-12');
  const time = escapeHtml(event?.time || '10:00');
  const loc = escapeHtml(cleanLocationName(event?.location) || cleanLocationName(community?.location_name) || 'Main Entrance');

  const customNoteHtml = cfg.rsvpNoteBody
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:20px;">
        <tr>
          <td style="padding:14px 16px;background:rgba(235,87,56,0.12);border:1px solid rgba(235,87,56,0.35);border-radius:12px;">
            <div style="font-size:0.74rem;font-weight:800;color:#F79984;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">
              ${escapeHtml(cfg.rsvpNoteTitle || 'A Note From Your Host')}
            </div>
            <div style="font-size:0.86rem;color:#f4f1ea;line-height:1.55;white-space:pre-line;">
              ${escapeHtml(cfg.rsvpNoteBody)}
            </div>
          </td>
        </tr>
      </table>
    `
    : `
      <div style="padding:12px 14px;border:1px dashed rgba(255,255,255,0.16);border-radius:12px;margin-bottom:20px;font-size:0.78rem;color:#94a3b8;text-align:center;">
        Your optional host note (parking tips, what to bring, check-in info) will appear right here.
      </div>
    `;

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#0e0e0e;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f1ea;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0e0e0e;padding:22px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:560px;background:#1B1B1B;border-radius:20px;overflow:hidden;border:1px solid rgba(255,255,255,0.08);" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding:20px 24px;background:linear-gradient(135deg,#2a1610 0%,#1B1B1B 100%);border-bottom:1px solid rgba(255,255,255,0.08);">
              <div style="font-size:1.25rem;font-weight:800;color:#ffffff;">More Community</div>
              <div style="font-size:0.74rem;color:#F79984;margin-top:3px;font-weight:700;letter-spacing:0.05em;">COMMUNITY TICKET CONFIRMATION</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <h1 style="margin:0 0 10px;font-size:1.28rem;color:#ffffff;font-weight:800;">You're in, ${escapeHtml(name)}!</h1>
              <p style="margin:0 0 18px;color:#94a3b8;font-size:0.88rem;line-height:1.5;">
                Your spot is confirmed for <strong>${title}</strong> hosted by <strong>${communityName}</strong>.
              </p>
              <table role="presentation" width="100%" style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:14px;margin-bottom:18px;" cellspacing="0" cellpadding="14">
                <tr>
                  <td>
                    <div style="font-size:0.7rem;color:#EB5738;font-weight:700;text-transform:uppercase;">📅 Date &amp; Time</div>
                    <div style="font-size:0.92rem;color:#ffffff;font-weight:700;margin:2px 0 10px;">${date} at ${time}</div>
                    <div style="font-size:0.7rem;color:#EB5738;font-weight:700;text-transform:uppercase;">📍 Meeting Point</div>
                    <div style="font-size:0.88rem;color:#ffffff;font-weight:600;margin-top:2px;">${loc}</div>
                  </td>
                </tr>
              </table>
              ${customNoteHtml}
              <div style="background:#D94628;color:#ffffff;font-weight:700;font-size:0.88rem;padding:12px 20px;border-radius:12px;text-align:center;">
                🗓️ Add to Google Calendar
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
