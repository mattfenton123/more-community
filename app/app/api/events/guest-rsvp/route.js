import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendTicketConfirmationEmail, sendWalkInFollowUpEmail } from '../../../../src/lib/emailService';
import { getCommunityPrimarySponsor } from '../../../../src/lib/sponsorEmailLookup';
import { formatShareLocation } from '../../../../src/lib/location';
import { getDefaultAvatar } from '../../../../src/lib/avatar';
import { findExistingUserByEmail } from '../../../../src/lib/guestDedupe';
import { checkPersistentRateLimit } from '../../../../src/lib/rateLimit';
import { logAiDiscoveryEvent } from '../../../../src/lib/aiAttribution';
import { isPlatformAdminEmail } from '../../../../src/lib/adminAuth';
import { computeWaiverVersion, DEFAULT_CLUB_WAIVER_TEXT } from '../../../../src/lib/communityExtras';

function isValidServiceRoleKey(key, url) {
  if (!key) return false;
  if (key.startsWith('sb_secret_')) return true;
  try {
    const parts = key.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
    if (payload.ref) {
      const urlHost = new URL(url).hostname;
      if (!urlHost.includes(payload.ref)) return false;
    }
    return payload.role === 'service_role';
  } catch {
    return false;
  }
}

function getDbClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';
  const rawService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const hasServiceRole = isValidServiceRoleKey(rawService, url);
  const key = hasServiceRole ? rawService : anonKey;
  return {
    db: createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } }),
    hasServiceRole,
  };
}

async function isEventLeaderOrAdmin(db, authUser, event) {
  if (!authUser?.id || !event) return false;
  if (isPlatformAdminEmail(authUser.email)) return true;
  if (event.host_id && event.host_id === authUser.id) return true;

  const commIds = [
    event.community_id,
    ...(Array.isArray(event.cohost_community_ids) ? event.cohost_community_ids : []),
  ].filter(Boolean);

  if (commIds.length === 0) return false;

  const [{ data: comms }, { data: mems }] = await Promise.all([
    db.from('communities').select('id, leader_id').in('id', commIds),
    db
      .from('community_memberships')
      .select('role')
      .eq('user_id', authUser.id)
      .in('community_id', commIds),
  ]);

  if ((comms || []).some((c) => c.leader_id === authUser.id)) return true;
  if ((mems || []).some((m) => m.role === 'Leader' || m.role === 'Co-Leader')) return true;
  return false;
}

export async function POST(request) {
  try {
    const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
      || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
      || request.headers.get('x-real-ip')
      || 'anon';
    const rate = await checkPersistentRateLimit(`guest_rsvp_${ip}`, 12, 60000);
    if (!rate.success) {
      return NextResponse.json({ error: 'Too many requests. Please wait a minute and try again.' }, { status: 429 });
    }

    const body = await request.json();
    const {
      eventId,
      name,
      email,
      guestName,
      guestEmail,
      answer,
      isWalkIn = false,
      checkInNow = false,
      paymentMethod = 'free', // 'free' | 'cash_paid' | 'cash_pending' | 'card'
      cashAmount = 0,
      waiverAccepted = false,
      photoOptOut = false,
      waiverRecordedBy = 'self_qr',
      aiReferralSource = null,
      emergencyContactName = '',
      emergencyContactPhone = '',
    } = body || {};

    if (!eventId || !name || !email) {
      return NextResponse.json({ error: 'Event, name, and email are required.' }, { status: 400 });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanName = String(name).trim().slice(0, 120);
    if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'Please enter a valid name and email address.' }, { status: 400 });
    }

    const { db, hasServiceRole } = getDbClient();

    // 1. Fetch Event + Community details
    const { data: event, error: eventErr } = await db
      .from('events')
      .select('*, communities(id, name, image, visibility, is_private, is_banned, external_links)')
      .eq('id', eventId)
      .maybeSingle();

    if (eventErr || !event) {
      return NextResponse.json({ error: 'Event not found.' }, { status: 404 });
    }

    // Check optional Bearer token for leader walk-in / check-in operations
    let authUser = null;
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (token) {
      const { data: userData } = await db.auth.getUser(token);
      if (userData?.user) authUser = userData.user;
    }
    const isLeaderCaller = await isEventLeaderOrAdmin(db, authUser, event);

    // Require leader/admin authentication for recording paid cash or leader-mode walk-ins.
    // Self-service Door QR walk-ins (?walkin=1, waiverRecordedBy === 'self_qr') are allowed for guests
    // on public events (never cash_paid) and still go through all eligibility, capacity, ICE & waiver checks.
    const isSelfQrWalkIn = Boolean(
      isWalkIn && waiverRecordedBy === 'self_qr' && paymentMethod !== 'cash_paid'
    );
    const wantsPrivilegedWalkIn = Boolean(
      paymentMethod === 'cash_paid' || ((isWalkIn || checkInNow) && !isSelfQrWalkIn)
    );
    if (wantsPrivilegedWalkIn && !isLeaderCaller) {
      return NextResponse.json(
        { error: 'Leader authentication is required to record walk-ins or check attendees in.' },
        { status: 403 }
      );
    }
    if (isSelfQrWalkIn && !isLeaderCaller && !waiverAccepted) {
      return NextResponse.json(
        { error: 'Please accept the safety & participation waiver before checking in at the door.' },
        { status: 400 }
      );
    }

    const cleanEcName = String(emergencyContactName || '').trim().slice(0, 120);
    const cleanEcPhone = String(emergencyContactPhone || '').trim().slice(0, 40);
    const requiresEmergencyContact = Boolean(
      event.require_emergency_contact || (event.description && event.description.includes('[Emergency Contact Required]'))
    );
    if (requiresEmergencyContact && !isLeaderCaller) {
      if (!cleanEcName || cleanEcPhone.replace(/[^0-9+]/g, '').length < 6) {
        return NextResponse.json(
          { error: 'Please provide an emergency contact name and valid phone number for this event.' },
          { status: 400 }
        );
      }
    }

    // Enforce event/community eligibility for public self-service guest RSVPs
    const comm = event.communities;
    const commLinks = Array.isArray(comm?.external_links) ? comm.external_links : [];
    const commSettings = commLinks.find((i) => i && i.__type === 'community_settings') || {};
    const clubEnabledModules = Array.isArray(commSettings.enabled_modules) ? commSettings.enabled_modules : [];
    const clubRequiresWaiver = Boolean(commSettings.require_waiver || clubEnabledModules.includes('waiver'));
    const clubWaiverText = String(commSettings.waiver_text || '').trim() || DEFAULT_CLUB_WAIVER_TEXT;

    if (!isLeaderCaller) {
      if (clubRequiresWaiver && !waiverAccepted) {
        return NextResponse.json(
          { error: 'Please accept this club\'s participation waiver before reserving your spot.' },
          { status: 400 }
        );
      }
      if (event.status && event.status !== 'published') {
        return NextResponse.json({ error: 'RSVPs are closed for this event.' }, { status: 400 });
      }
      if (comm?.is_banned) {
        return NextResponse.json({ error: 'This community is currently unavailable.' }, { status: 403 });
      }
      if (comm && (comm.visibility === 'private' || comm.visibility === 'invite-only' || comm.is_private)) {
        return NextResponse.json(
          { error: 'This event belongs to a private community. Please sign in and join the group first.' },
          { status: 403 }
        );
      }
      if (Number(event.ticket_price || 0) > 0 && !(isSelfQrWalkIn && paymentMethod === 'cash_pending')) {
        return NextResponse.json(
          { error: 'Please sign in to purchase a ticket for this paid event.' },
          { status: 400 }
        );
      }
      if (event.description && event.description.includes('[Host Approval Required]')) {
        return NextResponse.json(
          { error: 'This event requires host approval. Please sign in to request a spot.' },
          { status: 400 }
        );
      }
      if (event.max_capacity && Number(event.max_capacity) > 0) {
        const { count: currentGoingCount } = await db
          .from('event_rsvps')
          .select('user_id', { count: 'exact', head: true })
          .eq('event_id', eventId)
          .in('status', ['going', 'checked_in']);
        const neededSeats = guestName || guestEmail ? 2 : 1;
        if ((currentGoingCount || 0) + neededSeats > Number(event.max_capacity)) {
          return NextResponse.json(
            { error: 'This event is currently full. Sign in to join the waitlist.' },
            { status: 409 }
          );
        }
      }
    }

    const waiverAcceptedAt = waiverAccepted ? new Date().toISOString() : null;
    const isCashPayment =
      (isLeaderCaller && (paymentMethod === 'cash_paid' || paymentMethod === 'cash_pending')) ||
      (isSelfQrWalkIn && paymentMethod === 'cash_pending' && Number(event.ticket_price || 0) > 0);
    const numericCash = Number(cashAmount) || Number(event.ticket_price) || 0;
    const paymentSummary =
      isLeaderCaller && paymentMethod === 'cash_paid'
        ? `Cash Paid (£${numericCash})`
        : isCashPayment && paymentMethod === 'cash_pending'
          ? `Cash Due at Door (£${numericCash})`
          : 'Free / Complimentary';

    // 2. Reuse existing profile for leaders, or only reuse existing guest_ profiles for unauthenticated callers
    const existingMatch = await findExistingUserByEmail(db, cleanEmail, hasServiceRole);
    const matchedRegisteredMember = Boolean(existingMatch?.id && !String(existingMatch.id).startsWith('guest_'));

    // Prevent unauthenticated callers from mutating or enumerating an existing registered member's account
    if (matchedRegisteredMember && !isLeaderCaller) {
      return NextResponse.json(
        { error: 'An account with this email already exists. Please sign in to RSVP.' },
        { status: 409 }
      );
    }

    const guestId = existingMatch?.id || `guest_${crypto.randomUUID()}`;
    const sourceTag = isWalkIn && isLeaderCaller ? 'walk_in' : 'guest_rsvp';
    const guestMeta = {
      source: sourceTag,
      event_id: eventId,
      opt_in: true,
      ...(isWalkIn && isLeaderCaller ? { payment_method: paymentMethod, cash_amount: isCashPayment ? numericCash : 0 } : {}),
      ...(waiverAcceptedAt ? { waiver_accepted_at: waiverAcceptedAt, waiver_recorded_by: waiverRecordedBy } : {}),
      ...(answer ? { answer: String(answer).trim().slice(0, 500) } : {}),
    };

    if (!existingMatch) {
      const userPayload = {
        id: guestId,
        name: cleanName,
        role: 'Guest',
        bio: '',
        joined: `Joined ${new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}`,
        avatar: getDefaultAvatar(cleanName),
        interests: [`__profile_meta:${JSON.stringify(guestMeta)}`],
        onboarded: true,
        location: formatShareLocation(event.location, '').split(',')[0].trim()
      };

      const { error: userErr } = await db.from('users').insert(userPayload);
      if (userErr) {
        console.error('[GuestRSVP] Error creating user record:', userErr.message);
        return NextResponse.json(
          { error: 'Could not register attendee profile. Please try again.' },
          { status: 500 }
        );
      } else if (hasServiceRole) {
        const { error: idxErr } = await db.rpc('register_guest_email', {
          p_user_id: guestId,
          p_email: cleanEmail,
        });
        if (idxErr) {
          console.warn('[GuestRSVP] Email index registration warning:', idxErr.message);
        }
      }
    }

    // 3. Insert or update RSVP in public.event_rsvps
    // Self-QR door check-in sets checked_in=true only within ±24h of event date so future links can't pre-check-in.
    let isNearEventDay = false;
    if (event.date) {
      const evTs = Date.parse(`${event.date}T12:00:00Z`);
      if (!Number.isNaN(evTs)) {
        isNearEventDay = Math.abs(Date.now() - evTs) <= 36 * 60 * 60 * 1000;
      }
    }
    const shouldCheckIn = Boolean(
      (isLeaderCaller && (checkInNow || isWalkIn)) ||
        (isSelfQrWalkIn && checkInNow && isNearEventDay)
    );
    const resolvedTicketType = isCashPayment ? 'cash_on_arrival' : 'free';
    const rsvpAnswerNote = [
      answer ? String(answer).trim().slice(0, 500) : '',
      isLeaderCaller && isWalkIn && paymentMethod === 'cash_paid' ? `Cash Paid (£${numericCash})` : '',
      isCashPayment && paymentMethod === 'cash_pending' ? `Cash Pending (£${numericCash})` : '',
      waiverAcceptedAt ? 'Waiver Confirmed' : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const { data: existingRsvp } = await db
      .from('event_rsvps')
      .select('id, checked_in')
      .eq('event_id', eventId)
      .eq('user_id', guestId)
      .maybeSingle();

    const alreadyRegistered = Boolean(existingRsvp);

    if (existingRsvp) {
      if (shouldCheckIn && !existingRsvp.checked_in) {
        await db.from('event_rsvps').update({ checked_in: true }).eq('id', existingRsvp.id);
      }
    } else {
      const rsvpPayload = {
        event_id: eventId,
        user_id: guestId,
        status: 'going',
        checked_in: shouldCheckIn,
        ticket_type: resolvedTicketType,
        ...(guestName ? { guest_name: String(guestName).trim().slice(0, 120) } : {}),
        ...(rsvpAnswerNote ? { answer: rsvpAnswerNote } : {}),
      };

      let { error: rsvpErr } = await db.from('event_rsvps').insert(rsvpPayload);
      if (rsvpErr && (rsvpErr.code === '42703' || rsvpErr.code === 'PGRST204' || rsvpErr.message?.includes('column'))) {
        const retry = await db.from('event_rsvps').insert({
          event_id: eventId,
          user_id: guestId,
          status: 'going',
          checked_in: shouldCheckIn,
        });
        rsvpErr = retry.error;
        if (rsvpErr) {
          const retryMinimal = await db.from('event_rsvps').insert({
            event_id: eventId,
            user_id: guestId,
            status: 'going',
          });
          rsvpErr = retryMinimal.error;
        }
      }
      if (rsvpErr) {
        console.error('[GuestRSVP] Error creating RSVP record:', rsvpErr.message);
        return NextResponse.json(
          { error: 'Could not save your RSVP right now. Please try again.' },
          { status: 500 }
        );
      }
    }

    // 3b. Save emergency contact privately in RLS-protected table if provided
    if (cleanEcName && cleanEcPhone) {
      try {
        await db.from('event_rsvp_emergency_contacts').upsert(
          {
            event_id: eventId,
            user_id: guestId,
            contact_name: cleanEcName,
            contact_phone: cleanEcPhone,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'event_id,user_id' }
        );
      } catch (ecErr) {
        console.warn('[GuestRSVP] Could not save emergency contact:', ecErr?.message || ecErr);
      }
    }

    // 3c. Log signed club digital waiver into RLS-protected community_waiver_signatures table
    if (waiverAcceptedAt && event?.community_id && hasServiceRole) {
      try {
        await db.from('community_waiver_signatures').upsert(
          {
            community_id: event.community_id,
            user_id: guestId,
            name: cleanName,
            typed_name: cleanName,
            photo_opt_out: Boolean(photoOptOut),
            waiver_version: computeWaiverVersion(clubWaiverText),
            signed_at: waiverAcceptedAt,
          },
          { onConflict: 'community_id,user_id' }
        );
      } catch (waiverErr) {
        console.warn('[GuestRSVP] Could not record waiver signature:', waiverErr?.message || waiverErr);
      }
    }

    // 4. Handle +1 Guest if provided
    let plusOneData = null;
    if (guestName || guestEmail) {
      plusOneData = {
        name: guestName ? String(guestName).trim().slice(0, 120) : 'Guest',
        email: guestEmail ? String(guestEmail).trim().toLowerCase() : ''
      };

      if (plusOneData.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(plusOneData.email)) {
        const existingPlusOne = await findExistingUserByEmail(db, plusOneData.email, hasServiceRole);
        if (!existingPlusOne) {
          const plusOneId = `guest_${crypto.randomUUID()}`;
          const plusOneMeta = {
            source: 'plus_one_guest',
            event_id: eventId,
            opt_in: true,
          };
          const { error: plusOneErr } = await db.from('users').insert({
            id: plusOneId,
            name: plusOneData.name,
            role: 'Guest',
            bio: '',
            joined: `Joined ${new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}`,
            avatar: getDefaultAvatar(plusOneData.name),
            interests: [`__profile_meta:${JSON.stringify(plusOneMeta)}`]
          });
          if (!plusOneErr && hasServiceRole) {
            try {
              const { error: plusOneIdxErr } = await db.rpc('register_guest_email', {
                p_user_id: plusOneId,
                p_email: plusOneData.email,
              });
              if (plusOneIdxErr) {
                console.warn('[GuestRSVP] +1 email index warning:', plusOneIdxErr.message);
              }
            } catch (plusOneRpcErr) {
              console.warn('[GuestRSVP] +1 email index exception:', plusOneRpcErr?.message || plusOneRpcErr);
            }
          }
        }

        // Load optional leader-customised RSVP host note for this community
        let rsvpCustomNote = null;
        if (event?.community_id) {
          try {
            const { data: emailCfgRow } = await db
              .from('community_email_settings')
              .select('config')
              .eq('community_id', event.community_id)
              .maybeSingle();
            const rawCfg = emailCfgRow?.config || {};
            if (typeof rawCfg.rsvpNoteBody === 'string' && rawCfg.rsvpNoteBody.trim()) {
              rsvpCustomNote = {
                title: rawCfg.rsvpNoteTitle || 'A Note From Your Host',
                body: rawCfg.rsvpNoteBody.trim(),
              };
            }
          } catch {}
        }

        try {
          const primarySponsor = event?.community_id
            ? await getCommunityPrimarySponsor(db, event.community_id)
            : null;
          await sendTicketConfirmationEmail({
            to: plusOneData.email,
            name: plusOneData.name,
            event,
            community: event.communities,
            isGuest: true,
            customNote: rsvpCustomNote,
            sponsor: primarySponsor,
          });
        } catch (emailErr) {
          console.error('[GuestRSVP] +1 confirmation email error:', emailErr?.message || emailErr);
        }
      }
    }

    // 5. Send Email Ticket or Walk-In Receipt + Club Invite
    try {
      if (isWalkIn && isLeaderCaller) {
        await sendWalkInFollowUpEmail({
          to: cleanEmail,
          name: cleanName,
          event,
          community: event.communities,
          paymentSummary,
          waiverAcceptedAt,
          isAfterglow: false,
        });
      } else {
        let rsvpCustomNote = null;
        if (event?.community_id) {
          try {
            const { data: emailCfgRow } = await db
              .from('community_email_settings')
              .select('config')
              .eq('community_id', event.community_id)
              .maybeSingle();
            const rawCfg = emailCfgRow?.config || {};
            if (typeof rawCfg.rsvpNoteBody === 'string' && rawCfg.rsvpNoteBody.trim()) {
              rsvpCustomNote = {
                title: rawCfg.rsvpNoteTitle || 'A Note From Your Host',
                body: rawCfg.rsvpNoteBody.trim(),
              };
            }
          } catch {}
        }
        const primarySponsor = event?.community_id
          ? await getCommunityPrimarySponsor(db, event.community_id)
          : null;
        await sendTicketConfirmationEmail({
          to: cleanEmail,
          name: cleanName,
          event,
          community: event.communities,
          isGuest: true,
          plusOne: plusOneData,
          customNote: rsvpCustomNote,
          sponsor: primarySponsor,
        });
      }
    } catch (emailErr) {
      console.error('[GuestRSVP] Confirmation email error:', emailErr?.message || emailErr);
    }

    const ticketNumber = `${isWalkIn && isLeaderCaller ? 'WLK' : 'TKT'}-${guestId.slice(-6).toUpperCase()}`;

    if (aiReferralSource && typeof aiReferralSource === 'string') {
      logAiDiscoveryEvent({
        eventType: 'ai_rsvp_confirmed',
        toolName: 'prepare_rsvp',
        eventId: event.id,
        communityId: event.community_id || null,
        source: aiReferralSource.replace(/[^a-z0-9_-]/gi, '').slice(0, 32) || 'ai_assistant',
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      ...(isLeaderCaller ? { guestId, alreadyRegistered } : {}),
      ticketNumber,
      attendeeName: cleanName,
      attendeeEmail: cleanEmail,
      isWalkIn: Boolean(isWalkIn && isLeaderCaller),
      checkedIn: shouldCheckIn,
      paymentSummary,
      waiverAcceptedAt,
      event: {
        id: event.id,
        title: event.title,
        date: event.date,
        time: event.time,
        location: formatShareLocation(event.location, '')
      }
    });
  } catch (err) {
    console.error('[GuestRSVP] Server error:', err);
    return NextResponse.json({ error: 'Could not complete RSVP. Please try again.' }, { status: 500 });
  }
}
