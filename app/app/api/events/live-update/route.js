import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { checkRateLimit } from '../../../../src/lib/rateLimit';
import { cleanLocationName } from '../../../../src/lib/location';
import { getEventUrl } from '../../../../src/lib/eventLinks';
import { extractInternalEmail } from '../../../../src/lib/profileSanitize';
import { sendPushNotificationToUser } from '../../../../src/lib/pushServer';
import { isPlatformAdminEmail } from '../../../../src/lib/adminAuth';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';
const supabase = createClient(supabaseUrl, supabaseKey);

const resendApiKey = process.env.RESEND_API_KEY;
const resend = resendApiKey ? new Resend(resendApiKey) : null;
const SENDER_EMAIL = process.env.RESEND_FROM_EMAIL || 'More Community <onboarding@resend.dev>';

const UPDATE_PRESETS = {
  venue_change: { emoji: '📍', label: 'Venue / Room Change' },
  time_shift: { emoji: '⏰', label: 'Time Shift' },
  weather_backup: { emoji: '🌧️', label: 'Weather Backup Plan' },
  meeting_spot: { emoji: '🧭', label: 'Meeting Spot & Access' },
  important_note: { emoji: '⚠️', label: 'Important Host Update' },
};

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function POST(req) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const { data: authData, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !authData?.user) {
      return NextResponse.json({ error: 'Invalid or expired session.' }, { status: 401 });
    }
    const caller = authData.user;

    const body = await req.json().catch(() => ({}));
    const eventId = String(body.eventId || '').trim();
    const updateType = UPDATE_PRESETS[body.updateType] ? body.updateType : 'important_note';
    const message = String(body.message || '').trim().slice(0, 600);
    const newLocation = String(body.newLocation || '').trim().slice(0, 180);
    const newTime = String(body.newTime || '').trim().slice(0, 40);
    const syncEventPage = Boolean(body.syncEventPage);

    if (!eventId) {
      return NextResponse.json({ error: 'Missing eventId.' }, { status: 400 });
    }
    if (!message) {
      return NextResponse.json({ error: 'Please add a short update message for your attendees.' }, { status: 400 });
    }

    // Rate limit: max 3 live updates per event per hour to prevent accidental spam
    const rl = checkRateLimit(`live_update_${eventId}`, 3, 60 * 60 * 1000);
    if (!rl.success) {
      return NextResponse.json(
        { error: 'You have already sent 3 live updates for this event in the last hour. Please wait a bit before sending another.' },
        { status: 429 }
      );
    }

    const { data: event, error: evErr } = await supabase
      .from('events')
      .select('id, title, date, time, location, community_id, cohost_community_ids, status')
      .eq('id', eventId)
      .maybeSingle();

    if (evErr || !event) {
      return NextResponse.json({ error: 'Event not found.' }, { status: 404 });
    }

    // Verify leader / co-leader of primary or co-hosting community, or platform admin
    let authorized = Boolean(isPlatformAdminEmail(caller.email));

    const cohostIds = Array.isArray(event.cohost_community_ids)
      ? event.cohost_community_ids.filter(Boolean)
      : [];
    const hostCommunityIds = Array.from(
      new Set([event.community_id, ...cohostIds].filter(Boolean))
    );

    const { data: hostCommunities } = hostCommunityIds.length > 0
      ? await supabase
          .from('communities')
          .select('id, name, leader_id')
          .in('id', hostCommunityIds)
      : { data: [] };

    const community = (hostCommunities || []).find((c) => c.id === event.community_id) || null;

    if (!authorized && (hostCommunities || []).some((c) => c.leader_id === caller.id)) {
      authorized = true;
    }

    if (!authorized && hostCommunityIds.length > 0) {
      const { data: mems } = await supabase
        .from('community_memberships')
        .select('role')
        .in('community_id', hostCommunityIds)
        .eq('user_id', caller.id);
      if ((mems || []).some((m) => m.role === 'Leader' || m.role === 'Co-Leader')) {
        authorized = true;
      }
    }

    if (!authorized) {
      return NextResponse.json({ error: 'Only community leaders or event hosts can send live plan updates.' }, { status: 403 });
    }

    const preset = UPDATE_PRESETS[updateType];
    let updatedLocation = event.location;
    let updatedTime = event.time;

    // Optionally sync the live event record so latecomers & Personal AI listings stay accurate
    if (syncEventPage && (newLocation || newTime)) {
      const patch = {};
      if (newLocation) {
        patch.location = newLocation;
        updatedLocation = newLocation;
      }
      if (newTime) {
        patch.time = newTime;
        updatedTime = newTime;
      }
      await supabase.from('events').update(patch).eq('id', event.id);
    }

    // Pin a structured live host update comment on the event page
    const detailsBits = [];
    if (newLocation) detailsBits.push(`Location: ${newLocation}`);
    if (newTime) detailsBits.push(`Time: ${newTime}`);
    const commentText = `[LIVE_HOST_UPDATE|${preset.emoji} ${preset.label}] ${message}${
      detailsBits.length > 0 ? ` (${detailsBits.join(' · ')})` : ''
    }`;

    await supabase.from('event_comments').insert({
      id: `cmt_${randomUUID()}`,
      event_id: event.id,
      author_id: caller.id,
      text: commentText,
    });

    // Fetch confirmed attendees only (exclude declined, waitlist, pending_approval, cancelled)
    const { data: rsvps } = await supabase
      .from('event_rsvps')
      .select('user_id, guest_name, status')
      .eq('event_id', event.id);

    const confirmed = (rsvps || []).filter((r) => {
      const st = String(r.status || '').toLowerCase();
      return st === 'going' || st === 'checked_in';
    });

    const attendeeUserIds = Array.from(
      new Set(confirmed.map((r) => r.user_id).filter((uid) => uid && uid !== caller.id))
    );

    const eventUrl = getEventUrl({ ...event, location: updatedLocation, time: updatedTime });
    const notifTitle = `${preset.emoji} ${preset.label}: ${event.title}`;
    const notifBody = `${message}${detailsBits.length > 0 ? ` — ${detailsBits.join(' · ')}` : ''}`;

    // 1. In-app notifications + Web Push for registered attendees
    let notifiedCount = 0;
    if (attendeeUserIds.length > 0) {
      const notifRows = attendeeUserIds.map((uid) => ({
        user_id: uid,
        type: 'event_live_update',
        title: notifTitle,
        message: notifBody,
        link: `/events/${event.id}`,
        is_read: false,
      }));
      const { error: nErr } = await supabase.from('notifications').insert(notifRows);
      if (!nErr) notifiedCount = notifRows.length;

      // Best-effort push notifications
      await Promise.allSettled(
        attendeeUserIds.slice(0, 40).map((uid) =>
          sendPushNotificationToUser(
            uid,
            {
              title: notifTitle,
              body: notifBody,
              url: `/events/${event.id}`,
            },
            'events'
          )
        )
      );
    }

    // 2. Email alerts (registered members + guest RSVPs via secure email RPC / profile metadata)
    const recipientEmails = new Map(); // email -> displayName
    if (attendeeUserIds.length > 0) {
      const { data: userRows } = await supabase
        .from('users')
        .select('id, name, bio, interests')
        .in('id', attendeeUserIds);
      const userById = new Map((userRows || []).map((u) => [u.id, u]));

      await Promise.allSettled(
        attendeeUserIds.slice(0, 60).map(async (uid) => {
          const u = userById.get(uid);
          let resolvedEmail = '';
          try {
            const { data: rpcEmail } = await supabase.rpc('get_user_email_by_id', { p_user_id: uid });
            if (typeof rpcEmail === 'string') resolvedEmail = rpcEmail.trim().toLowerCase();
          } catch {}
          if (!resolvedEmail && u) {
            resolvedEmail = String(extractInternalEmail(u) || '').trim().toLowerCase();
          }
          if (resolvedEmail && resolvedEmail.includes('@') && !resolvedEmail.endsWith('@example.com')) {
            const guestRsvp = confirmed.find((r) => r.user_id === uid);
            recipientEmails.set(resolvedEmail, u?.name || guestRsvp?.guest_name || 'there');
          }
        })
      );
    }

    let emailedCount = 0;
    if (resend && recipientEmails.size > 0) {
      const safeTitle = escapeHtml(event.title);
      const safeClub = escapeHtml(community?.name || 'More Community');
      const safeBadge = escapeHtml(`${preset.emoji} ${preset.label}`);
      const safeMsg = escapeHtml(message).replace(/\n/g, '<br/>');
      const safeLoc = escapeHtml(cleanLocationName(updatedLocation) || 'Check event page');
      const safeTime = escapeHtml(`${event.date || ''} · ${updatedTime || 'TBC'}`);

      const emailTasks = Array.from(recipientEmails.entries()).slice(0, 60).map(async ([email, name]) => {
        const html = `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#090d16;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f8fafc;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 14px;background:#090d16;">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:540px;background:#161922;border-radius:18px;overflow:hidden;border:1px solid rgba(245,158,11,0.35);" cellspacing="0" cellpadding="0">
        <tr>
          <td style="padding:20px 24px;background:linear-gradient(135deg,#92400e 0%,#78350f 100%);">
            <div style="font-size:12px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#fde68a;">${safeBadge}</div>
            <div style="font-size:20px;font-weight:800;color:#ffffff;margin-top:4px;">${safeTitle}</div>
            <div style="font-size:13px;color:#fef3c7;margin-top:2px;">${safeClub}</div>
          </td>
        </tr>
        <tr>
          <td style="padding:24px;">
            <p style="margin:0 0 12px;font-size:15px;color:#e2e8f0;">Hi ${escapeHtml(String(name).split(' ')[0])},</p>
            <div style="background:rgba(245,158,11,0.12);border-left:4px solid #f59e0b;border-radius:10px;padding:14px 16px;font-size:15px;line-height:1.55;color:#ffffff;margin-bottom:18px;">
              ${safeMsg}
            </div>
            <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:12px 16px;font-size:13px;color:#cbd5e1;line-height:1.6;margin-bottom:20px;">
              <div><strong>When:</strong> ${safeTime}</div>
              <div><strong>Where:</strong> ${safeLoc}</div>
            </div>
            <a href="${escapeHtml(eventUrl)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#EB5738;color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;">
              View Live Event Details →
            </a>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
        const { error: sendErr } = await resend.emails.send({
          from: SENDER_EMAIL,
          to: [email],
          subject: `${preset.emoji} Quick update for ${event.title}`,
          html,
        });
        if (!sendErr) emailedCount += 1;
      });

      await Promise.allSettled(emailTasks);
    }

    // 3. Build ready-to-paste WhatsApp update card
    const cleanLoc = cleanLocationName(updatedLocation);
    const whatsappLines = [
      `${preset.emoji} *Quick update for ${event.title}*`,
      '',
      message,
      '',
      `📅 ${event.date || ''}${updatedTime ? ` at ${updatedTime}` : ''}`,
      cleanLoc ? `📍 ${cleanLoc}` : null,
      '',
      `Live details: ${eventUrl}`,
    ].filter((line) => line !== null);

    return NextResponse.json({
      ok: true,
      notifiedCount,
      emailedCount,
      totalAttendees: confirmed.length,
      updatedLocation,
      updatedTime,
      whatsappText: whatsappLines.join('\n'),
    });
  } catch (err) {
    console.error('live-update route error:', err);
    return NextResponse.json({ error: 'Could not send live update. Please try again.' }, { status: 500 });
  }
}
