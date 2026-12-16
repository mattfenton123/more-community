import { getInitials } from './avatar';
import { cleanLocationName } from './location';
import { sanitizeUserBio } from './profileSanitize';

/**
 * Resolves a clear, unambiguous full display name and disambiguation cues
 * for event registration / check-in lists so leaders can instantly tell
 * attendees apart even when multiple people share the same initials or first name.
 */
export function resolveAttendeeFullName(userObj, rsvp) {
  const candidates = [
    userObj?.name,
    userObj?.full_name,
    rsvp?.userName,
    rsvp?.user_name,
    rsvp?.attendeeName,
  ];
  for (const raw of candidates) {
    const cleaned = String(raw || '').trim();
    if (cleaned) return cleaned;
  }
  if (rsvp?.guestName && String(rsvp.guestName).trim()) {
    return `${String(rsvp.guestName).trim()} (Guest)`;
  }
  return 'Community Member';
}

export function splitDisplayName(fullName = '') {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { firstName: parts[0] || '', surname: '' };
  }
  return {
    firstName: parts[0],
    surname: parts.slice(1).join(' '),
  };
}

/**
 * Enriches an array of attendee objects (each having `userId`, `name`, optional `userObj`, `guestName`)
 * with duplicate-initials / duplicate-first-name flags and a helpful subtitle disambiguator.
 */
export function annotateAttendeeDisambiguation(attendees = []) {
  const initialsCounts = new Map();
  const firstNameCounts = new Map();
  const fullNameCounts = new Map();

  for (const att of attendees) {
    const name = String(att?.name || '').trim();
    const initials = getInitials(name);
    const { firstName } = splitDisplayName(name);
    const normFirst = firstName.toLowerCase();
    const normFull = name.toLowerCase();

    if (initials) initialsCounts.set(initials, (initialsCounts.get(initials) || 0) + 1);
    if (normFirst) firstNameCounts.set(normFirst, (firstNameCounts.get(normFirst) || 0) + 1);
    if (normFull) fullNameCounts.set(normFull, (fullNameCounts.get(normFull) || 0) + 1);
  }

  return attendees.map((att) => {
    const name = String(att?.name || '').trim();
    const initials = getInitials(name);
    const { firstName, surname } = splitDisplayName(name);
    const normFirst = firstName.toLowerCase();
    const normFull = name.toLowerCase();

    const hasDuplicateInitials = Boolean(initials && (initialsCounts.get(initials) || 0) > 1);
    const hasDuplicateFirstName = Boolean(normFirst && (firstNameCounts.get(normFirst) || 0) > 1);
    const hasDuplicateFullName = Boolean(normFull && (fullNameCounts.get(normFull) || 0) > 1);
    const isGuestAccount = String(att?.userId || '').startsWith('guest_');

    const userObj = att?.userObj || null;
    const rawLocation = cleanLocationName(userObj?.location || '');
    const shortLocation = rawLocation ? rawLocation.split(',')[0].trim() : '';
    const cleanBio = hasDuplicateFullName ? sanitizeUserBio(userObj?.bio || '') : '';

    const detailParts = [];
    if (isGuestAccount) detailParts.push('Guest RSVP');
    if (shortLocation && (hasDuplicateInitials || hasDuplicateFirstName || hasDuplicateFullName)) {
      detailParts.push(shortLocation);
    }
    if (cleanBio) {
      detailParts.push(cleanBio.slice(0, 42) + (cleanBio.length > 42 ? '…' : ''));
    }

    return {
      ...att,
      initials,
      firstName,
      surname,
      isGuestAccount,
      hasDuplicateInitials,
      hasDuplicateFirstName,
      hasDuplicateFullName,
      disambiguationNote: detailParts.join(' · '),
    };
  });
}
