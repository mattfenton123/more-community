import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { parseEventDateTime, parseEventEndDateTime } from '../../../../src/lib/calendar';
import { cleanLocationName } from '../../../../src/lib/location';
import { sendPushNotificationAction } from '../../../../src/lib/actions';
import { sendWalkInFollowUpEmail } from '../../../../src/lib/emailService';
import { extractInternalEmail } from '../../../../src/lib/profileSanitize';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';
const supabase = createClient(supabaseUrl, supabaseKey);

export async function GET(req) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;
    const url = new URL(req.url);
    const keyParam = url.searchParams.get('key');

    // Secure cron: reject if CRON_SECRET is missing or unauthorized
    const isAuthorized = cronSecret && (authHeader === `Bearer ${cronSecret}` || keyParam === cronSecret);

    // Strictly enforce authorization in production or whenever CRON_SECRET is configured
    if (process.env.NODE_ENV === 'production' || cronSecret) {
      if (!isAuthorized) {
        return NextResponse.json({ error: 'Unauthorized: Valid CRON_SECRET required' }, { status: 401 });
      }
    }

    const now = Date.now();
    const ukHour = Number(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/London',
        hour: 'numeric',
        hour12: false,
      }).format(new Date(now))
    );
    const isSociableDaytime = ukHour >= 9 && ukHour < 21; // 09:00–20:59 UK time (never wake anyone up)
    const isStartingSoonWindow = ukHour >= 7 && ukHour < 22;

    // Fetch active upcoming events
    const { data: events, error: eventErr } = await supabase
      .from('events')
      .select('*')
      .neq('status', 'cancelled');

    if (eventErr) throw eventErr;

    let notificationsCreated = 0;
    const eventReports = [];

    for (const event of events || []) {
      if (event.status === 'proposed' || event.status === 'draft') continue;
      const dt = parseEventDateTime(event.date, event.time);
      if (!dt) continue;

      const eventTime = dt.getTime();
      const endDt = parseEventEndDateTime(event.date, event.time, dt);
      const diffHoursToStart = (eventTime - now) / (1000 * 60 * 60);
      const hoursSinceEnd = (now - endDt.getTime()) / (1000 * 60 * 60);
      const cleanLoc = cleanLocationName(event.location);

      // Determine reminder tier during UK sociable hours:
      // - 2h before start (07:00–22:00 UK)
      // - 24h before start (09:00–21:00 UK)
      // - Post-meetup afterglow: 1h–16h after finish time, ONLY during 09:00–21:00 UK
      //   (so evening meetups wait until 09:00 next morning instead of pinging overnight)
      let reminderType = null;
      let reminderTitle = '';
      let reminderMessage = '';
      let targetLink = `/events/${event.id}`;

      if (diffHoursToStart > 0 && diffHoursToStart <= 2.5 && isStartingSoonWindow) {
        reminderType = 'reminder_2h';
        reminderTitle = `⏳ Starting Soon: ${event.title}`;
        reminderMessage = `${event.title} begins in less than 2 hours! Head to ${cleanLoc || 'the meeting point'}. Looking forward to seeing you.`;
      } else if (diffHoursToStart > 2.5 && diffHoursToStart <= 26 && isSociableDaytime) {
        reminderType = 'reminder_24h';
        reminderTitle = `⏰ Tomorrow: ${event.title}`;
        reminderMessage = `Reminder: ${event.title} is taking place tomorrow at ${event.time || '10:00'}${cleanLoc ? ' at ' + cleanLoc : ''}. Check your digital pass in the app!`;
      } else if (hoursSinceEnd >= 1 && hoursSinceEnd <= 16 && isSociableDaytime) {
        reminderType = 'afterglow_3h';
        reminderTitle = `✨ How was ${event.title}?`;
        reminderMessage = `See who you met at ${event.title}, drop your photos into the shared album, and grab your spot for the next meetup!`;
        targetLink = `/events/${event.id}#afterglow`;
      }

      if (!reminderType) continue;

      // Find attendees with confirmed RSVPs
      const { data: rsvps } = await supabase
        .from('event_rsvps')
        .select('user_id, status')
        .eq('event_id', event.id);

      const attendees = (rsvps || []).filter(r => r.status === 'going' || r.status === 'checked_in' || !r.status);
      if (attendees.length === 0) continue;

      const dedupePattern =
        reminderType === 'reminder_2h'
          ? '%Starting Soon%'
          : reminderType === 'afterglow_3h'
            ? '%How was%'
            : '%Tomorrow%';

      for (const attendee of attendees) {
        // Prevent duplicate reminders for the same tier
        const { data: existing } = await supabase
          .from('notifications')
          .select('id')
          .eq('user_id', attendee.user_id)
          .ilike('link', `/events/${event.id}%`)
          .ilike('title', dedupePattern)
          .limit(1);

        if (existing && existing.length > 0) continue;

        // Insert notification
        const { error: insertErr } = await supabase.from('notifications').insert({
          user_id: attendee.user_id,
          type: 'reminder',
          title: reminderTitle,
          message: reminderMessage,
          link: targetLink,
          is_read: false
        });

        if (!insertErr) {
          notificationsCreated++;
          sendPushNotificationAction(
            attendee.user_id,
            {
              title: reminderTitle,
              body: reminderMessage,
              url: targetLink,
              tag: `${reminderType}-${event.id}`,
            },
            'reminders'
          ).catch(e => console.error('Push error:', e));

          // For walk-in / guest attendees in the afterglow window, also email a 1-tap "Claim Profile & Join Community" invite
          if (reminderType === 'afterglow_3h' && String(attendee.user_id).startsWith('guest_')) {
            try {
              const [{ data: guestUser }, { data: comm }] = await Promise.all([
                supabase.from('users').select('name, bio, interests').eq('id', attendee.user_id).maybeSingle(),
                event.community_id
                  ? supabase.from('communities').select('id, name').eq('id', event.community_id).maybeSingle()
                  : Promise.resolve({ data: null }),
              ]);
              const guestEmail = extractInternalEmail(guestUser);
              if (guestEmail) {
                await sendWalkInFollowUpEmail({
                  to: guestEmail,
                  name: guestUser?.name || 'friend',
                  event,
                  community: comm,
                  isAfterglow: true,
                });
              }
            } catch (walkInEmailErr) {
              console.error('Walk-in afterglow email error:', walkInEmailErr);
            }
          }
        }
      }

      eventReports.push({
        id: event.id,
        title: event.title,
        attendeeCount: attendees.length,
        tier: reminderType
      });
    }

    return NextResponse.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      notificationsCreated,
      eventsProcessed: eventReports.length,
      details: eventReports
    });
  } catch (err) {
    console.error('Reminder cron error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
