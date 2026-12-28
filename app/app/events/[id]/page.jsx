import { cache } from 'react';
import EventClient from './client-page';
import { initialExperiences } from '../../../src/lib/constants';
import { supabase } from '../../../src/lib/supabaseClient';
import { formatEventDate } from '../../../src/lib/recurrence';
import { cleanLocationName } from '../../../src/lib/location';
import { SITE_ORIGIN, getEventUrl, eventMatchesSlug, isUuidLike, parseSlugDate } from '../../../src/lib/eventLinks';
import { getCommunityPath } from '../../../src/lib/communityLinks';
import { stripExperienceMeta } from '../../../src/lib/experiencePricing';

const EVENT_SELECT = '*, communities(name, image, visibility, is_private)';

// Resolve the URL segment to an event. It can be a clean slug
// (bewl-water-community-walk-31st-october-2026) or a legacy id / UUID.
async function loadEventForParam(param) {
  const byId = async () => {
    const { data, error } = await supabase.from('events').select(EVENT_SELECT).eq('id', param).maybeSingle();
    if (error) return null;
    return data || null;
  };

  if (isUuidLike(param)) return byId();

  // Slug: narrow by the date embedded in the slug, then match title + date.
  const isoDate = parseSlugDate(param);
  if (isoDate) {
    const { data: sameDay, error } = await supabase.from('events').select(EVENT_SELECT).eq('date', isoDate);
    if (error) return null;
    const hit = (sameDay || []).find(e => eventMatchesSlug(e, param));
    if (hit) return hit;
  }
  const { data: rows, error } = await supabase.from('events').select(EVENT_SELECT).limit(1000);
  if (error) return null;
  const hit = (rows || []).find(e => eventMatchesSlug(e, param));
  return hit || byId();
}

const loadEventWithTimeout = cache(async (param, timeoutMs = 2500) => {
  return Promise.race([
    loadEventForParam(param),
    new Promise(resolve => setTimeout(() => resolve(null), timeoutMs)),
  ]);
});

function buildEventStartDate(dateStr, timeStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}/.test(String(dateStr))) return undefined;
  const isoDate = String(dateStr).slice(0, 10);
  const timeMatch = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})(?:\s*(am|pm))?/i);
  if (!timeMatch) return isoDate;
  let hours = parseInt(timeMatch[1], 10);
  const minutes = timeMatch[2];
  const meridiem = timeMatch[3]?.toLowerCase();
  if (meridiem === 'pm' && hours < 12) hours += 12;
  if (meridiem === 'am' && hours === 12) hours = 0;
  if (hours < 0 || hours > 23) return isoDate;
  return `${isoDate}T${String(hours).padStart(2, '0')}:${minutes}:00`;
}

function buildEventEndDate(startDate) {
  if (!startDate || !startDate.includes('T')) return undefined;
  const match = startDate.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):00$/);
  if (!match) return undefined;
  const [, datePart, hStr, mStr] = match;
  const endHour = Math.min(23, parseInt(hStr, 10) + 2);
  return `${datePart}T${String(endHour).padStart(2, '0')}:${mStr}:00`;
}

function buildEventJsonLd(event, baseUrl, goingCount = 0) {
  if (!event || !event.title) return null;
  const hostComm = event.communities;
  const isPrivateEvent = Boolean(
    hostComm && (hostComm.visibility === 'private' || hostComm.visibility === 'invite-only' || hostComm.is_private || hostComm.is_banned)
  );
  if (isPrivateEvent) return null;

  const status = String(event.status || '').toLowerCase();
  if (status === 'draft' || status === 'proposed') return null;

  const startDate = buildEventStartDate(event.date, event.time);
  if (!startDate) return null;
  const endDate = buildEventEndDate(startDate);

  const canonicalUrl = getEventUrl(event, { origin: baseUrl });
  const hasSecretLocation = String(event.description || '').includes('[Host Approval Required]');
  const cleanedLocation = event.location ? cleanLocationName(event.location) : '';
  const locationName = hasSecretLocation
    ? 'Location revealed on RSVP approval'
    : cleanedLocation || 'Royal Tunbridge Wells';

  const rawImage = event.image || hostComm?.image || '';
  const imageUrl = rawImage
    ? (rawImage.startsWith('http') ? rawImage : `${baseUrl}${rawImage}`)
    : undefined;

  const ticketPrice = Number(event.ticket_price ?? event.ticketPrice ?? 0);
  const isFree = !Number.isFinite(ticketPrice) || ticketPrice <= 0;
  const maxCap = Number(event.max_capacity ?? event.maxCapacity ?? 0);
  const hasCapacity = Number.isFinite(maxCap) && maxCap > 0;
  const remainingCap = hasCapacity ? Math.max(0, maxCap - Number(goingCount || 0)) : null;
  const isSoldOut = hasCapacity && remainingCap === 0;

  const communityName = hostComm?.name || 'More Community';
  const organizerUrl = event.community_id
    ? `${baseUrl}${getCommunityPath({ id: event.community_id, name: hostComm?.name })}`
    : baseUrl;

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: event.title,
    description: stripExperienceMeta(event.description || '') || `Join ${communityName} for ${event.title} on More Community.`,
    startDate,
    ...(endDate ? { endDate } : {}),
    isAccessibleForFree: isFree,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    eventStatus: status === 'cancelled'
      ? 'https://schema.org/EventCancelled'
      : 'https://schema.org/EventScheduled',
    url: canonicalUrl,
    location: {
      '@type': 'Place',
      name: locationName,
      ...(hasSecretLocation
        ? {}
        : {
            address: {
              '@type': 'PostalAddress',
              streetAddress: locationName,
              addressRegion: 'Kent & East Sussex',
              addressCountry: 'GB',
            },
          }),
    },
    organizer: {
      '@type': 'Organization',
      name: communityName,
      url: organizerUrl,
    },
    ...(hasCapacity
      ? {
          maximumAttendeeCapacity: maxCap,
          remainingAttendeeCapacity: remainingCap,
        }
      : {}),
    offers: {
      '@type': 'Offer',
      price: isFree ? '0' : ticketPrice.toFixed(2),
      priceCurrency: 'GBP',
      availability: status === 'cancelled'
        ? 'https://schema.org/Discontinued'
        : isSoldOut
          ? 'https://schema.org/SoldOut'
          : 'https://schema.org/InStock',
      url: canonicalUrl,
    },
    potentialAction: {
      '@type': 'ReserveAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: canonicalUrl,
        actionPlatform: [
          'https://schema.org/DesktopWebPlatform',
          'https://schema.org/MobileWebPlatform',
        ],
      },
      name: isFree ? 'RSVP Free on More Community' : 'Book Ticket on More Community',
    },
  };

  if (imageUrl) ld.image = [imageUrl];
  return ld;
}

export async function generateMetadata({ params, searchParams }) {
  const resolvedParams = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const { id } = resolvedParams;
  const rawRef = typeof resolvedSearchParams?.ref === 'string' ? resolvedSearchParams.ref.trim() : '';
  const invitedBy = rawRef && rawRef.length <= 28 ? rawRef.replace(/[^a-zA-Z0-9 '\-]/g, '').trim() : '';
  
  // 1. Fetch live event and host community from Supabase
  let event = null;
  let communityName = 'More Community';
  let goingCount = 0;
  let communityMemberCount = 0;

  try {
    const dbEvent = await loadEventWithTimeout(id);

    if (dbEvent) {
      event = dbEvent;
      if (dbEvent.communities?.name) {
        communityName = dbEvent.communities.name;
      }
      // Fetch live RSVP & community counts (fast parallel count queries with 1.5s cap)
      try {
        const counts = await Promise.race([
          Promise.all([
            supabase
              .from('event_rsvps')
              .select('id', { count: 'exact', head: true })
              .eq('event_id', dbEvent.id)
              .in('status', ['going', 'checked_in']),
            dbEvent.community_id
              ? supabase
                  .from('community_memberships')
                  .select('id', { count: 'exact', head: true })
                  .eq('community_id', dbEvent.community_id)
              : Promise.resolve({ count: 0 }),
          ]),
          new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
        ]);
        if (counts) {
          goingCount = counts[0]?.count || 0;
          communityMemberCount = counts[1]?.count || 0;
        }
      } catch {}
    }
  } catch (err) {
    console.error('Error fetching event metadata:', err);
  }

  // 2. Fallback to initialExperiences if mock ID
  if (!event) {
    event = initialExperiences.find(e => e.id === id);
  }
  
  if (!event) {
    return {
      title: 'Community Event | More Community',
      description: 'Discover events, connect with people, and experience real-life community.'
    };
  }

  const hostComm = event.communities;
  const isPrivateEvent = Boolean(
    hostComm && (hostComm.visibility === 'private' || hostComm.visibility === 'invite-only' || hostComm.is_private)
  );
  if (isPrivateEvent) {
    return {
      title: 'Private Community Event | More Community',
      description: 'Sign in to view this private community event on More Community.',
      robots: { index: false, follow: false },
    };
  }

  // Smart social-proof badge — NEVER shows awkward "0 going" on newly launched events
  const ticketPrice = Number(event.ticket_price ?? event.ticketPrice ?? 0);
  const maxCap = Number(event.max_capacity ?? event.maxCapacity ?? 0);
  let socialProof = '';
  if (goingCount >= 3) {
    const spotsLeft = maxCap > 0 ? Math.max(0, maxCap - goingCount) : null;
    socialProof = spotsLeft !== null && spotsLeft > 0 && spotsLeft <= 8
      ? `🔥 ${goingCount} going · ${spotsLeft} spots left`
      : `🔥 ${goingCount} people going`;
  } else if (communityMemberCount >= 5) {
    socialProof = `✨ ${communityMemberCount} members`;
  } else {
    socialProof = ticketPrice > 0 ? `✨ New Meetup · £${ticketPrice}` : '✨ New Meetup · Free';
  }

  // Construct OG image URL
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || SITE_ORIGIN;
  const ogUrl = new URL(`${baseUrl}/api/og`);
  ogUrl.searchParams.set('title', event.title);
  ogUrl.searchParams.set('community', communityName);
  ogUrl.searchParams.set('type', 'event');
  ogUrl.searchParams.set('date', event.date ? `${formatEventDate(event.date)}${event.time ? ` at ${event.time}` : ''}` : (event.duration || ''));
  const hasSecretLocation = String(event.description || '').includes('[Host Approval Required]');
  if (event.location && !hasSecretLocation) {
    ogUrl.searchParams.set('location', cleanLocationName(event.location));
  } else if (hasSecretLocation) {
    ogUrl.searchParams.set('location', 'Revealed on RSVP approval');
  }
  if (socialProof) ogUrl.searchParams.set('socialProof', socialProof);
  if (invitedBy) ogUrl.searchParams.set('invitedBy', invitedBy);
  const eventImg = event.image || event.communities?.image;
  if (eventImg) {
    ogUrl.searchParams.set('image', eventImg.startsWith('http') ? eventImg : `${baseUrl}${eventImg}`);
  }
  ogUrl.searchParams.set('v', '2');

  const cleanedDesc = stripExperienceMeta(event.description || '');
  const desc = cleanedDesc || `Join us for ${event.title} with ${communityName} on More Community. RSVP, view event details, and connect with your local community in real life.`;
  const canonicalUrl = getEventUrl(event, { origin: baseUrl });
  const ogTitle = invitedBy ? `${invitedBy} invited you: ${event.title}` : `${event.title} | ${communityName}`;

  return {
    title: ogTitle,
    description: desc,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      type: 'website',
      title: ogTitle,
      description: desc,
      url: canonicalUrl,
      siteName: 'More Community',
      images: [
        {
          url: ogUrl.toString(),
          width: 1200,
          height: 630,
          type: 'image/jpeg',
          alt: event.title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description: desc,
      images: [ogUrl.toString()],
    },
  };
}

export default async function EventServerPage({ params }) {
  // In Next.js 15, params is a Promise
  const resolvedParams = await params;
  const { id } = resolvedParams;
  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || SITE_ORIGIN).replace(/\/$/, '');

  let jsonLd = null;
  try {
    const dbEvent = await loadEventWithTimeout(id);
    if (dbEvent) {
      let goingCount = 0;
      if (dbEvent.max_capacity) {
        try {
          const rsvpCountRes = await Promise.race([
            supabase
              .from('event_rsvps')
              .select('id', { count: 'exact', head: true })
              .eq('event_id', dbEvent.id)
              .in('status', ['going', 'checked_in']),
            new Promise((resolve) => setTimeout(() => resolve(null), 1200)),
          ]);
          goingCount = rsvpCountRes?.count || 0;
        } catch {}
      }
      jsonLd = buildEventJsonLd(dbEvent, baseUrl, goingCount);
    }
  } catch {}

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
          }}
        />
      )}
      <EventClient id={id} />
    </>
  );
}
