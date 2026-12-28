import { cleanLocationName, formatShareLocation } from './location';
import { getEventUrl } from './eventLinks';

export function parseEventEndDateTime(dateStr, timeStr, fallbackStart) {
  const startTime = fallbackStart || parseEventDateTime(dateStr, timeStr) || new Date();
  if (!timeStr) return new Date(startTime.getTime() + 2 * 60 * 60 * 1000);

  // 1. Check for exact range e.g. "10:00 - 12:30"
  const rangeMatch = String(timeStr).match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
  if (rangeMatch && rangeMatch[2]) {
    const endDt = parseEventDateTime(dateStr, rangeMatch[2]);
    if (endDt) {
      if (endDt <= startTime) endDt.setDate(endDt.getDate() + 1);
      return endDt;
    }
  }

  // 2. Check for approximate duration in hours or minutes e.g. "(~1.5 hrs)" or "(~45 mins)"
  const hrMatch = String(timeStr).match(/(\d+(?:\.\d+)?)\s*(?:hr|hrs|hour|hours)/i);
  if (hrMatch) {
    const hrs = parseFloat(hrMatch[1]);
    if (!isNaN(hrs) && hrs > 0) {
      return new Date(startTime.getTime() + hrs * 60 * 60 * 1000);
    }
  }
  const minMatch = String(timeStr).match(/(\d+)\s*(?:min|mins|minute|minutes)/i);
  if (minMatch) {
    const mins = parseInt(minMatch[1], 10);
    if (!isNaN(mins) && mins > 0) {
      return new Date(startTime.getTime() + mins * 60 * 1000);
    }
  }

  return new Date(startTime.getTime() + 2 * 60 * 60 * 1000);
}

function escapeIcsText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function getLondonUtcTimestamp(year, month, day, hours, minutes, seconds = 0, ms = 0) {
  const utcGuess = Date.UTC(year, month - 1, day, hours, minutes, seconds, ms);
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(utcGuess));
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    const asLondonUtc = Date.UTC(
      Number(map.year),
      Number(map.month) - 1,
      Number(map.day),
      Number(map.hour),
      Number(map.minute),
      Number(map.second),
      ms
    );
    const offsetMs = asLondonUtc - utcGuess;
    return utcGuess - offsetMs;
  } catch {
    return utcGuess;
  }
}

export function downloadIcs(event, communityName) {
  const startTime = parseDateTime(event.date, event.time);
  const endTime = parseEventEndDateTime(event.date, event.time, startTime);
  const cleanLoc = cleanLocationName(event.location || '');
  const eventUrl = getEventUrl(event);

  const formatDate = (date) => {
    return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  };

  const icsData = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//More Community//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@morecommunity.app`,
    `DTSTAMP:${formatDate(new Date())}`,
    `DTSTART:${formatDate(startTime)}`,
    `DTEND:${formatDate(endTime)}`,
    `SUMMARY:${escapeIcsText(`${event.title} - ${communityName || 'More Community'}`)}`,
    `DESCRIPTION:${escapeIcsText(`${event.description || ''}\n\nView on More Community: ${eventUrl}`)}`,
    `LOCATION:${escapeIcsText(cleanLoc)}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([icsData], { type: 'text/calendar;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = `${event.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

export function getCalendarFeedUrls(communityId, calendarToken = '') {
  if (typeof window === 'undefined' || !communityId) return { webcal: '', google: '', http: '' };
  const origin = window.location.origin;
  const host = window.location.host;
  const qs = calendarToken ? `?token=${encodeURIComponent(calendarToken)}` : '';
  const httpUrl = `${origin}/api/calendar/${encodeURIComponent(communityId)}${qs}`;
  const webcalUrl = `webcal://${host}/api/calendar/${encodeURIComponent(communityId)}${qs}`;
  const googleUrl = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalUrl)}`;
  return { webcal: webcalUrl, google: googleUrl, http: httpUrl };
}

export function getUserCalendarFeedUrls(userId, calendarToken = '') {
  if (typeof window === 'undefined' || !userId) return { webcal: '', google: '', http: '' };
  const origin = window.location.origin;
  const host = window.location.host;
  const qs = calendarToken ? `?token=${encodeURIComponent(calendarToken)}` : '';
  const httpUrl = `${origin}/api/calendar/user/${encodeURIComponent(userId)}${qs}`;
  const webcalUrl = `webcal://${host}/api/calendar/user/${encodeURIComponent(userId)}${qs}`;
  const googleUrl = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalUrl)}`;
  return { webcal: webcalUrl, google: googleUrl, http: httpUrl };
}

export function getGoogleCalendarEventUrl(event, communityName) {
  const startTime = parseEventDateTime(event.date, event.time) || new Date();
  const endTime = parseEventEndDateTime(event.date, event.time, startTime);
  const formatDate = (date) => date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const startStr = formatDate(startTime);
  const endStr = formatDate(endTime);
  const eventUrl = getEventUrl(event);
  const cleanLoc = cleanLocationName(event.location || '');
  const title = encodeURIComponent(`${event.title} - ${communityName || 'More Community'}`);
  const details = encodeURIComponent(`${event.description || ''}\n\nJoin on More Community: ${eventUrl}`);
  const location = encodeURIComponent(cleanLoc);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${startStr}/${endStr}&details=${details}&location=${location}`;
}

export function getWhatsAppShareUrl(event, communityName, allEvents, refName = null) {
  const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
  const cleanRef = refName ? String(refName).trim().split(/\s+/)[0].replace(/[^a-zA-Z0-9'-]/g, '') : undefined;
  const eventUrl = getEventUrl(event, { allEvents, origin, ref: cleanRef || undefined });
  const cleanLoc = formatShareLocation(event.location, 'Location on event page');
  const text = encodeURIComponent(
    `Hey! I'm going to ${event.title}${communityName ? ` with ${communityName}` : ''} — fancy joining? 🎉\n\n` +
    `📅 ${event.date} at ${event.time || '10:00'}\n` +
    `📍 ${cleanLoc}\n\n` +
    `Grab your spot here: ${eventUrl}`
  );
  return `https://api.whatsapp.com/send?text=${text}`;
}

export function parseEventDateTime(dateStr, timeStr) {
  if (!dateStr) return null;
  try {
    let hours = 23;
    let minutes = 59;
    let seconds = 59;
    let ms = 999;

    if (timeStr) {
      const timeMatch = String(timeStr).match(/(\d+):(\d+)\s*(am|pm)?/i);
      if (timeMatch) {
        hours = parseInt(timeMatch[1], 10);
        minutes = parseInt(timeMatch[2], 10);
        const meridian = timeMatch[3]?.toLowerCase();
        if (meridian === 'pm' && hours < 12) hours += 12;
        if (meridian === 'am' && hours === 12) hours = 0;
        seconds = 0;
        ms = 0;
      }
    }

    // Parse YYYY-MM-DD wall-clock date in UK timezone (Europe/London) so GMT/BST transitions are exact on both UTC servers and browsers
    const isoMatch = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      const y = parseInt(isoMatch[1], 10);
      const m = parseInt(isoMatch[2], 10);
      const day = parseInt(isoMatch[3], 10);
      return new Date(getLondonUtcTimestamp(y, m, day, hours, minutes, seconds, ms));
    }

    let d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
    if (isNaN(d.getTime())) {
      d = new Date(dateStr);
    }
    if (isNaN(d.getTime())) return null;
    d.setHours(hours, minutes, seconds, ms);
    return d;
  } catch (e) {
    return null;
  }
}

const POST_EVENT_GRACE_MS = 2 * 60 * 60 * 1000; // Keep events live & open for check-in until 2 hours after end time

export function isEventUpcoming(eventOrDate, optionalTime) {
  const dateStr = typeof eventOrDate === 'string' ? eventOrDate : eventOrDate?.date;
  const timeStr = optionalTime || (typeof eventOrDate === 'object' ? eventOrDate?.time : null);
  const startDt = parseEventDateTime(dateStr, timeStr);
  if (!startDt) return false;
  const endDt = parseEventEndDateTime(dateStr, timeStr, startDt);
  return endDt.getTime() + POST_EVENT_GRACE_MS >= Date.now();
}

export function isEventPast(eventOrDate, optionalTime) {
  return !isEventUpcoming(eventOrDate, optionalTime);
}

export function isEventToday(eventOrDate, optionalTime) {
  const dateStr = typeof eventOrDate === 'string' ? eventOrDate : eventOrDate?.date;
  if (!dateStr) return false;
  try {
    const today = new Date();
    const todayY = today.getFullYear();
    const todayM = today.getMonth();
    const todayD = today.getDate();
    const todayIso = `${todayY}-${String(todayM + 1).padStart(2, '0')}-${String(todayD).padStart(2, '0')}`;

    if (typeof dateStr === 'string' && dateStr.startsWith(todayIso)) {
      return true;
    }

    const dt = parseEventDateTime(dateStr, optionalTime || (typeof eventOrDate === 'object' ? eventOrDate?.time : null));
    if (!dt) return false;

    return dt.getFullYear() === todayY && dt.getMonth() === todayM && dt.getDate() === todayD;
  } catch (e) {
    return false;
  }
}

function parseDateTime(dateStr, timeStr) {
  return parseEventDateTime(dateStr, timeStr) || new Date();
}

/**
 * Shared timing guardrails for all leader event-communication actions.
 * Prevents accidentally asking for photos before event day, nudging "not here yet"
 * days early/late, or sending RSVP reminders after an event has already started.
 */
export function getEventCommGuards(event, nowInput = Date.now()) {
  const now = typeof nowInput === 'number' ? nowInput : new Date(nowInput).getTime();
  const isCancelled = event?.status === 'cancelled';
  const dateStr = event?.date || '';
  const timeStr = event?.time || '';

  const startDt = parseEventDateTime(dateStr, timeStr);
  const endDt = startDt ? parseEventEndDateTime(dateStr, timeStr, startDt) : null;
  const hasExplicitTime = Boolean(timeStr && /\d+:\d+/.test(String(timeStr)));

  const todayDate = new Date(now);
  const startOfToday = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate()).getTime();
  const eventDayOnly = dateStr ? parseEventDateTime(dateStr, '00:00') : null;
  const eventDayStart = eventDayOnly
    ? new Date(eventDayOnly.getFullYear(), eventDayOnly.getMonth(), eventDayOnly.getDate()).getTime()
    : null;

  const isToday = eventDayStart !== null ? eventDayStart === startOfToday : false;
  const isBeforeEventDay = eventDayStart !== null ? startOfToday < eventDayStart : false;
  const isEventDayOrPast = eventDayStart !== null ? startOfToday >= eventDayStart : false;
  const daysUntilEvent =
    eventDayStart !== null ? Math.round((eventDayStart - startOfToday) / (24 * 60 * 60 * 1000)) : 0;
  const daysSinceEvent =
    eventDayStart !== null ? Math.round((startOfToday - eventDayStart) / (24 * 60 * 60 * 1000)) : 0;

  const hasStarted = startDt ? (hasExplicitTime ? now >= startDt.getTime() : isEventDayOrPast) : false;
  const hasEnded = endDt ? now > endDt.getTime() + 30 * 60 * 1000 : false;

  const TWO_HOURS = 2 * 60 * 60 * 1000;
  const THREE_HOURS = 3 * 60 * 60 * 1000;

  // 1. Ask for Photos & Reviews: Event day & up to 14 days after
  let canAskForPhotos = !isCancelled && isEventDayOrPast && daysSinceEvent <= 14;
  let askForPhotosReason = '';
  if (isCancelled) askForPhotosReason = 'Event was cancelled';
  else if (isBeforeEventDay) {
    askForPhotosReason =
      daysUntilEvent === 1 ? 'Opens tomorrow (event day)' : `Opens on event day (in ${daysUntilEvent} days)`;
  } else if (daysSinceEvent > 14) {
    askForPhotosReason = 'Event ended over 2 weeks ago';
  }

  // 2. Nudge Not Here Yet: Event day, 2h before start until event end (+30m)
  const inPingWindow = isToday && (!hasExplicitTime || !startDt || (now >= startDt.getTime() - TWO_HOURS && !hasEnded));
  const canNudgeNotHereYet = !isCancelled && inPingWindow;
  let nudgeNotHereYetReason = '';
  if (isCancelled) nudgeNotHereYetReason = 'Event was cancelled';
  else if (isBeforeEventDay) {
    nudgeNotHereYetReason =
      daysUntilEvent === 1 ? 'Opens tomorrow (2h before start)' : `Opens on event day (in ${daysUntilEvent} days)`;
  } else if (hasEnded || !isToday) {
    nudgeNotHereYetReason = 'Event has already finished';
  } else if (hasExplicitTime && startDt && now < startDt.getTime() - TWO_HOURS) {
    nudgeNotHereYetReason = 'Opens 2 hours before start';
  }

  // 3. Share Exact Spot (Arrival Beacon): Event day, 3h before start until event end (+30m)
  const inBeaconWindow = isToday && (!hasExplicitTime || !startDt || (now >= startDt.getTime() - THREE_HOURS && !hasEnded));
  const canShareExactSpot = !isCancelled && inBeaconWindow;
  let shareExactSpotReason = '';
  if (isCancelled) shareExactSpotReason = 'Event was cancelled';
  else if (isBeforeEventDay) {
    shareExactSpotReason =
      daysUntilEvent === 1 ? 'Opens tomorrow (3h before start)' : `Opens on event day (in ${daysUntilEvent} days)`;
  } else if (hasEnded || !isToday) {
    shareExactSpotReason = 'Event has already finished';
  } else if (hasExplicitTime && startDt && now < startDt.getTime() - THREE_HOURS) {
    shareExactSpotReason = 'Opens 3 hours before start';
  }

  // 4. Nudge Non-Responders (RSVP chase): Strictly before event starts
  const canNudgeNonResponders = !isCancelled && !hasEnded && (!hasExplicitTime ? !isEventDayOrPast || isToday : !hasStarted);
  let nudgeNonRespondersReason = '';
  if (isCancelled) nudgeNonRespondersReason = 'Event was cancelled';
  else if (hasStarted || hasEnded) nudgeNonRespondersReason = 'Event has already started';

  // 5. Send Reminder: Before event ends (+ gentle early warning if > 7 days out)
  const canSendReminder = !isCancelled && !hasEnded;
  let sendReminderReason = '';
  if (isCancelled) sendReminderReason = 'Event was cancelled';
  else if (hasEnded) sendReminderReason = 'Event has already finished';
  const sendReminderEarlyWarning =
    canSendReminder && daysUntilEvent > 7
      ? `Heads up: this event is still ${daysUntilEvent} days away. Most attendees respond best 1–3 days before.`
      : '';

  // 6. Bulk Check-In All & Post Event Recap: Event day & afterwards
  const canCheckInAll = !isCancelled && isEventDayOrPast;
  const checkInAllReason = isCancelled
    ? 'Event was cancelled'
    : isBeforeEventDay
      ? 'Opens on event day'
      : '';

  const canPostRecap = !isCancelled && isEventDayOrPast;
  const postRecapReason = isCancelled
    ? 'Event was cancelled'
    : isBeforeEventDay
      ? 'Opens on event day'
      : '';

  return {
    isCancelled,
    isToday,
    isBeforeEventDay,
    isEventDayOrPast,
    hasStarted,
    hasEnded,
    daysUntilEvent,
    daysSinceEvent,
    canAskForPhotos,
    askForPhotosReason,
    canNudgeNotHereYet,
    nudgeNotHereYetReason,
    canShareExactSpot,
    shareExactSpotReason,
    canNudgeNonResponders,
    nudgeNonRespondersReason,
    canSendReminder,
    sendReminderReason,
    sendReminderEarlyWarning,
    canCheckInAll,
    checkInAllReason,
    canPostRecap,
    postRecapReason,
  };
}


