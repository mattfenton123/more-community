import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { parseEventDateTime, parseEventEndDateTime } from '../../../../src/lib/calendar';
import { cleanLocationName } from '../../../../src/lib/location';
import { sendPushNotificationToUser } from '../../../../src/lib/pushServer';
import { sendWalkInFollowUpEmail, sendEventAfterglowEmail } from '../../../../src/lib/emailService';
import { extractInternalEmail } from '../../../../src/lib/profileSanitize';
import { logServerError } from '../../../../src/lib/monitoring';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';
const supabase = createClient(supabaseUrl, supabaseKey);

export async function GET(req) {
  try {
    const authHeader = (req.headers.get('authorization') || '').trim();
    const cronSecret = (process.env.CRON_SECRET || '').trim();

    // Secure cron: require Authorization: Bearer <CRON_SECRET> compared in constant time (never accept secrets in URL query params)
    let isAuthorized = false;
    if (cronSecret && authHeader.startsWith('Bearer ')) {
      const provided = authHeader.slice(7);
      const bufA = Buffer.from(provided);
      const bufB = Buffer.from(cronSecret);
      isAuthorized = bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
    }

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

    // Fetch active events within a safe +/- 30-day window (covers reminder windows + "Next up" lookup without full historical table scan)
    const windowStartIso = new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const { data: events, error: eventErr } = await supabase
      .from('events')
      .select('id, title, date, time, location, meeting_point, community_id, ticket_price, status')
      .neq('status', 'cancelled')
      .gte('date', windowStartIso);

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

      if (diffHoursToStart > 0 && diffHoursToStart <= 2.5 && isStartingSoonWindow) {
        reminderType = 'reminder_2h';
      } else if (diffHoursToStart > 2.5 && diffHoursToStart <= 26 && isSociableDaytime) {
        reminderType = 'reminder_24h';
      } else if (hoursSinceEnd >= 1 && hoursSinceEnd <= 16 && isSociableDaytime) {
        reminderType = 'afterglow_3h';
      }

      if (!reminderType) continue;

      // Find attendees with confirmed RSVPs
      const { data: rsvps } = await supabase
        .from('event_rsvps')
        .select('user_id, status, checked_in, ticket_type')
        .eq('event_id', event.id);

      const confirmedRsvps = (rsvps || []).filter(
        r => r.status === 'going' || r.status === 'checked_in' || !r.status
      );
      if (confirmedRsvps.length === 0) continue;

      // Smart recipient filtering:
      // - On 2h reminder: skip anyone already checked in
      // - On afterglow: prioritise checked-in attendees if leader ran check-in
      let attendees = confirmedRsvps;
      if (reminderType === 'reminder_2h') {
        attendees = confirmedRsvps.filter(r => !r.checked_in && r.status !== 'checked_in');
      } else if (reminderType === 'afterglow_3h') {
        const checkedInOnly = confirmedRsvps.filter(r => r.checked_in || r.status === 'checked_in');
        if (checkedInOnly.length > 0) attendees = checkedInOnly;
      }
      if (attendees.length === 0) continue;

      const goingCount = confirmedRsvps.length;
      const peopleLabel = `${goingCount} ${goingCount === 1 ? 'person is' : 'people are'}`;
      const ticketPrice = Number(event.ticket_price || 0);

      // For afterglow: look up existing reviewers for this community (so we never ask twice)
      // and the next upcoming meetup in this group
      let reviewedUserIds = new Set();
      let nextMeetupNote = '';
      let nextEventObj = null;
      let eventCommunityObj = null;
      if (reminderType === 'afterglow_3h' && event.community_id) {
        const attendeeIds = attendees.map(a => a.user_id).filter(Boolean);
        const [{ data: existingReviews }, { data: commRow }] = await Promise.all([
          supabase
            .from('reviews')
            .select('user_id')
            .eq('target_id', event.community_id)
            .in('user_id', attendeeIds),
          supabase
            .from('communities')
            .select('id, name')
            .eq('id', event.community_id)
            .maybeSingle(),
        ]);
        reviewedUserIds = new Set((existingReviews || []).map(r => r.user_id));
        eventCommunityObj = commRow || null;

        nextEventObj = (events || [])
          .filter(
            e =>
              e.id !== event.id &&
              e.community_id === event.community_id &&
              e.status !== 'cancelled' &&
              e.status !== 'proposed' &&
              e.status !== 'draft'
          )
          .map(e => ({ e, dt: parseEventDateTime(e.date, e.time) }))
          .filter(x => x.dt && x.dt.getTime() > now)
          .sort((a, b) => a.dt.getTime() - b.dt.getTime())[0]?.e || null;

        if (nextEventObj) {
          nextMeetupNote = ` Next up: ${nextEventObj.title} on ${nextEventObj.date}.`;
        }
      }

      const dedupeNeedles =
        reminderType === 'reminder_2h'
          ? ['starting soon']
          : reminderType === 'afterglow_3h'
            ? ['how was', 'great seeing you', 'thanks for coming']
            : ['tomorrow'];

      // Batch-fetch existing reminder notifications for this event (eliminates per-attendee N+1 queries)
      const attendeeIdsForDedupe = attendees.map((a) => a.user_id).filter(Boolean);
      const { data: existingEventNotifs } = attendeeIdsForDedupe.length > 0
        ? await supabase
            .from('notifications')
            .select('user_id, title')
            .in('user_id', attendeeIdsForDedupe)
            .ilike('link', `/events/${event.id}%`)
        : { data: [] };

      const alreadyNotifiedUsers = new Set();
      (existingEventNotifs || []).forEach((n) => {
        const lowerTitle = String(n?.title || '').toLowerCase();
        if (dedupeNeedles.some((needle) => lowerTitle.includes(needle))) {
          alreadyNotifiedUsers.add(n.user_id);
        }
      });

      for (const attendee of attendees) {
        if (alreadyNotifiedUsers.has(attendee.user_id)) continue;

        let reminderTitle = '';
        let reminderMessage = '';
        let targetLink = `/events/${event.id}`;
        let pushActions = [];
        let actionUrls = {};

        if (reminderType === 'reminder_2h') {
          const spotText = event.meeting_point
            ? `Meet at ${event.meeting_point}`
            : cleanLoc
              ? `Head to ${cleanLoc}`
              : 'Head to the meeting point';
          reminderTitle = `⏳ Starting Soon: ${event.title}`;
          reminderMessage = `${peopleLabel} heading to ${event.title} in under 2 hours! ${spotText} and tap Check In when you arrive.`;
          targetLink = `/events/${event.id}?prompt=checkin`;
          pushActions = [
            { action: 'checkin', title: '👋 Check In' },
            { action: 'open', title: 'View Event' },
          ];
          actionUrls = {
            checkin: `/events/${event.id}?prompt=checkin`,
            open: `/events/${event.id}`,
          };
        } else if (reminderType === 'reminder_24h') {
          const isCash = attendee.ticket_type === 'cash_on_arrival';
          const payHint =
            ticketPrice > 0 && isCash
              ? ` Please bring £${ticketPrice.toFixed(2)} cash at the door.`
              : ' Your Event Pass is ready in the app.';
          reminderTitle = `⏰ Tomorrow: ${event.title}`;
          reminderMessage = `${peopleLabel} going tomorrow at ${event.time || '10:00'}${cleanLoc ? ' at ' + cleanLoc : ''}.${payHint}`;
          targetLink = `/events/${event.id}?prompt=pass`;
          pushActions = [
            { action: 'pass', title: '🎟️ My Event Pass' },
            { action: 'open', title: 'View Event' },
          ];
          actionUrls = {
            pass: `/events/${event.id}?prompt=pass`,
            open: `/events/${event.id}`,
          };
        } else {
          const alreadyReviewed = reviewedUserIds.has(attendee.user_id);
          if (alreadyReviewed) {
            reminderTitle = `✨ Great seeing you at ${event.title}!`;
            reminderMessage = `Add your photos or videos to the shared album and connect with people you met.${nextMeetupNote}`;
            targetLink = `/events/${event.id}?prompt=photos`;
            pushActions = [
              { action: 'photos', title: '📸 Add Media' },
              { action: 'open', title: 'Who You Met' },
            ];
            actionUrls = {
              photos: `/events/${event.id}?prompt=photos`,
              open: `/events/${event.id}#afterglow`,
            };
          } else {
            reminderTitle = `✨ How was ${event.title}?`;
            reminderMessage = `Tap to leave a quick rating, add your photos or videos, and see people you met.${nextMeetupNote}`;
            targetLink = `/events/${event.id}?prompt=review`;
            pushActions = [
              { action: 'review', title: '⭐ Rate Meetup' },
              { action: 'photos', title: '📸 Add Media' },
            ];
            actionUrls = {
              review: `/events/${event.id}?prompt=review`,
              photos: `/events/${event.id}?prompt=photos`,
            };
          }
        }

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
          await sendPushNotificationToUser(
            attendee.user_id,
            {
              title: reminderTitle,
              body: reminderMessage,
              url: targetLink,
              tag: `${reminderType}-${event.id}`,
              actions: pushActions,
              actionUrls,
            },
            'reminders'
          ).catch(e => console.error('Push error:', e));

          // For afterglow window: email walk-in guests their claim-profile follow-up,
          // and email registered members a photo/review + 1-tap Next Meetup RSVP card
          if (reminderType === 'afterglow_3h') {
            if (String(attendee.user_id).startsWith('guest_')) {
              try {
                const { data: guestUser } = await supabase
                  .from('users')
                  .select('name, bio, interests')
                  .eq('id', attendee.user_id)
                  .maybeSingle();
                const guestEmail = extractInternalEmail(guestUser);
                if (guestEmail) {
                  await sendWalkInFollowUpEmail({
                    to: guestEmail,
                    name: guestUser?.name || 'friend',
                    event,
                    community: eventCommunityObj,
                    isAfterglow: true,
                  });
                }
              } catch (walkInEmailErr) {
                console.error('Walk-in afterglow email error:', walkInEmailErr);
              }
            } else {
              try {
                const [{ data: prefRow }, { data: profileRow }, authRes] = await Promise.all([
                  supabase
                    .from('user_email_preferences')
                    .select('weekly_digest_opt_in, unsubscribe_token')
                    .eq('user_id', attendee.user_id)
                    .maybeSingle(),
                  supabase
                    .from('users')
                    .select('name, is_suspended')
                    .eq('id', attendee.user_id)
                    .maybeSingle(),
                  supabase.auth.admin.getUserById(attendee.user_id),
                ]);
                const memberEmail = authRes?.data?.user?.email;
                if (memberEmail && !profileRow?.is_suspended && prefRow?.weekly_digest_opt_in !== false) {
                  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
                  const unsubUrl = prefRow?.unsubscribe_token
                    ? `${baseUrl}/api/email/unsubscribe?token=${encodeURIComponent(prefRow.unsubscribe_token)}`
                    : '';
                  await sendEventAfterglowEmail({
                    to: memberEmail,
                    name: profileRow?.name || authRes?.data?.user?.user_metadata?.full_name || 'friend',
                    event,
                    community: eventCommunityObj,
                    nextEvent: nextEventObj,
                    alreadyReviewed: reviewedUserIds.has(attendee.user_id),
                    unsubscribeUrl: unsubUrl,
                  });
                }
              } catch (memberEmailErr) {
                console.error('Member afterglow email error:', memberEmailErr);
              }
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
    await logServerError({
      source: 'cron',
      severity: 'error',
      route: '/api/cron/reminders',
      message: err?.message || 'Reminder cron failed',
      stack: err?.stack || '',
    });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
