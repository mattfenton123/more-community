import { timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { parseEventDateTime, parseEventEndDateTime } from '../../../../../src/lib/calendar';
import { cleanLocationName } from '../../../../../src/lib/location';
import { getEventUrl } from '../../../../../src/lib/eventLinks';

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';
const supabase = createClient(supabaseUrl, supabaseKey);

function formatIcsDate(date) {
  return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}

function escapeIcsText(str) {
  if (!str) return '';
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '');
}

export async function GET(request, { params }) {
  const resolvedParams = await params;
  const { userId } = resolvedParams;

  if (!userId) {
    return new Response('Missing user ID', { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const providedToken = (searchParams.get('token') || '').trim();
  const authHeader = request.headers.get('authorization');
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  const { data: userRow } = await supabase
    .from('users')
    .select('id, name, calendar_token')
    .eq('id', userId)
    .maybeSingle();

  if (!userRow) {
    return new Response('Calendar not found', { status: 404 });
  }

  let authorized = Boolean(userRow.calendar_token && safeEqual(providedToken, userRow.calendar_token));
  if (!authorized && bearer) {
    const { data: authData } = await supabase.auth.getUser(bearer);
    if (authData?.user?.id === userId) authorized = true;
  }

  if (!authorized) {
    return new Response('Unauthorized: Valid calendar subscription token required', { status: 401 });
  }

  const { data: rsvps } = await supabase
    .from('event_rsvps')
    .select('event_id, status, checked_in')
    .eq('user_id', userId);

  const goingEventIds = Array.from(
    new Set(
      (rsvps || [])
        .filter((r) => r.status === 'going' || r.status === 'checked_in' || r.checked_in)
        .map((r) => r.event_id)
        .filter(Boolean)
    )
  );

  let events = [];
  let commMap = {};

  if (goingEventIds.length > 0) {
    const { data: dbEvents } = await supabase
      .from('events')
      .select('*')
      .in('id', goingEventIds)
      .order('date', { ascending: true });

    events = (dbEvents || []).filter((e) => e.status !== 'proposed' && e.status !== 'draft');

    const commIds = Array.from(new Set(events.map((e) => e.community_id).filter(Boolean)));
    if (commIds.length > 0) {
      const { data: comms } = await supabase
        .from('communities')
        .select('id, name')
        .in('id', commIds);
      (comms || []).forEach((c) => {
        commMap[c.id] = c.name;
      });
    }
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app';
  const now = new Date();
  const calTitle = userRow?.name
    ? `${userRow.name.split(' ')[0]}'s More Community Events`
    : 'My More Community Events';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//More Community//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calTitle)}`,
    'X-WR-CALDESC:Your live confirmed meetups on More Community. Updates automatically when you RSVP or events change.',
    'X-WR-TIMEZONE:Europe/London',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
  ];

  events.forEach((event) => {
    const startTime = parseEventDateTime(event.date, event.time) || new Date(event.date);
    if (!startTime || isNaN(startTime.getTime())) return;
    const endTime = parseEventEndDateTime(event.date, event.time, startTime);
    const commName = commMap[event.community_id] || 'More Community';
    const eventUrl = getEventUrl(event, { allEvents: events, origin: baseUrl });
    const isCancelled = event.status === 'cancelled';

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:more-user-${event.id}@morecommunity.app`);
    lines.push(`DTSTAMP:${formatIcsDate(now)}`);
    lines.push(`DTSTART:${formatIcsDate(startTime)}`);
    lines.push(`DTEND:${formatIcsDate(endTime)}`);
    lines.push(`SUMMARY:${escapeIcsText(`${isCancelled ? '[Cancelled] ' : ''}${event.title} (${commName})`)}`);

    let desc = `${event.description || ''}\n\n`;
    if (event.meeting_point) {
      desc += `Meeting Point: ${event.meeting_point}\n`;
    }
    if (Number(event.ticket_price || 0) > 0) {
      desc += `Ticket: £${Number(event.ticket_price).toFixed(2)}\n`;
    }
    desc += `Group: ${commName}\n`;
    desc += `Event Pass & Details: ${eventUrl}`;

    lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
    if (event.location) {
      lines.push(`LOCATION:${escapeIcsText(cleanLocationName(event.location))}`);
    }
    lines.push(`URL:${eventUrl}`);
    lines.push(`STATUS:${isCancelled ? 'CANCELLED' : 'CONFIRMED'}`);
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');

  return new Response(lines.join('\r\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="more-my-events.ics"`,
      'Cache-Control': 'private, no-store, max-age=0',
    },
  });
}
