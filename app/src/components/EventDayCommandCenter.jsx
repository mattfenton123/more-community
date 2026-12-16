"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import {
  Broadcast as Radio,
  UserCheck,
  Check,
  Bell,
  Camera,
  QrCode,
  MagnifyingGlass as Search,
  Users,
  MapPin,
  Clock,
  ArrowSquareOut as ExternalLink,
  X,
  NavigationArrow as Navigation,
  Sparkle as Sparkles,
  PaperPlaneRight as Send,
  Copy,
  CurrencyGbp as PoundSterling,
  Phone,
  FirstAidKit as HeartPulse,
} from '@phosphor-icons/react';
import { supabase } from '../lib/supabaseClient';
import { useAppContext } from '../context/AppContext';
import { useToast } from './Toast';
import LiveArrivalRadar from './LiveArrivalRadar';
import LivePlanChangeModal from './LivePlanChangeModal';
import {
  pingPendingAttendeesAction,
  wrapUpEventPhotosAction,
  getEventEmergencyContactsAction,
} from '../lib/actions';
import { resolveUserAvatar } from '../lib/avatar';
import {
  resolveAttendeeFullName,
  annotateAttendeeDisambiguation,
} from '../lib/attendeeDisplay';
import { cleanLocationName } from '../lib/location';
import { getEventPath, SITE_ORIGIN } from '../lib/eventLinks';
import { isEventToday, isEventUpcoming, isEventPast, parseEventDateTime, getEventCommGuards } from '../lib/calendar';
import {
  isCheckedInRsvp,
  isCommunityFirstTimer,
  getEventCheckInCode,
  formatArrivalBeaconComment,
} from '../lib/inPersonGraph';

function formatPeerDistance(distanceMeters) {
  if (!Number.isFinite(distanceMeters)) return '';
  if (distanceMeters <= 150) return 'At the pin';
  if (distanceMeters < 1000) return `${Math.round(distanceMeters / 10) * 10}m`;
  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

export default function EventDayCommandCenter({
  community,
  communityEvents = [],
  onOpenRollCall,
  onDuplicateEvent,
  onOpenFinance,
  onCreateEvent,
}) {
  const router = useRouter();
  const {
    user,
    users = [],
    events = [],
    eventRsvps = {},
    eventComments = {},
    communityMemberships = {},
    checkInMember,
    addEventComment,
    sendEventReminder,
    refreshData,
    theme,
  } = useAppContext();
  const { toast } = useToast();
  const isLight = theme === 'light';

  // Sort relevant events: today's events first, then soonest upcoming, then most recent past
  const selectableEvents = useMemo(() => {
    const active = (communityEvents || []).filter(
      (e) => e.status !== 'cancelled' && e.status !== 'proposed'
    );
    const upcoming = active
      .filter((e) => isEventUpcoming(e))
      .sort((a, b) => {
        const aToday = isEventToday(a) ? 0 : 1;
        const bToday = isEventToday(b) ? 0 : 1;
        if (aToday !== bToday) return aToday - bToday;
        return (
          (parseEventDateTime(a.date, a.time)?.getTime() || 0) -
          (parseEventDateTime(b.date, b.time)?.getTime() || 0)
        );
      });
    if (upcoming.length > 0) return upcoming;
    return active
      .sort(
        (a, b) =>
          (parseEventDateTime(b.date, b.time)?.getTime() || 0) -
          (parseEventDateTime(a.date, a.time)?.getTime() || 0)
      )
      .slice(0, 5);
  }, [communityEvents]);

  const [selectedEventId, setSelectedEventId] = useState(
    () => selectableEvents[0]?.id || null
  );
  const [livePeers, setLivePeers] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'pending' | 'on_the_way' | 'present' | 'first_timers'
  const [helperIds, setHelperIds] = useState([]);
  const [isPingingPending, setIsPingingPending] = useState(false);
  const [isWrappingUp, setIsWrappingUp] = useState(false);
  const [showFullscreenQR, setShowFullscreenQR] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [showBeaconBar, setShowBeaconBar] = useState(false);
  const [beaconText, setBeaconText] = useState('');
  const [attachBeaconGps, setAttachBeaconGps] = useState(true);
  const [isSendingBeacon, setIsSendingBeacon] = useState(false);
  const [showPlanChangeModal, setShowPlanChangeModal] = useState(false);
  const [emergencyContactsMap, setEmergencyContactsMap] = useState({});

  // Keep selectedEventId synced when switching communities
  useEffect(() => {
    if (!selectableEvents.some((e) => e.id === selectedEventId)) {
      setSelectedEventId(selectableEvents[0]?.id || null);
      setLivePeers({});
    }
  }, [selectableEvents, selectedEventId]);

  const selectedEvent = useMemo(
    () => selectableEvents.find((e) => e.id === selectedEventId) || selectableEvents[0] || null,
    [selectableEvents, selectedEventId]
  );

  const commGuards = useMemo(
    () => getEventCommGuards(selectedEvent),
    [selectedEvent]
  );

  // Load persisted helper tags for this event (shared with RollCallModal)
  useEffect(() => {
    if (typeof window === 'undefined' || !selectedEvent?.id) {
      setHelperIds([]);
      return;
    }
    try {
      const saved = localStorage.getItem(`more_event_helpers_${selectedEvent.id}`);
      const parsed = saved ? JSON.parse(saved) : [];
      setHelperIds(Array.isArray(parsed) ? parsed : []);
    } catch {
      setHelperIds([]);
    }
  }, [selectedEvent?.id]);

  // Load leader-only emergency contacts privately for the selected event
  useEffect(() => {
    if (!selectedEvent?.id) {
      setEmergencyContactsMap({});
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token || cancelled) return;
        const res = await getEventEmergencyContactsAction(selectedEvent.id, session.access_token);
        if (!cancelled && res?.contacts) {
          setEmergencyContactsMap(res.contacts);
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedEvent?.id]);

  // Generate fullscreen Check-In QR when opened
  useEffect(() => {
    if (!showFullscreenQR || !selectedEvent?.id) return;
    let cancelled = false;
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : SITE_ORIGIN;
    const walkInUrl = `${origin}${getEventPath(selectedEvent, events)}?walkin=1`;
    QRCode.toDataURL(walkInUrl, {
      width: 340,
      margin: 2,
      color: { dark: '#111111', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showFullscreenQR, selectedEvent, events]);

  // Build enriched attendee rows with live ETA/distance from LiveArrivalRadar
  const attendees = useMemo(() => {
    if (!selectedEvent?.id) return [];
    const rsvps = (eventRsvps?.[selectedEvent.id] || []).filter(
      (r) => r.status !== 'declined'
    );
    const commMembers = communityMemberships?.[selectedEvent.communityId] || [];

    const enriched = rsvps
      .map((r) => {
        const uid = r.userId || r.user_id;
        const memberObj = (users || []).find((u) => u.id === uid);
        const name = resolveAttendeeFullName(memberObj, r);
        const avatar = resolveUserAvatar(memberObj || { name }, name);
        const checkedIn = isCheckedInRsvp(r);
        const peer = livePeers?.[uid] || null;
        const isFirstTimer = isCommunityFirstTimer(
          uid,
          selectedEvent.communityId,
          selectedEvent.id,
          events,
          eventRsvps
        );
        const membership = commMembers.find((m) => (m.user_id || m.userId) === uid);
        const isBuddy = Boolean(
          memberObj?.willingToBuddy ||
            memberObj?.willing_to_buddy ||
            membership?.willing_to_buddy
        );

        return {
          ...r,
          userId: uid,
          userObj: memberObj || null,
          name,
          avatar,
          checkedIn,
          peer,
          isFirstTimer,
          isBuddy,
        };
      })
      .sort((a, b) => {
        // 1. On the way (not checked in, live radar active) — closest first
        const aOnWay = !a.checkedIn && Boolean(a.peer);
        const bOnWay = !b.checkedIn && Boolean(b.peer);
        if (aOnWay !== bOnWay) return aOnWay ? -1 : 1;
        if (aOnWay && bOnWay) {
          return (a.peer?.distanceMeters ?? 99999) - (b.peer?.distanceMeters ?? 99999);
        }
        // 2. Pending before checked in
        if (a.checkedIn !== b.checkedIn) return a.checkedIn ? 1 : -1;
        // 3. First-timers prioritized among pending
        if (a.isFirstTimer !== b.isFirstTimer) return a.isFirstTimer ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    return annotateAttendeeDisambiguation(enriched);
  }, [selectedEvent, eventRsvps, users, events, communityMemberships, livePeers]);

  const totalCount = attendees.length;
  const checkedInCount = attendees.filter((a) => a.checkedIn).length;
  const pendingCount = totalCount - checkedInCount;
  const onTheWayCount = attendees.filter((a) => !a.checkedIn && Boolean(a.peer)).length;
  const firstTimerCount = attendees.filter((a) => a.isFirstTimer).length;
  const firstTimers = attendees.filter((a) => a.isFirstTimer);
  const percentCheckedIn = totalCount > 0 ? Math.round((checkedInCount / totalCount) * 100) : 0;

  // Identify "Quiet Regulars": members who attended past events in this community,
  // haven't attended in 30+ days, and aren't RSVPed for the selected event
  const quietRegulars = useMemo(() => {
    if (!selectedEvent?.communityId) return [];
    const currentRsvpIds = new Set(attendees.map((a) => a.userId).filter(Boolean));
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const pastCommEvents = (events || []).filter(
      (e) =>
        e.communityId === selectedEvent.communityId &&
        e.id !== selectedEvent.id &&
        e.status !== 'cancelled' &&
        isEventPast(e)
    );

    const lastSeenByUser = new Map();
    const countByUser = new Map();
    for (const ev of pastCommEvents) {
      const evTs = parseEventDateTime(ev.date, ev.time)?.getTime() || 0;
      const rsvps = eventRsvps?.[ev.id] || [];
      for (const r of rsvps) {
        if (r.status === 'declined' || r.status === 'waitlist') continue;
        const uid = r.userId || r.user_id;
        if (!uid || uid === user?.id) continue;
        countByUser.set(uid, (countByUser.get(uid) || 0) + 1);
        const prevTs = lastSeenByUser.get(uid) || 0;
        if (evTs > prevTs) lastSeenByUser.set(uid, evTs);
      }
    }

    const quiet = [];
    for (const [uid, lastTs] of lastSeenByUser.entries()) {
      if (currentRsvpIds.has(uid)) continue;
      if (lastTs > 0 && lastTs < thirtyDaysAgo) {
        const uObj = (users || []).find((u) => u.id === uid);
        if (!uObj) continue;
        const daysAway = Math.floor((Date.now() - lastTs) / (24 * 60 * 60 * 1000));
        quiet.push({
          userId: uid,
          name: uObj.name || 'Member',
          avatar: resolveUserAvatar(uObj, uObj.name || 'Member'),
          pastCount: countByUser.get(uid) || 1,
          daysAway,
        });
      }
    }
    return quiet.sort((a, b) => b.pastCount - a.pastCount).slice(0, 4);
  }, [selectedEvent, attendees, events, eventRsvps, users, user?.id]);

  const filteredAttendees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attendees.filter((a) => {
      if (statusFilter === 'pending' && a.checkedIn) return false;
      if (statusFilter === 'present' && !a.checkedIn) return false;
      if (statusFilter === 'on_the_way' && (a.checkedIn || !a.peer)) return false;
      if (statusFilter === 'first_timers' && !a.isFirstTimer) return false;
      if (q && !a.name.toLowerCase().includes(q) && !(a.guestName || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [attendees, statusFilter, searchQuery]);

  const toggleHelper = (memberId, memberName) => {
    if (!selectedEvent?.id || !memberId) return;
    setHelperIds((prev) => {
      const exists = prev.includes(memberId);
      const next = exists ? prev.filter((id) => id !== memberId) : [...prev, memberId];
      try {
        localStorage.setItem(`more_event_helpers_${selectedEvent.id}`, JSON.stringify(next));
      } catch {}
      toast.info(
        exists ? 'Helper tag removed' : `🤝 ${memberName.split(' ')[0]} tagged as Helper`,
        exists ? 'Removed from today’s helper list.' : 'Great for door greeters, table hosts, or back markers.'
      );
      return next;
    });
  };

  const handleToggleCheckIn = async (att) => {
    if (!selectedEvent?.id || typeof checkInMember !== 'function') return;
    const nextState = !att.checkedIn;
    try {
      await checkInMember(selectedEvent.id, att.userId, nextState);
      toast.success(
        nextState ? `Checked in ${att.name} ✓` : `Unchecked ${att.name}`,
        nextState ? 'Marked as Present on the live register.' : 'Moved back to Pending.'
      );
    } catch (err) {
      toast.error('Check-in update failed', err?.message || 'Please try again.');
    }
  };

  const handlePingPending = async () => {
    if (!selectedEvent?.id || isPingingPending) return;
    if (!commGuards.canNudgeNotHereYet) {
      toast.info('Not available yet', commGuards.nudgeNotHereYetReason || 'Available on the day of the event.');
      return;
    }
    setIsPingingPending(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await pingPendingAttendeesAction(selectedEvent.id, session?.access_token);
      if (res?.error) {
        toast.error('Could not ping pending attendees', res.error);
      } else if (res?.count === 0) {
        toast.info('Everyone is checked in!', 'No pending attendees left to nudge.');
      } else {
        toast.success(
          `Nudged ${res.count} pending attendee${res.count === 1 ? '' : 's'}! 🔔`,
          'Only people who haven’t checked in yet were pinged.'
        );
      }
    } catch (err) {
      toast.error('Ping failed', err?.message || 'Please try again.');
    } finally {
      setIsPingingPending(false);
    }
  };

  const handleWrapUpPhotos = async () => {
    if (!selectedEvent?.id || isWrappingUp) return;
    if (!commGuards.canAskForPhotos) {
      toast.info('Opens on event day', commGuards.askForPhotosReason || 'You can ask for photos starting on the day of the event.');
      return;
    }
    setIsWrappingUp(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await wrapUpEventPhotosAction(selectedEvent.id, session?.access_token);
      if (res?.error) {
        toast.error('Could not send photo album invite', res.error);
      } else {
        toast.success(
          'Photo album invite sent! 📸',
          `Notified ${res.count} attendee${res.count === 1 ? '' : 's'} to drop their snaps into the Afterglow album.`
        );
      }
    } catch (err) {
      toast.error('Wrap-up failed', err?.message || 'Please try again.');
    } finally {
      setIsWrappingUp(false);
    }
  };

  if (!selectedEvent) {
    return (
      <div
        style={{
          padding: '36px 24px',
          borderRadius: '18px',
          background: 'var(--surface-card)',
          border: '1px solid var(--hairline-border)',
          textAlign: 'center',
        }}
      >
        <Radio size={32} color="var(--brand-accent)" style={{ marginBottom: '10px', opacity: 0.85 }} />
        <h3 style={{ margin: '0 0 6px', fontSize: '1.1rem', color: 'var(--ink-primary)' }}>
          No upcoming events scheduled yet
        </h3>
        <p style={{ margin: '0 0 18px', fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
          Once you schedule an event for {community?.name || 'this community'}, your live Event Day cockpit (registration list, arrival ETAs, QR card, and pending pings) will appear here.
        </p>
        {typeof onCreateEvent === 'function' && (
          <button
            type="button"
            onClick={onCreateEvent}
            className="btn btn-primary interactive-press"
            style={{ padding: '10px 18px', borderRadius: '12px', fontWeight: 700, fontSize: '0.86rem' }}
          >
            + Schedule an Event
          </button>
        )}
      </div>
    );
  }

  const isLiveToday = isEventToday(selectedEvent);
  const isFinished = isEventPast(selectedEvent);
  const eventPhotoCount = Array.isArray(selectedEvent.galleryImages) ? selectedEvent.galleryImages.length : 0;
  const isPaidEvent = Number(selectedEvent.ticketPrice ?? selectedEvent.ticket_price ?? 0) > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Post-Event Wrap-Up 4-Step Loop (shown once the meetup has finished) */}
      {isFinished && (
        <div
          style={{
            padding: '16px 18px',
            borderRadius: '18px',
            background: 'linear-gradient(135deg, rgba(235, 87, 56, 0.1) 0%, rgba(16, 185, 129, 0.08) 100%)',
            border: '1.5px solid rgba(235, 87, 56, 0.34)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#EB5738' }}>
                ✨ Post-Event Wrap-Up
              </div>
              <div style={{ fontSize: '0.98rem', fontWeight: 800, color: 'var(--ink-primary)', marginTop: '2px' }}>
                Keep the momentum going after {selectedEvent.title}
              </div>
            </div>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
              {checkedInCount} checked in · {eventPhotoCount} photo{eventPhotoCount === 1 ? '' : 's'}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px' }}>
            <button
              type="button"
              onClick={() => router.push(`${getEventPath(selectedEvent, events)}#afterglow`)}
              className="interactive-press"
              style={{
                padding: '10px 12px',
                borderRadius: '12px',
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border-strong)',
                color: 'var(--ink-primary)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              <Camera size={14} color="#EB5738" /> 1. Add Photos ({eventPhotoCount})
            </button>

            <button
              type="button"
              disabled={isWrappingUp || totalCount === 0 || !commGuards.canAskForPhotos}
              onClick={handleWrapUpPhotos}
              title={!commGuards.canAskForPhotos ? commGuards.askForPhotosReason : 'Invite attendees to upload photos & leave a review'}
              className="interactive-press"
              style={{
                padding: '10px 12px',
                borderRadius: '12px',
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border-strong)',
                color: 'var(--ink-primary)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: isWrappingUp || totalCount === 0 || !commGuards.canAskForPhotos ? 'not-allowed' : 'pointer',
                opacity: totalCount === 0 || !commGuards.canAskForPhotos ? 0.48 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              <Bell size={14} color="#f59e0b" /> 2. {isWrappingUp ? 'Sending...' : !commGuards.canAskForPhotos ? 'Ask for Photos (Event Day)' : 'Ask for Photos'}
            </button>

            {typeof onDuplicateEvent === 'function' && (
              <button
                type="button"
                onClick={() => onDuplicateEvent(selectedEvent)}
                className="interactive-press"
                style={{
                  padding: '10px 12px',
                  borderRadius: '12px',
                  background: '#16a34a',
                  border: 'none',
                  color: '#FFFFFF',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Copy size={14} /> 3. Duplicate Next Date
              </button>
            )}

            {isPaidEvent && typeof onOpenFinance === 'function' ? (
              <button
                type="button"
                onClick={onOpenFinance}
                className="interactive-press"
                style={{
                  padding: '10px 12px',
                  borderRadius: '12px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <PoundSterling size={14} color="#10b981" /> 4. Check Cash &amp; Payouts
              </button>
            ) : (
              <button
                type="button"
                disabled={!commGuards.canPostRecap}
                onClick={() => router.push(`/community/${community?.id || selectedEvent.communityId}`)}
                title={!commGuards.canPostRecap ? commGuards.postRecapReason : 'Share a recap in your community feed'}
                className="interactive-press"
                style={{
                  padding: '10px 12px',
                  borderRadius: '12px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: !commGuards.canPostRecap ? 'not-allowed' : 'pointer',
                  opacity: !commGuards.canPostRecap ? 0.48 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Sparkles size={14} color="#EB5738" /> 4. Post Event Recap
              </button>
            )}
          </div>
        </div>
      )}
      {/* Event Switcher Pills (if more than 1 upcoming event) */}
      {selectableEvents.length > 1 && (
        <div
          className="no-scrollbar"
          style={{
            display: 'flex',
            gap: '8px',
            overflowX: 'auto',
            paddingBottom: '4px',
          }}
        >
          {selectableEvents.map((ev) => {
            const active = ev.id === selectedEvent.id;
            const evToday = isEventToday(ev);
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => setSelectedEventId(ev.id)}
                className="interactive-press"
                style={{
                  padding: '8px 14px',
                  borderRadius: '999px',
                  border: active
                    ? '1.5px solid var(--brand-accent)'
                    : '1px solid var(--hairline-border-strong)',
                  background: active ? 'rgba(235, 87, 56, 0.14)' : 'var(--surface-card)',
                  color: active ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  flexShrink: 0,
                }}
              >
                {evToday && (
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      background: '#10b981',
                      boxShadow: '0 0 0 3px rgba(16, 185, 129, 0.25)',
                    }}
                  />
                )}
                <span>{ev.title}</span>
                <span style={{ opacity: 0.72, fontWeight: 600 }}>· {ev.date}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Event Day Hero Status & 1-Tap Action Cockpit */}
      <div
        style={{
          padding: '18px',
          borderRadius: '18px',
          background: 'var(--surface-card)',
          border: isLiveToday
            ? '1.5px solid rgba(16, 185, 129, 0.45)'
            : '1px solid var(--hairline-border)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  padding: '3px 9px',
                  borderRadius: '999px',
                  background: isLiveToday ? 'rgba(16, 185, 129, 0.16)' : 'rgba(235, 87, 56, 0.14)',
                  color: isLiveToday ? '#10b981' : '#EB5738',
                }}
              >
                {isLiveToday ? '● Live Event Day' : 'Next Upcoming Event'}
              </span>
              {onTheWayCount > 0 && (
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    padding: '3px 9px',
                    borderRadius: '999px',
                    background: 'rgba(16, 185, 129, 0.14)',
                    color: '#10b981',
                  }}
                >
                  🟢 {onTheWayCount} on the way
                </span>
              )}
              {firstTimerCount > 0 && (
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    padding: '3px 9px',
                    borderRadius: '999px',
                    background: 'rgba(217, 119, 6, 0.15)',
                    color: '#D97706',
                  }}
                >
                  🌱 {firstTimerCount} first-timer{firstTimerCount === 1 ? '' : 's'}
                </span>
              )}
            </div>
            <h2 style={{ margin: '0 0 4px', fontSize: '1.2rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
              {selectedEvent.title}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Clock size={13} /> {selectedEvent.date} · {selectedEvent.time || 'TBC'}
              </span>
              {selectedEvent.location && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <MapPin size={13} /> {cleanLocationName(selectedEvent.location)}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => router.push(getEventPath(selectedEvent, events))}
            className="btn btn-outline interactive-press"
            style={{
              padding: '7px 12px',
              borderRadius: '10px',
              fontSize: '0.76rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              flexShrink: 0,
            }}
          >
            Event Page <ExternalLink size={13} />
          </button>
        </div>

        {/* Live Headcount Progress Bar */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', fontSize: '0.82rem', fontWeight: 700 }}>
            <span style={{ color: 'var(--ink-primary)' }}>
              Checked In: <span style={{ color: '#10b981' }}>{checkedInCount}</span> / {totalCount} ({percentCheckedIn}%)
            </span>
            <span style={{ color: pendingCount > 0 ? '#f59e0b' : '#10b981', fontSize: '0.76rem' }}>
              {pendingCount > 0 ? `${pendingCount} pending` : totalCount > 0 ? 'All present! 🎉' : 'No RSVPs yet'}
            </span>
          </div>
          <div style={{ height: '7px', borderRadius: '99px', background: isLight ? 'rgba(28,25,21,0.1)' : 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${percentCheckedIn}%`,
                background: 'linear-gradient(90deg, #10b981, #34d399)',
                borderRadius: '99px',
                transition: 'width 0.3s ease',
              }}
            />
          </div>
        </div>

        {/* 1-Tap Leader Action Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(148px, 1fr))',
            gap: '8px',
          }}
        >
          <button
            type="button"
            onClick={() => setShowFullscreenQR(true)}
            className="interactive-press"
            style={{
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'rgba(235, 87, 56, 0.14)',
              border: '1px solid rgba(235, 87, 56, 0.36)',
              color: '#EB5738',
              fontSize: '0.78rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <QrCode size={15} /> Door Check-In QR
          </button>

          <button
            type="button"
            disabled={isPingingPending || pendingCount === 0 || !commGuards.canNudgeNotHereYet}
            onClick={handlePingPending}
            title={!commGuards.canNudgeNotHereYet ? commGuards.nudgeNotHereYetReason : 'Send a gentle reminder to people who have not checked in yet'}
            className="interactive-press"
            style={{
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'rgba(245, 158, 11, 0.13)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              color: '#f59e0b',
              fontSize: '0.78rem',
              fontWeight: 800,
              cursor: isPingingPending || pendingCount === 0 || !commGuards.canNudgeNotHereYet ? 'not-allowed' : 'pointer',
              opacity: pendingCount === 0 || !commGuards.canNudgeNotHereYet ? 0.48 : 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '2px',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Bell size={15} /> {isPingingPending ? 'Sending...' : `Nudge Not Here Yet (${pendingCount})`}
            </span>
            {!commGuards.canNudgeNotHereYet && commGuards.nudgeNotHereYetReason && (
              <span style={{ fontSize: '0.66rem', fontWeight: 600, opacity: 0.9 }}>
                {commGuards.nudgeNotHereYetReason}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => typeof onOpenRollCall === 'function' && onOpenRollCall(selectedEvent)}
            className="interactive-press"
            style={{
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'rgba(16, 185, 129, 0.13)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              color: '#10b981',
              fontSize: '0.78rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <UserCheck size={15} /> Registration &amp; Walk-Ins
          </button>

          <button
            type="button"
            disabled={!commGuards.canShareExactSpot}
            onClick={() => setShowBeaconBar((v) => !v)}
            title={!commGuards.canShareExactSpot ? commGuards.shareExactSpotReason : 'Pin your exact meeting spot and notify attendees'}
            className="interactive-press"
            style={{
              padding: '10px 12px',
              borderRadius: '12px',
              background: showBeaconBar && commGuards.canShareExactSpot ? '#EB5738' : 'rgba(235, 87, 56, 0.1)',
              border: '1px solid rgba(235, 87, 56, 0.36)',
              color: showBeaconBar && commGuards.canShareExactSpot ? '#FFFFFF' : '#EB5738',
              fontSize: '0.78rem',
              fontWeight: 800,
              cursor: !commGuards.canShareExactSpot ? 'not-allowed' : 'pointer',
              opacity: !commGuards.canShareExactSpot ? 0.48 : 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '2px',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Radio size={15} /> Share Exact Spot
            </span>
            {!commGuards.canShareExactSpot && commGuards.shareExactSpotReason && (
              <span style={{ fontSize: '0.66rem', fontWeight: 600, opacity: 0.9 }}>
                {commGuards.shareExactSpotReason}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowPlanChangeModal(true)}
            className="interactive-press"
            style={{
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.18), rgba(234, 88, 12, 0.14))',
              border: '1.5px solid rgba(245, 158, 11, 0.45)',
              color: '#f59e0b',
              fontSize: '0.78rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <Send size={15} /> Quick Plan Change
          </button>

          <button
            type="button"
            disabled={isWrappingUp || totalCount === 0 || !commGuards.canAskForPhotos}
            onClick={handleWrapUpPhotos}
            title={!commGuards.canAskForPhotos ? commGuards.askForPhotosReason : 'Ask attendees to share photos and rate the event'}
            className="interactive-press"
            style={{
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
              fontSize: '0.78rem',
              fontWeight: 800,
              cursor: isWrappingUp || totalCount === 0 || !commGuards.canAskForPhotos ? 'not-allowed' : 'pointer',
              opacity: totalCount === 0 || !commGuards.canAskForPhotos ? 0.48 : 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '2px',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Camera size={15} /> {isWrappingUp ? 'Sending...' : 'Ask for Photos & Reviews'}
            </span>
            {!commGuards.canAskForPhotos && commGuards.askForPhotosReason && (
              <span style={{ fontSize: '0.66rem', fontWeight: 600, color: 'var(--ink-muted)' }}>
                {commGuards.askForPhotosReason}
              </span>
            )}
          </button>
        </div>

        {commGuards.isBeforeEventDay && (
          <div
            style={{
              padding: '9px 12px',
              borderRadius: '11px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
              fontSize: '0.74rem',
              color: 'var(--ink-secondary)',
              lineHeight: 1.4,
            }}
          >
            📅 <strong>Pre-event safeguard active:</strong> Event-day pings (Share Exact Spot, Nudge Not Here Yet, and Ask for Photos) stay locked until event day so nobody is accidentally messaged early.
          </div>
        )}

        {/* Inline 1-Tap "We're Here" Arrival Beacon Composer */}
        {showBeaconBar && commGuards.canShareExactSpot && (
          <div
            style={{
              padding: '12px',
              borderRadius: '12px',
              background: isLight ? '#FFF7F4' : 'rgba(235, 87, 56, 0.08)',
              border: '1px solid rgba(235, 87, 56, 0.28)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#EB5738' }}>
              📍 Share Exact Spot (pins on Event Page + alerts attendees)
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                value={beaconText}
                onChange={(e) => setBeaconText(e.target.value)}
                placeholder="e.g. Back table by the window — wearing a green jacket!"
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: '10px',
                  border: '1px solid rgba(235, 87, 56, 0.32)',
                  background: isLight ? '#FFFFFF' : 'rgba(0,0,0,0.28)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.82rem',
                  outline: 'none',
                }}
              />
              <button
                type="button"
                disabled={isSendingBeacon || !beaconText.trim()}
                onClick={async () => {
                  const msg = beaconText.trim();
                  if (!msg || !selectedEvent?.id) return;
                  setIsSendingBeacon(true);
                  try {
                    let liveCoords = null;
                    if (attachBeaconGps && typeof navigator !== 'undefined' && navigator.geolocation) {
                      liveCoords = await new Promise((resolve) => {
                        navigator.geolocation.getCurrentPosition(
                          (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
                          () => resolve(null),
                          { enableHighAccuracy: true, timeout: 4500, maximumAge: 30000 }
                        );
                      });
                    }
                    if (typeof addEventComment === 'function') {
                      await addEventComment(selectedEvent.id, formatArrivalBeaconComment(msg, liveCoords));
                    }
                    if (typeof sendEventReminder === 'function') {
                      await sendEventReminder(selectedEvent.id, `📍 We're Here: ${msg}`);
                    }
                    toast.success(
                      'Arrival Beacon Sent! 📍',
                      liveCoords
                        ? 'Live GPS pin + message sent to attendees.'
                        : 'Pinned to the Event Page and sent to attendees.'
                    );
                    setBeaconText('');
                    setShowBeaconBar(false);
                  } catch (err) {
                    toast.error('Could not send beacon', err?.message || 'Please try again.');
                  } finally {
                    setIsSendingBeacon(false);
                  }
                }}
                className="btn btn-primary interactive-press"
                style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: '#FFFFFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  opacity: isSendingBeacon || !beaconText.trim() ? 0.55 : 1,
                }}
              >
                <Send size={13} /> {isSendingBeacon ? 'Sending...' : 'Send'}
              </button>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: 'var(--ink-secondary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={attachBeaconGps}
                onChange={(e) => setAttachBeaconGps(e.target.checked)}
                style={{ accentColor: '#EB5738' }}
              />
              <span>Attach my live GPS pin right where I&apos;m standing</span>
            </label>
          </div>
        )}
      </div>

      {/* Pre-Event Host Brief: First-Timers + Quiet Regulars (High-Signal, Zero-Admin) */}
      {!isFinished && (firstTimers.length > 0 || quietRegulars.length > 0) && (
        <div
          style={{
            padding: '14px 16px',
            borderRadius: '16px',
            background: isLight ? 'rgba(245, 158, 11, 0.08)' : 'rgba(245, 158, 11, 0.07)',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#f59e0b' }}>
            ✨ Host Brief — People to Look Out For
          </div>

          {firstTimers.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '0.84rem', color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                <strong>🌱 {firstTimers.length} first-timer{firstTimers.length === 1 ? '' : 's'} coming:</strong>{' '}
                {firstTimers.slice(0, 4).map((f) => (f.hasDuplicateFirstName || f.hasDuplicateInitials ? f.name : (f.firstName || f.name))).join(', ')}
                {firstTimers.length > 4 ? ` +${firstTimers.length - 4} more` : ''} — say hi first!
              </div>
              <button
                type="button"
                onClick={() => setStatusFilter('first_timers')}
                style={{
                  padding: '6px 11px',
                  borderRadius: '999px',
                  border: '1px solid rgba(245, 158, 11, 0.45)',
                  background: 'transparent',
                  color: '#f59e0b',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Show First-Timers
              </button>
            </div>
          )}

          {quietRegulars.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: firstTimers.length > 0 ? '8px' : 0, borderTop: firstTimers.length > 0 ? '1px dashed rgba(245, 158, 11, 0.24)' : 'none' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                <strong>💬 Quiet regulars (30+ days since last meetup):</strong> tap to send a warm check-in DM
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {quietRegulars.map((q) => (
                  <button
                    key={q.userId}
                    type="button"
                    onClick={() => router.push(`/chat/dm/${q.userId}`)}
                    className="interactive-press"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 10px 5px 6px',
                      borderRadius: '999px',
                      border: '1px solid var(--hairline-border-strong)',
                      background: 'var(--surface-card)',
                      color: 'var(--ink-primary)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <img src={q.avatar} alt={q.name} style={{ width: '20px', height: '20px', borderRadius: '50%', objectFit: 'cover' }} />
                    <span>{q.name.split(' ')[0]}</span>
                    <span style={{ color: 'var(--ink-muted)', fontWeight: 600 }}>· {q.daysAway}d away</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Embedded Live Arrival Radar (feeds live ETA/distance into the list below) */}
      <LiveArrivalRadar
        event={selectedEvent}
        user={user}
        isGoing={true}
        isLeader={true}
        isCheckedIn={true}
        alwaysActive={true}
        eventComments={eventComments?.[selectedEvent.id] || []}
        onPeersChange={setLivePeers}
        onLeaderHoldMessage={async (msg) => {
          if (typeof addEventComment === 'function') {
            await addEventComment(selectedEvent.id, msg);
          }
        }}
      />

      {/* Inline Live Attendee Check-In & Distance List */}
      <div
        style={{
          padding: '16px',
          borderRadius: '18px',
          background: 'var(--surface-card)',
          border: '1px solid var(--hairline-border)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ fontSize: '0.94rem', fontWeight: 800, color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Users size={16} color="var(--brand-accent)" /> Live Registration
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
            Tap a person to check in · live ETAs auto-update
          </div>
        </div>

        {/* Filter Pills */}
        <div className="no-scrollbar" style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px' }}>
          {[
            { id: 'all', label: `All (${totalCount})` },
            { id: 'pending', label: `Pending (${pendingCount})` },
            { id: 'on_the_way', label: `🟢 On the Way (${onTheWayCount})` },
            { id: 'present', label: `✓ Present (${checkedInCount})` },
            ...(firstTimerCount > 0 ? [{ id: 'first_timers', label: `🌱 First-Timers (${firstTimerCount})` }] : []),
          ].map((pill) => {
            const active = statusFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className="interactive-press"
                style={{
                  padding: '6px 11px',
                  borderRadius: '999px',
                  border: active
                    ? '1px solid var(--brand-accent)'
                    : '1px solid var(--hairline-border-strong)',
                  background: active ? 'var(--brand-accent)' : 'var(--surface-elevated)',
                  color: active ? '#FFFFFF' : 'var(--ink-secondary)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div style={{ position: 'relative' }}>
          <Search
            size={15}
            color="var(--ink-muted)"
            style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search attendee name..."
            style={{
              width: '100%',
              padding: '9px 12px 9px 34px',
              borderRadius: '10px',
              border: '1px solid var(--hairline-border-strong)',
              background: 'var(--surface-elevated)',
              color: 'var(--ink-primary)',
              fontSize: '0.84rem',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Attendee Rows */}
        {filteredAttendees.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--ink-muted)', fontSize: '0.84rem' }}>
            {totalCount === 0
              ? 'No RSVPs yet for this event. Share the event link or add walk-ins on the day.'
              : 'No attendees match this filter.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {filteredAttendees.map((att) => {
              const isHelper = helperIds.includes(att.userId);
              const peer = att.peer;
              const price = Number(selectedEvent?.ticketPrice ?? selectedEvent?.ticket_price ?? 0);
              const isPaid =
                att.paymentStatus === 'paid' ||
                att.payment_status === 'paid' ||
                att.ticketType === 'paid' ||
                att.ticket_type === 'paid';
              return (
                <div
                  key={att.userId}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    padding: '12px 13px',
                    borderRadius: '14px',
                    background: att.checkedIn
                      ? isLight
                        ? '#f0fdf4'
                        : 'rgba(16, 185, 129, 0.08)'
                      : peer
                        ? isLight
                          ? '#eff6ff'
                          : 'rgba(59, 130, 246, 0.08)'
                        : 'var(--surface-elevated)',
                    border: att.checkedIn
                      ? '1px solid rgba(16, 185, 129, 0.34)'
                      : peer
                        ? '1px solid rgba(59, 130, 246, 0.34)'
                        : '1px solid var(--hairline-border)',
                  }}
                >
                  {/* Top Row: Full Unobstructed Name + Check-In Button */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                      <img
                        src={att.avatar}
                        alt={att.name}
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '50%',
                          objectFit: 'cover',
                          flexShrink: 0,
                          border: peer && !att.checkedIn ? '2px solid #10b981' : '1px solid var(--hairline-border)',
                        }}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: '0.95rem',
                            fontWeight: 800,
                            color: 'var(--ink-primary)',
                            lineHeight: 1.25,
                            whiteSpace: 'normal',
                            overflowWrap: 'anywhere',
                          }}
                        >
                          {att.surname && (att.hasDuplicateInitials || att.hasDuplicateFirstName) ? (
                            <>
                              <span>{att.firstName} </span>
                              <span
                                style={{
                                  color: 'var(--brand-accent)',
                                  textDecoration: 'underline',
                                  textDecorationColor: 'rgba(235, 87, 56, 0.35)',
                                  textUnderlineOffset: '2px',
                                }}
                              >
                                {att.surname}
                              </span>
                            </>
                          ) : (
                            att.name
                          )}
                        </div>
                        <div style={{ marginTop: '2px', fontSize: '0.73rem', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          {att.checkedIn ? (
                            <span style={{ color: '#10b981', fontWeight: 700 }}>✓ Checked in</span>
                          ) : peer ? (
                            <span style={{ color: '#10b981', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Navigation size={11} />
                              {peer.etaMins === 0
                                ? 'Here at the pin!'
                                : `${peer.etaMins >= 60 ? `~${Math.floor(peer.etaMins / 60)}h ${peer.etaMins % 60}m` : `~${peer.etaMins} min`}${peer.distanceMeters ? ` (${formatPeerDistance(peer.distanceMeters)})` : ''}`}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--ink-muted)' }}>Pending arrival</span>
                          )}
                          {(att.disambiguationNote || att.hasDuplicateInitials) && (
                            <span style={{ color: 'var(--ink-muted)', fontWeight: 600 }}>
                              · {att.disambiguationNote || `Shared initials (${att.initials})`}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleCheckIn(att)}
                      className="interactive-press"
                      style={{
                        padding: '8px 13px',
                        minHeight: '38px',
                        borderRadius: '999px',
                        border: att.checkedIn ? 'none' : '1px solid rgba(235, 87, 56, 0.4)',
                        background: att.checkedIn ? '#10b981' : 'rgba(235, 87, 56, 0.14)',
                        color: att.checkedIn ? '#FFFFFF' : '#EB5738',
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        flexShrink: 0,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {att.checkedIn ? (
                        <>
                          <Check size={14} strokeWidth={3} /> Present
                        </>
                      ) : (
                        <>
                          <UserCheck size={14} /> Check In
                        </>
                      )}
                    </button>
                  </div>

                  {/* Secondary Badges & Helper Row */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap', paddingLeft: '50px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                      {att.isFirstTimer && (
                        <span style={{ fontSize: '0.66rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(217, 119, 6, 0.16)', color: '#D97706', fontWeight: 800 }}>
                          🌱 First-Timer
                        </span>
                      )}
                      {isHelper && (
                        <span style={{ fontSize: '0.66rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(139, 92, 246, 0.16)', color: '#8b5cf6', fontWeight: 800 }}>
                          🤝 Helper
                        </span>
                      )}
                      {price > 0 && (
                        isPaid ? (
                          <span style={{ fontSize: '0.66rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.16)', color: '#10b981', fontWeight: 800 }}>
                            ✓ Paid
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.66rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.16)', color: '#f59e0b', fontWeight: 800 }}>
                            Cash £{price}
                          </span>
                        )
                      )}
                      {att.guestName && (
                        <span style={{ fontSize: '0.66rem', padding: '2px 7px', borderRadius: '6px', background: 'rgba(56, 189, 248, 0.18)', color: '#0284c7', fontWeight: 700 }}>
                          +1 {att.guestName}
                        </span>
                      )}
                      {emergencyContactsMap?.[att.userId] ? (
                        <a
                          href={`tel:${String(emergencyContactsMap[att.userId].contactPhone).replace(/[^0-9+]/g, '')}`}
                          onClick={(e) => e.stopPropagation()}
                          title={`Emergency contact for ${att.name} — tap to call`}
                          style={{
                            fontSize: '0.66rem',
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: 'rgba(220, 38, 38, 0.12)',
                            border: '1px solid rgba(220, 38, 38, 0.34)',
                            color: isLight ? '#b91c1c' : '#fca5a5',
                            fontWeight: 800,
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Phone size={11} weight="bold" /> ICE: {emergencyContactsMap[att.userId].contactName} ({emergencyContactsMap[att.userId].contactPhone})
                        </a>
                      ) : Boolean(selectedEvent?.requireEmergencyContact || selectedEvent?.require_emergency_contact || selectedEvent?.description?.includes('[Emergency Contact Required]')) ? (
                        <span style={{ fontSize: '0.65rem', padding: '2px 7px', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.14)', color: '#d97706', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <HeartPulse size={11} /> No ICE on file
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleHelper(att.userId, att.name)}
                      title={isHelper ? 'Remove Helper tag' : 'Tag as today’s Helper'}
                      className="interactive-press"
                      style={{
                        padding: '3px 8px',
                        borderRadius: '8px',
                        border: isHelper
                          ? '1px solid rgba(139, 92, 246, 0.45)'
                          : '1px solid var(--hairline-border)',
                        background: isHelper ? 'rgba(139, 92, 246, 0.14)' : 'transparent',
                        color: isHelper ? '#8b5cf6' : 'var(--ink-muted)',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      🤝 {isHelper ? 'Helper' : 'Tag Helper'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Fullscreen High-Contrast Check-In QR + 4-Digit PIN Modal */}
      {showFullscreenQR && (
        <div
          onClick={() => setShowFullscreenQR(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1200,
            background: '#FFFFFF',
            color: '#111111',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            textAlign: 'center',
          }}
        >
          <button
            type="button"
            onClick={() => setShowFullscreenQR(false)}
            aria-label="Close Check-In QR"
            style={{
              position: 'absolute',
              top: '20px',
              right: '20px',
              width: '44px',
              height: '44px',
              borderRadius: '50%',
              background: '#F1F5F9',
              border: '1px solid #CBD5E1',
              color: '#0F172A',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={22} />
          </button>

          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '380px',
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '16px',
            }}
          >
            <div style={{ fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#EB5738' }}>
              Scan to Check In or Join
            </div>
            <h2 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 900, color: '#0F172A', lineHeight: 1.2 }}>
              {selectedEvent.title}
            </h2>
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Event Check-In QR Code"
                style={{
                  width: '270px',
                  height: '270px',
                  borderRadius: '18px',
                  border: '2px solid #E2E8F0',
                  padding: '8px',
                  background: '#FFFFFF',
                }}
              />
            ) : (
              <div style={{ width: '270px', height: '270px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748B', fontWeight: 700 }}>
                Generating QR…
              </div>
            )}
            <div
              style={{
                width: '100%',
                padding: '14px 18px',
                borderRadius: '16px',
                background: '#F8FAFC',
                border: '1.5px solid #E2E8F0',
              }}
            >
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Or enter 4-Digit Check-In PIN
              </div>
              <div style={{ fontSize: '2.2rem', fontWeight: 900, letterSpacing: '0.28em', color: '#0F172A', marginTop: '4px' }}>
                {getEventCheckInCode(selectedEvent)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowFullscreenQR(false)}
              style={{
                marginTop: '4px',
                padding: '12px 28px',
                borderRadius: '999px',
                background: '#0F172A',
                color: '#FFFFFF',
                border: 'none',
                fontWeight: 800,
                fontSize: '0.9rem',
                cursor: 'pointer',
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}
      {/* Universal Quick Plan Change & Live Host Update Modal */}
      <LivePlanChangeModal
        isOpen={showPlanChangeModal}
        onClose={() => setShowPlanChangeModal(false)}
        event={selectedEvent}
        attendeeCount={totalCount}
        toast={toast}
        onSuccess={() => {
          if (typeof refreshData === 'function') refreshData();
        }}
      />
    </div>
  );
}
