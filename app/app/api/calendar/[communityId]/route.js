import { timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { initialExperiences } from '../../../../src/lib/constants';
import { parseEventDateTime, parseEventEndDateTime } from '../../../../src/lib/calendar';
import { cleanLocationName } from '../../../../src/lib/location';
import { getEventUrl } from '../../../../src/lib/eventLinks';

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
  const { communityId } = resolvedParams;

  if (!communityId) {
    return new Response('Missing community ID', { status: 400 });
  }

  // Fetch community data
  let community = null;
  const { data: dbComm } = await supabase.from('communities').select('*').eq('id', communityId).maybeSingle();
  if (dbComm) {
    community = dbComm;
  }

  if (community?.is_banned) {
    return new Response('Calendar unavailable', { status: 404 });
  }

  const isRestrictedComm = Boolean(
    community && (community.visibility === 'private' || community.visibility === 'invite-only' || community.is_private)
  );
  if (isRestrictedComm) {
    const { searchParams } = new URL(request.url);
    const providedToken = (searchParams.get('token') || '').trim();
    const tokenValid = Boolean(
      (community.calendar_token && safeEqual(providedToken, community.calendar_token)) ||
      (community.invite_code && safeEqual(providedToken, community.invite_code))
    );
    if (!tokenValid) {
      return new Response('Unauthorized: Valid private calendar token required', { status: 401 });
    }
  }

  const communityName = community?.name || 'More Community';
  const communityDesc = community?.description || '';

  // Fetch published (and cancelled, so subscribed calendars auto-remove cancelled events)
  let events = [];
  const { data: dbEvents } = await supabase
    .from('events')
    .select('*')
    .eq('community_id', communityId)
    .order('date', { ascending: true });

  if (dbEvents && dbEvents.length > 0) {
    events = dbEvents
      .filter(e => e.status !== 'proposed' && e.status !== 'draft')
      .map(e => ({
        id: e.id,
        title: e.title,
        description: e.description,
        date: e.date,
        time: e.time,
        location: e.location,
        meetingPoint: e.meeting_point || '',
        status: e.status || 'published',
        ticketPrice: e.ticket_price || 0,
        image: e.image
      }));
  } else {
    events = initialExperiences.filter(e => e.communityId === communityId);
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app';
  const now = new Date();

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//More Community//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(communityName)}`,
    `X-WR-CALDESC:${escapeIcsText(communityDesc)}`,
    'X-WR-TIMEZONE:Europe/London',
    'REFRESH-INTERVAL;VALUE=DURATION:PT3H',
    'X-PUBLISHED-TTL:PT3H',
  ];

  events.forEach(event => {
    const startTime = parseEventDateTime(event.date, event.time) || new Date(event.date);
    if (!startTime || isNaN(startTime.getTime())) return;
    const endTime = parseEventEndDateTime(event.date, event.time, startTime);
    const eventUrl = getEventUrl(event, { allEvents: events, origin: baseUrl });
    const isCancelled = event.status === 'cancelled';

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:more-${event.id}@morecommunity.app`);
    lines.push(`DTSTAMP:${formatIcsDate(now)}`);
    lines.push(`DTSTART:${formatIcsDate(startTime)}`);
    lines.push(`DTEND:${formatIcsDate(endTime)}`);
    lines.push(`SUMMARY:${escapeIcsText(`${isCancelled ? '[Cancelled] ' : ''}${event.title}`)}`);
    
    const isSecretLocation = Boolean(
      event.description && event.description.includes('[Host Approval Required]')
    );
    let desc = `${event.description || ''}\n\n`;
    if (event.meetingPoint && !isSecretLocation) {
      desc += `Meeting Point: ${event.meetingPoint}\n`;
    }
    if (event.ticketPrice > 0) {
      desc += `Ticket Price: £${event.ticketPrice}\n`;
    }
    desc += `Organised by ${communityName}\n`;
    desc += `Event Details & RSVP: ${eventUrl}`;
    
    lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
    if (event.location) {
      const displayLoc = isSecretLocation
        ? 'Exact location revealed once RSVP is approved'
        : cleanLocationName(event.location);
      lines.push(`LOCATION:${escapeIcsText(displayLoc)}`);
    }
    lines.push(`URL:${eventUrl}`);
    lines.push(`STATUS:${isCancelled ? 'CANCELLED' : 'CONFIRMED'}`);
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');

  const icsBody = lines.join('\r\n');

  const safeFilenameId = String(communityId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'community';

  return new Response(icsBody, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="${safeFilenameId}.ics"`,
      'Cache-Control': isRestrictedComm
        ? 'private, no-store, max-age=0'
        : 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
