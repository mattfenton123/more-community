import { Resend } from 'resend';
import { getGoogleCalendarUrl } from './calendarInvite';
import { getEventUrl } from './eventLinks';
import { cleanLocationName, formatShareLocation, parseLocationCoords } from './location';
import { buildWeeklyDigestEmailContent } from './weeklyDigestTemplate';
import { buildCommunityRoundupEmailContent } from './communityEmailTemplate';

const resendApiKey = process.env.RESEND_API_KEY;
const resend = resendApiKey ? new Resend(resendApiKey) : null;
const SENDER_EMAIL = process.env.RESEND_FROM_EMAIL || 'More Community <onboarding@resend.dev>';

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendTicketConfirmationEmail({ to, name, event, community, isGuest = false, plusOne = null, customNote = null }) {
  if (!to || !event) {
    return { success: false, error: 'Missing recipient or event' };
  }

  const customNoteBody = typeof customNote?.body === 'string' ? customNote.body.trim() : '';
  const customNoteTitle = typeof customNote?.title === 'string' && customNote.title.trim()
    ? customNote.title.trim()
    : 'A Note From Your Host';

  const googleCalUrl = getGoogleCalendarUrl(event);
  const eventLink = getEventUrl(event);
  const encodedShareText = encodeURIComponent(`I'm going to ${event.title} on ${event.date}! Come along with me: ${eventLink}`);
  const whatsappShareUrl = `https://api.whatsapp.com/send?text=${encodedShareText}`;
  const emailPin = parseLocationCoords(event.location);
  const emailLocText = formatShareLocation(event.location, 'Meeting point to be updated by host');
  const mapsQuery = encodeURIComponent(emailPin ? `${emailPin.lat},${emailPin.lng}` : cleanLocationName(event.location) || '');
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;

  const safeName = escapeHtml(name || 'friend');
  const safeTitle = escapeHtml(event.title || 'Community Event');
  const safeCommunityName = escapeHtml(community?.name || 'More Community');
  const safeDate = escapeHtml(event.date || '');
  const safeTime = escapeHtml(event.time || '');
  const safeLocText = escapeHtml(emailLocText);
  const safePlusOneName = plusOne ? escapeHtml(plusOne.name || 'Friend') : '';
  const safePlusOneEmail = plusOne?.email ? escapeHtml(plusOne.email) : '';

  const subject = `🎟️ Confirmed: Your spot for ${event.title}`;

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #090d16; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f8fafc;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #090d16; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 560px; background: #1B1B1B; border-radius: 20px; overflow: hidden; border: 1px solid rgba(255,255,255,0.08); box-shadow: 0 20px 40px rgba(0,0,0,0.5);" cellspacing="0" cellpadding="0">
          
          <!-- Header Bar -->
          <tr>
            <td style="padding: 24px 28px; background: linear-gradient(135deg, #134e4a 0%, #042f2e 100%); border-bottom: 1px solid rgba(255,255,255,0.1);">
              <div style="font-size: 1.4rem; font-weight: 800; color: #ffffff; letter-spacing: -0.5px;">More Community</div>
              <div style="font-size: 0.8rem; color: #F79984; margin-top: 4px; font-weight: 600;">COMMUNITY TICKET CONFIRMATION</div>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding: 32px 28px;">
              <h1 style="margin: 0 0 12px 0; font-size: 1.4rem; line-height: 1.3; color: #ffffff; font-weight: 800;">
                You're in, ${safeName}!
              </h1>
              <p style="margin: 0 0 24px 0; color: #94a3b8; font-size: 0.95rem; line-height: 1.5;">
                Your spot is confirmed for <strong>${safeTitle}</strong> hosted by <strong>${safeCommunityName}</strong>.
              </p>

              <!-- Event Details Box -->
              <table role="presentation" width="100%" style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; margin-bottom: 24px;" cellspacing="0" cellpadding="16">
                <tr>
                  <td>
                    <div style="margin-bottom: 14px;">
                      <div style="font-size: 0.72rem; color: #EB5738; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">📅 Date &amp; Time</div>
                      <div style="font-size: 1rem; color: #ffffff; font-weight: 700; margin-top: 2px;">
                        ${safeDate} at ${safeTime}
                      </div>
                    </div>

                    <div style="margin-bottom: 14px;">
                      <div style="font-size: 0.72rem; color: #EB5738; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">📍 Meeting Point</div>
                      <div style="font-size: 0.95rem; color: #ffffff; font-weight: 600; margin-top: 2px;">
                        ${safeLocText}
                      </div>
                      <div style="margin-top: 6px;">
                        <a href="${escapeHtml(googleMapsUrl)}" target="_blank" style="color: #38bdf8; font-size: 0.8rem; text-decoration: underline; font-weight: 600;">
                          Open Meeting Point in Google Maps →
                        </a>
                      </div>
                    </div>

                    ${plusOne ? `
                    <div style="border-top: 1px solid rgba(255,255,255,0.08); padding-top: 12px; margin-top: 12px;">
                      <div style="font-size: 0.72rem; color: #a78bfa; font-weight: 700; text-transform: uppercase;">👥 +1 Guest Pass Included</div>
                      <div style="font-size: 0.88rem; color: #e2e8f0; margin-top: 2px;">
                        ${safePlusOneName} ${safePlusOneEmail ? `(${safePlusOneEmail})` : ''}
                      </div>
                    </div>
                    ` : ''}
                  </td>
                </tr>
              </table>

              ${customNoteBody ? `
              <!-- Leader Custom Host Note -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 24px;">
                <tr>
                  <td style="padding: 14px 16px; background: rgba(235, 87, 56, 0.12); border: 1px solid rgba(235, 87, 56, 0.35); border-radius: 14px;">
                    <div style="font-size: 0.74rem; font-weight: 800; color: #F79984; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 5px;">
                      ${escapeHtml(customNoteTitle)}
                    </div>
                    <div style="font-size: 0.88rem; color: #f4f1ea; line-height: 1.55; white-space: pre-line;">
                      ${escapeHtml(customNoteBody)}
                    </div>
                  </td>
                </tr>
              </table>
              ` : ''}

              <!-- 1-Tap Calendar CTA -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 24px;">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(googleCalUrl)}" target="_blank" style="display: block; background: #D94628; color: #ffffff; font-weight: 700; font-size: 0.95rem; text-decoration: none; padding: 14px 24px; border-radius: 12px; text-align: center; box-shadow: 0 4px 14px rgba(217, 70, 40,0.4);">
                      🗓️ Add to Google Calendar
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Viral WhatsApp Share Box -->
              <div style="background: rgba(34, 197, 94, 0.08); border: 1px solid rgba(34, 197, 94, 0.25); border-radius: 14px; padding: 18px; text-align: center; margin-bottom: 24px;">
                <div style="font-size: 0.95rem; font-weight: 700; color: #4ade80; margin-bottom: 6px;">
                  🤝 Events are better together!
                </div>
                <p style="margin: 0 0 14px 0; color: #94a3b8; font-size: 0.85rem; line-height: 1.4;">
                  Invite a friend or share with your family so they can join you.
                </p>
                <a href="${escapeHtml(whatsappShareUrl)}" target="_blank" style="display: inline-block; background: #22c55e; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 0.85rem; padding: 10px 20px; border-radius: 999px;">
                  Share on WhatsApp ↗
                </a>
              </div>

              <div style="border-top: 1px solid rgba(255,255,255,0.06); padding-top: 20px; text-align: center;">
                <a href="${escapeHtml(eventLink)}" target="_blank" style="color: #94a3b8; font-size: 0.8rem; text-decoration: underline;">
                  View Event Page on More Community
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 28px; background: rgba(0,0,0,0.2); border-top: 1px solid rgba(255,255,255,0.04); text-align: center;">
              <p style="margin: 0; color: #64748b; font-size: 0.75rem; line-height: 1.4;">
                You received this ticket because an RSVP was submitted on morecommunity.app.<br>
                More Community - Connecting people in real life.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  if (resend) {
    try {
      const data = await resend.emails.send({
        from: SENDER_EMAIL,
        to,
        subject,
        html
      });
      console.log(`[EmailService: Sent] Ticket email sent to ${to}`, data);
      return { success: true, data };
    } catch (err) {
      console.error('[EmailService: Error]', err);
      return { success: false, error: err.message };
    }
  } else {
    console.log(`[EmailService: Simulated Mode] To: ${to} | Subject: "${subject}" (RESEND_API_KEY not configured)`);
    return { success: true, simulated: true };
  }
}

export async function sendTownAlertConfirmationEmail({ to, name, town }) {
  if (!to || !town) return { success: false, error: 'Missing email or town' };

  const safeName = escapeHtml(name || 'there');
  const safeTown = escapeHtml(String(town).slice(0, 80));
  const subject = `📍 You're on the list for ${String(town).slice(0, 80)}!`;
  const html = `
    <div style="font-family: sans-serif; background: #1B1B1B; color: #ffffff; padding: 32px; border-radius: 12px; max-width: 500px; margin: 0 auto;">
      <h2 style="color: #EB5738;">More Community</h2>
      <h3>You're on the list, ${safeName}!</h3>
      <p style="color: #94a3b8; line-height: 1.5;">
        We have added you to our notification alert for <strong>${safeTown}</strong>.
        The moment a leader or community schedules an event near ${safeTown}, you'll receive the first invitation.
      </p>
      <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid rgba(255,255,255,0.1); font-size: 0.8rem; color: #64748b;">
        More Community - https://morecommunity.app
      </div>
    </div>
  `;

  if (resend) {
    try {
      const data = await resend.emails.send({
        from: SENDER_EMAIL,
        to,
        subject,
        html
      });
      return { success: true, data };
    } catch (err) {
      return { success: false, error: err.message };
    }
  } else {
    console.log(`[EmailService: Simulated Mode] Town alert email to ${to} for ${safeTown}`);
    return { success: true, simulated: true };
  }
}

export async function sendWalkInFollowUpEmail({
  to,
  name,
  event,
  community,
  paymentSummary = 'Free',
  waiverAcceptedAt = null,
  isAfterglow = false,
}) {
  if (!to || !event) return { success: false, error: 'Missing recipient or event' };

  const baseOrigin = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app';
  const eventLink = getEventUrl(event, { origin: baseOrigin });
  const communityName = community?.name || 'More Community';
  const joinParams = new URLSearchParams({
    signup: '1',
    email: to,
    name: name || '',
    redirect: `/events/${event.id}#afterglow`,
  });
  if (event.community_id || event.communityId || community?.id) {
    joinParams.set('joinCommunity', event.community_id || event.communityId || community?.id);
  }
  const claimUrl = `${baseOrigin}/login?${joinParams.toString()}`;

  const safeName = escapeHtml(name || 'friend');
  const safeTitle = escapeHtml(event.title || 'Community Event');
  const safeCommunityName = escapeHtml(communityName);
  const safeDate = escapeHtml(event.date || '');
  const safeTime = escapeHtml(event.time || '');
  const safePayment = escapeHtml(paymentSummary);
  const safeWaiverTime = waiverAcceptedAt ? escapeHtml(new Date(waiverAcceptedAt).toLocaleString('en-GB')) : '';

  const subject = isAfterglow
    ? `✨ Great meeting you at ${event.title}! See photos & join ${communityName}`
    : `✓ Checked In: ${event.title} with ${communityName}`;

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#090d16;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f8fafc;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#090d16;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:560px;background:#1B1B1B;border-radius:20px;overflow:hidden;border:1px solid rgba(255,255,255,0.08);" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding:24px 28px;background:linear-gradient(135deg,#C85A32 0%,#8F3414 100%);">
              <div style="font-size:1.35rem;font-weight:800;color:#ffffff;">More Community</div>
              <div style="font-size:0.78rem;color:#F7F3EC;margin-top:4px;font-weight:700;letter-spacing:0.05em;">
                ${isAfterglow ? 'POST-MEETUP RECAP &amp; INVITE' : 'WALK-IN CHECK-IN &amp; RECEIPT'}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 10px;font-size:1.35rem;color:#ffffff;font-weight:800;">
                ${isAfterglow ? `Loved having you there, ${safeName}!` : `Welcome to ${safeTitle}, ${safeName}!`}
              </h1>
              <p style="margin:0 0 20px;color:#cbd5e1;font-size:0.94rem;line-height:1.55;">
                ${
                  isAfterglow
                    ? `Thanks for coming along to <strong>${safeTitle}</strong> with <strong>${safeCommunityName}</strong>. Claim your free More profile to see photos from today, connect with people you met, and get invited to the next meetup.`
                    : `You're officially checked in to <strong>${safeTitle}</strong> hosted by <strong>${safeCommunityName}</strong>.`
                }
              </p>

              <table role="presentation" width="100%" style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:14px;margin-bottom:22px;" cellspacing="0" cellpadding="14">
                <tr>
                  <td style="font-size:0.86rem;color:#e2e8f0;line-height:1.6;">
                    <div><strong>📅 Event:</strong> ${safeTitle} (${safeDate}${safeTime ? ` · ${safeTime}` : ''})</div>
                    <div><strong>💷 Payment:</strong> ${safePayment}</div>
                    ${safeWaiverTime ? `<div><strong>🛡️ Safety Waiver:</strong> Confirmed (${safeWaiverTime})</div>` : ''}
                  </td>
                </tr>
              </table>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:16px;">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(claimUrl)}" target="_blank" style="display:block;background:#EB5738;color:#ffffff;font-weight:800;font-size:0.95rem;text-decoration:none;padding:14px 24px;border-radius:12px;text-align:center;">
                      Claim Your Profile &amp; Join ${safeCommunityName} →
                    </a>
                  </td>
                </tr>
              </table>

              <div style="text-align:center;">
                <a href="${escapeHtml(eventLink)}" target="_blank" style="color:#94a3b8;font-size:0.8rem;text-decoration:underline;">
                  View event page &amp; meetup photos
                </a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  if (resend) {
    try {
      const data = await resend.emails.send({
        from: SENDER_EMAIL,
        to,
        subject,
        html,
      });
      return { success: true, data };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
  console.log(`[EmailService: Simulated Mode] Walk-in follow-up email to ${to} for ${event.title}`);
  return { success: true, simulated: true };
}

export async function sendWeeklyDigestEmail({
  to,
  name,
  joinedEvents = [],
  localPicks = [],
  unsubscribeUrl = '',
  config = undefined,
}) {
  if (!to || (joinedEvents.length === 0 && localPicks.length === 0)) {
    return { success: false, error: 'Missing recipient or events' };
  }

  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
  const totalCount = joinedEvents.length + localPicks.length;
  const { subject, html } = buildWeeklyDigestEmailContent({
    name,
    joinedEvents,
    localPicks,
    unsubscribeUrl,
    config,
    baseUrl,
  });

  if (resend) {
    try {
      const headers = unsubscribeUrl
        ? {
            'List-Unsubscribe': `<${unsubscribeUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          }
        : undefined;
      const data = await resend.emails.send({
        from: SENDER_EMAIL,
        to,
        subject,
        html,
        ...(headers ? { headers } : {}),
      });
      return { success: true, data };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
  console.log(`[EmailService: Simulated Mode] Weekly digest to ${to} (${totalCount} events)`);
  return { success: true, simulated: true };
}

export async function sendCommunityRoundupEmail({
  to,
  name,
  community,
  events = [],
  unsubscribeUrl = '',
  config = undefined,
}) {
  if (!to || !community) {
    return { success: false, error: 'Missing recipient or community' };
  }

  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
  const { subject, html } = buildCommunityRoundupEmailContent({
    name,
    community,
    events,
    unsubscribeUrl,
    config,
    baseUrl,
  });

  if (resend) {
    try {
      const headers = unsubscribeUrl
        ? {
            'List-Unsubscribe': `<${unsubscribeUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          }
        : undefined;
      const data = await resend.emails.send({
        from: SENDER_EMAIL,
        to,
        subject,
        html,
        ...(headers ? { headers } : {}),
      });
      return { success: true, data };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
  console.log(`[EmailService: Simulated Mode] Community roundup (${community.name}) to ${to} (${events.length} events)`);
  return { success: true, simulated: true };
}

export async function sendLeaderWeeklyPulseEmail({
  to,
  leaderName,
  communitiesSummary = [],
  unsubscribeUrl = '',
}) {
  if (!to || !Array.isArray(communitiesSummary) || communitiesSummary.length === 0) {
    return { success: false, error: 'Missing recipient or community summary' };
  }

  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
  const safeName = escapeHtml((leaderName || 'Leader').split(' ')[0]);
  const primary = communitiesSummary[0];
  const needsNextEvent = communitiesSummary.some((c) => c.upcoming14dCount === 0);
  const subject = needsNextEvent
    ? `📈 Leader Pulse: Ready to schedule your next ${primary.name} meetup?`
    : `📈 Leader Pulse: ${primary.name} week ahead (${primary.upcomingRsvpsCount} RSVPs)`;

  const cardsHtml = communitiesSummary
    .slice(0, 5)
    .map((c) => {
      const dashUrl = `${baseUrl}/dashboard?community=${encodeURIComponent(c.slug || c.id)}`;
      const createUrl = `${dashUrl}&create_event=true`;
      const emptySchedule = c.upcoming14dCount === 0;
      const ctaUrl = emptySchedule ? createUrl : dashUrl;
      const ctaLabel = emptySchedule ? '✨ Draft Next Meetup (30 sec)' : 'Open Leader Workspace →';
      const statusNote = emptySchedule
        ? 'No meetup scheduled in the next 14 days — groups stay warmest with a date on the calendar.'
        : c.nextEventTitle
          ? `Next up: <strong>${escapeHtml(c.nextEventTitle)}</strong> (${escapeHtml(c.nextEventDate || '')}) · ${c.upcomingRsvpsCount} confirmed ${c.upcomingRsvpsCount === 1 ? 'RSVP' : 'RSVPs'}.`
          : `${c.upcoming14dCount} upcoming ${c.upcoming14dCount === 1 ? 'meetup' : 'meetups'} · ${c.upcomingRsvpsCount} confirmed RSVPs.`;

      return `
        <tr>
          <td style="padding:16px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:14px;">
            <div style="font-size:1rem;font-weight:800;color:#ffffff;margin-bottom:8px;">
              ${escapeHtml(c.name)}
            </div>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:10px;">
              <tr>
                <td style="padding:8px 10px;background:rgba(255,255,255,0.03);border-radius:10px;text-align:center;width:33%;">
                  <div style="font-size:1.15rem;font-weight:800;color:#ffffff;">${c.totalMembers}</div>
                  <div style="font-size:0.68rem;color:#a8a29e;text-transform:uppercase;">Members</div>
                </td>
                <td style="width:6px;"></td>
                <td style="padding:8px 10px;background:rgba(255,255,255,0.03);border-radius:10px;text-align:center;width:33%;">
                  <div style="font-size:1.15rem;font-weight:800;color:#10b981;">+${c.newMembers7d}</div>
                  <div style="font-size:0.68rem;color:#a8a29e;text-transform:uppercase;">New (7d)</div>
                </td>
                <td style="width:6px;"></td>
                <td style="padding:8px 10px;background:rgba(255,255,255,0.03);border-radius:10px;text-align:center;width:33%;">
                  <div style="font-size:1.15rem;font-weight:800;color:#F79984;">${c.upcomingRsvpsCount}</div>
                  <div style="font-size:0.68rem;color:#a8a29e;text-transform:uppercase;">RSVPs (14d)</div>
                </td>
              </tr>
            </table>
            <div style="font-size:0.82rem;color:#cbd5e1;line-height:1.45;margin-bottom:12px;">
              ${statusNote}
            </div>
            <a href="${escapeHtml(ctaUrl)}" target="_blank" style="display:inline-block;background:${emptySchedule ? '#EB5738' : 'rgba(255,255,255,0.08)'};color:#ffffff;font-size:0.8rem;font-weight:700;text-decoration:none;padding:8px 14px;border-radius:999px;">
              ${ctaLabel}
            </a>
          </td>
        </tr>
        <tr><td style="height:12px;"></td></tr>`;
    })
    .join('');

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#0e0e0e;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f1ea;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0e0e0e;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:560px;background:#1B1B1B;border-radius:20px;overflow:hidden;border:1px solid rgba(255,255,255,0.08);" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding:22px 26px;background:linear-gradient(135deg,#1f2937 0%,#1B1B1B 100%);border-bottom:1px solid rgba(255,255,255,0.08);">
              <div style="font-size:1.25rem;font-weight:800;color:#ffffff;letter-spacing:-0.4px;">More Community</div>
              <div style="font-size:0.74rem;color:#F79984;margin-top:3px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">MONDAY LEADER PULSE</div>
            </td>
          </tr>
          <tr>
            <td style="padding:26px;">
              <h1 style="margin:0 0 8px;font-size:1.3rem;line-height:1.3;color:#ffffff;font-weight:800;">
                Good morning ${safeName}, here's your weekly group pulse
              </h1>
              <p style="margin:0 0 20px;color:#a8a29e;font-size:0.88rem;line-height:1.5;">
                A quick Monday snapshot of how your community is growing and what's coming up next.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                ${cardsHtml}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 26px;background:rgba(0,0,0,0.22);border-top:1px solid rgba(255,255,255,0.06);text-align:center;font-size:0.74rem;color:#78716c;line-height:1.5;">
              Sent to community leaders on More Community.<br/>
              <a href="${escapeHtml(`${baseUrl}/settings`)}" style="color:#a8a29e;text-decoration:underline;">Manage preferences</a>
              ${unsubscribeUrl ? ` · <a href="${escapeHtml(unsubscribeUrl)}" style="color:#a8a29e;text-decoration:underline;">Unsubscribe in 1 click</a>` : ''}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  if (resend) {
    try {
      const headers = unsubscribeUrl
        ? {
            'List-Unsubscribe': `<${unsubscribeUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          }
        : undefined;
      const data = await resend.emails.send({
        from: SENDER_EMAIL,
        to,
        subject,
        html,
        ...(headers ? { headers } : {}),
      });
      return { success: true, data };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
  console.log(`[EmailService: Simulated Mode] Leader pulse to ${to} (${communitiesSummary.length} communities)`);
  return { success: true, simulated: true };
}

export async function sendEventAfterglowEmail({
  to,
  name,
  event,
  community = null,
  nextEvent = null,
  alreadyReviewed = false,
  unsubscribeUrl = '',
}) {
  if (!to || !event) return { success: false, error: 'Missing recipient or event' };

  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
  const safeName = escapeHtml(String(name || 'friend').trim().split(/\s+/)[0] || 'friend');
  const safeTitle = escapeHtml(event.title || 'your meetup');
  const safeComm = escapeHtml(community?.name || 'More Community');
  const eventLink = `${baseUrl}/events/${encodeURIComponent(event.id)}?prompt=${alreadyReviewed ? 'photos' : 'review'}`;
  const nextEventLink = nextEvent?.id ? getEventUrl(nextEvent, { origin: baseUrl }) : '';

  const subject = alreadyReviewed
    ? `✨ Great seeing you at ${event.title}! Drop your photos`
    : `✨ How was ${event.title}? Share photos & see what's next`;

  const nextUpHtml = nextEvent?.id
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:20px;margin-bottom:20px;">
        <tr>
          <td style="padding:16px 18px;background:rgba(20,184,166,0.1);border:1px solid rgba(20,184,166,0.3);border-radius:14px;">
            <div style="font-size:0.72rem;color:#5eead4;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:4px;">
              NEXT UP WITH ${safeComm}
            </div>
            <div style="font-size:1rem;font-weight:800;color:#ffffff;margin-bottom:4px;">
              ${escapeHtml(nextEvent.title || 'Next Community Meetup')}
            </div>
            <div style="font-size:0.84rem;color:#cbd5e1;margin-bottom:12px;">
              📅 ${escapeHtml([nextEvent.date, nextEvent.time].filter(Boolean).join(' · '))}
              ${nextEvent.location ? `<br/>📍 ${escapeHtml(cleanLocationName(nextEvent.location))}` : ''}
            </div>
            <a href="${escapeHtml(nextEventLink)}" target="_blank" style="display:inline-block;background:#14b8a6;color:#042f2e;font-size:0.82rem;font-weight:800;text-decoration:none;padding:9px 16px;border-radius:999px;">
              1-Tap RSVP for Next Meetup →
            </a>
          </td>
        </tr>
      </table>
    `
    : '';

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#0e0e0e;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f1ea;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0e0e0e;padding:24px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:560px;background:#1B1B1B;border-radius:20px;overflow:hidden;border:1px solid rgba(255,255,255,0.08);" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding:22px 26px;background:linear-gradient(135deg,#2a1610 0%,#1B1B1B 100%);border-bottom:1px solid rgba(255,255,255,0.08);">
              <div style="font-size:1.3rem;font-weight:800;color:#ffffff;">More Community</div>
              <div style="font-size:0.74rem;color:#F79984;margin-top:3px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">MEETUP AFTERGLOW · ${safeComm}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:26px;">
              <h1 style="margin:0 0 10px;font-size:1.32rem;line-height:1.3;color:#ffffff;font-weight:800;">
                Great seeing you, ${safeName}! ✨
              </h1>
              <p style="margin:0 0 20px;color:#a8a29e;font-size:0.92rem;line-height:1.55;">
                Thanks for coming along to <strong style="color:#ffffff;">${safeTitle}</strong>. Add any photos to the shared album, connect with people you met${alreadyReviewed ? '' : ', or leave a quick 1-tap rating for the host'}.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(eventLink)}" target="_blank" style="display:block;background:#EB5738;color:#ffffff;font-weight:800;font-size:0.94rem;text-decoration:none;padding:13px 20px;border-radius:12px;text-align:center;">
                      ${alreadyReviewed ? '📸 Drop Your Photos in the Album →' : '⭐ Rate Meetup & Share Photos →'}
                    </a>
                  </td>
                </tr>
              </table>

              ${nextUpHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 26px;background:rgba(0,0,0,0.22);border-top:1px solid rgba(255,255,255,0.06);text-align:center;font-size:0.74rem;color:#78716c;line-height:1.5;">
              You received this follow-up because you attended an event on More Community.<br/>
              <a href="${escapeHtml(`${baseUrl}/settings`)}" style="color:#a8a29e;text-decoration:underline;">Manage preferences</a>
              ${unsubscribeUrl ? ` · <a href="${escapeHtml(unsubscribeUrl)}" style="color:#a8a29e;text-decoration:underline;">Unsubscribe in 1 click</a>` : ''}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  if (resend) {
    try {
      const headers = unsubscribeUrl
        ? {
            'List-Unsubscribe': `<${unsubscribeUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          }
        : undefined;
      const data = await resend.emails.send({
        from: SENDER_EMAIL,
        to,
        subject,
        html,
        ...(headers ? { headers } : {}),
      });
      return { success: true, data };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
  console.log(`[EmailService: Simulated Mode] Afterglow email to ${to} for ${event.title}`);
  return { success: true, simulated: true };
}

export async function sendWaitlistSpotEmail({
  to,
  name,
  event,
  community = null,
  autoConfirmed = true,
}) {
  if (!to || !event) return { success: false, error: 'Missing recipient or event' };

  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
  const safeName = escapeHtml(String(name || 'friend').trim().split(/\s+/)[0] || 'friend');
  const safeTitle = escapeHtml(event.title || 'Community Event');
  const safeComm = escapeHtml(community?.name || 'More Community');
  const locText = escapeHtml(formatShareLocation(event.location, 'See event page'));
  const targetUrl = autoConfirmed
    ? `${baseUrl}/events/${encodeURIComponent(event.id)}?prompt=pass`
    : `${baseUrl}/events/${encodeURIComponent(event.id)}`;
  const googleCalUrl = getGoogleCalendarUrl(event);

  const subject = autoConfirmed
    ? `🎉 You're In! Spot Opened for ${event.title}`
    : `⚡ Spot Opened for ${event.title} — Claim Your Ticket`;

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#090d16;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f8fafc;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#090d16;padding:24px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:560px;background:#1B1B1B;border-radius:20px;overflow:hidden;border:1px solid rgba(255,255,255,0.08);" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding:22px 26px;background:linear-gradient(135deg,#134e4a 0%,#042f2e 100%);border-bottom:1px solid rgba(255,255,255,0.1);">
              <div style="font-size:1.3rem;font-weight:800;color:#ffffff;">More Community</div>
              <div style="font-size:0.74rem;color:#5eead4;margin-top:3px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">WAITLIST UPDATE · ${safeComm}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:26px;">
              <h1 style="margin:0 0 10px;font-size:1.35rem;line-height:1.3;color:#ffffff;font-weight:800;">
                ${autoConfirmed ? `You're in, ${safeName}! 🎉` : `A spot just opened, ${safeName}! ⚡`}
              </h1>
              <p style="margin:0 0 20px;color:#94a3b8;font-size:0.92rem;line-height:1.55;">
                ${autoConfirmed
                  ? `A spot opened up for <strong style="color:#ffffff;">${safeTitle}</strong> and you've been automatically moved off the waitlist. Your Event Pass is ready!`
                  : `You're #1 on the waitlist for <strong style="color:#ffffff;">${safeTitle}</strong> and a ticket just opened up. Tap below to grab it before it goes!`}
              </p>

              <table role="presentation" width="100%" style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:14px;margin-bottom:20px;" cellspacing="0" cellpadding="14">
                <tr>
                  <td>
                    <div style="font-size:0.72rem;color:#EB5738;font-weight:700;text-transform:uppercase;">📅 Date &amp; Time</div>
                    <div style="font-size:0.96rem;color:#ffffff;font-weight:700;margin:2px 0 10px;">${escapeHtml([event.date, event.time].filter(Boolean).join(' at '))}</div>
                    <div style="font-size:0.72rem;color:#EB5738;font-weight:700;text-transform:uppercase;">📍 Meeting Point</div>
                    <div style="font-size:0.9rem;color:#ffffff;font-weight:600;margin-top:2px;">${locText}</div>
                  </td>
                </tr>
              </table>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:14px;">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(targetUrl)}" target="_blank" style="display:block;background:#EB5738;color:#ffffff;font-weight:800;font-size:0.94rem;text-decoration:none;padding:13px 20px;border-radius:12px;text-align:center;">
                      ${autoConfirmed ? '🎟️ Open My Event Pass →' : '⚡ Claim Your Spot Now →'}
                    </a>
                  </td>
                </tr>
              </table>

              ${autoConfirmed ? `
              <div style="text-align:center;">
                <a href="${escapeHtml(googleCalUrl)}" target="_blank" style="color:#5eead4;font-size:0.82rem;font-weight:600;text-decoration:underline;">
                  🗓️ Add to Google Calendar
                </a>
              </div>
              ` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 26px;background:rgba(0,0,0,0.22);border-top:1px solid rgba(255,255,255,0.06);text-align:center;font-size:0.74rem;color:#64748b;">
              Sent because you joined the waitlist on morecommunity.app.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  if (resend) {
    try {
      const data = await resend.emails.send({
        from: SENDER_EMAIL,
        to,
        subject,
        html,
      });
      return { success: true, data };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
  console.log(`[EmailService: Simulated Mode] Waitlist email (${autoConfirmed ? 'promoted' : 'spot_open'}) to ${to} for ${event.title}`);
  return { success: true, simulated: true };
}
