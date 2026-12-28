"use client";
import { useState, useMemo, useEffect, useId } from 'react';
import dynamic from 'next/dynamic';
import QRCode from 'qrcode';
import {
  UserCheck,
  UserPlus,
  Check,
  MagnifyingGlass as Search,
  X,
  Users,
  ArrowsClockwise as RefreshCw,
  WifiSlash as WifiOff,
  Sparkle as Sparkles,
  Broadcast as Radio,
  PaperPlaneRight as Send,
  QrCode,
  ShieldCheck,
  Money as Banknote,
  MapPin,
  Hash,
  Bell,
  Camera,
  Wrench,
  FirstAidKit as HeartPulse,
  Phone,
} from '@phosphor-icons/react';
import BaseModal from './ui/BaseModal';
import InfoExplainer from './InfoExplainer';
import { useAppContext } from '../context/AppContext';
import { supabase } from '../lib/supabaseClient';
import {
  pingPendingAttendeesAction,
  wrapUpEventPhotosAction,
  getEventEmergencyContactsAction,
} from '../lib/actions';
import { useToast } from './Toast';
import { resolveUserAvatar } from '../lib/avatar';
import {
  resolveAttendeeFullName,
  annotateAttendeeDisambiguation,
} from '../lib/attendeeDisplay';
import { getEventPath, SITE_ORIGIN } from '../lib/eventLinks';
import { getEventCommGuards } from '../lib/calendar';
import {
  isCommunityFirstTimer,
  formatArrivalBeaconComment,
  getEventCheckInCode,
} from '../lib/inPersonGraph';
import { hasCommunityModule, getUserWaiverStatus } from '../lib/communityExtras';

const QRScanner = dynamic(() => import('./QRScanner'), { ssr: false });

export default function RollCallModal({ event, onClose }) {
  const {
    user,
    users,
    communities = [],
    events,
    eventRsvps,
    communityMemberships,
    checkInMember,
    flushOfflineCheckinQueue,
    addEventComment,
    sendEventReminder,
    refreshData,
    theme,
  } = useAppContext();
  const { toast } = useToast();
  const titleId = useId();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMode, setActiveMode] = useState('registered'); // 'registered' | 'walkin' | 'tools'
  const [showFirstTimersOnly, setShowFirstTimersOnly] = useState(false);
  const [showBeaconComposer, setShowBeaconComposer] = useState(false);
  const [beaconText, setBeaconText] = useState('');
  const [attachBeaconGps, setAttachBeaconGps] = useState(true);
  const [isSendingBeacon, setIsSendingBeacon] = useState(false);
  const [showWalkInQR, setShowWalkInQR] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [walkInQrUrl, setWalkInQrUrl] = useState('');
  const [guestWalkInName, setGuestWalkInName] = useState('');
  const [guestWalkInEmail, setGuestWalkInEmail] = useState('');
  const [guestWalkInIceName, setGuestWalkInIceName] = useState('');
  const [guestWalkInIcePhone, setGuestWalkInIcePhone] = useState('');
  const [guestPaymentMethod, setGuestPaymentMethod] = useState('cash_paid');
  const [guestWaiverConfirmed, setGuestWaiverConfirmed] = useState(true);
  const [isSubmittingWalkInGuest, setIsSubmittingWalkInGuest] = useState(false);
  const [emergencyContactsMap, setEmergencyContactsMap] = useState({});
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [queuedCount, setQueuedCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isPingingPending, setIsPingingPending] = useState(false);
  const [isWrappingUp, setIsWrappingUp] = useState(false);
  const [helperIds, setHelperIds] = useState([]);
  const isLight = theme === 'light';

  useEffect(() => {
    if (typeof window === 'undefined' || !event?.id) return;
    try {
      const saved = localStorage.getItem(`more_event_helpers_${event.id}`);
      const parsed = saved ? JSON.parse(saved) : [];
      setHelperIds(Array.isArray(parsed) ? parsed : []);
    } catch {
      setHelperIds([]);
    }
  }, [event?.id]);

  // Fetch leader-only emergency contacts (ICE) privately for this event
  const loadEmergencyContacts = async (targetEventId) => {
    if (!targetEventId) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await getEventEmergencyContactsAction(targetEventId, session.access_token);
      if (res?.contacts) setEmergencyContactsMap(res.contacts);
    } catch {}
  };

  useEffect(() => {
    if (!event?.id) {
      setEmergencyContactsMap({});
      return;
    }
    loadEmergencyContacts(event.id);
  }, [event?.id]);

  const toggleEventHelper = (memberId, memberName) => {
    if (!event?.id || !memberId) return;
    setHelperIds((prev) => {
      const exists = prev.includes(memberId);
      const next = exists ? prev.filter((id) => id !== memberId) : [...prev, memberId];
      try {
        localStorage.setItem(`more_event_helpers_${event.id}`, JSON.stringify(next));
      } catch {}
      toast.info(
        exists ? 'Helper tag removed' : `🤝 ${memberName.split(' ')[0]} tagged as Helper`,
        exists
          ? 'Removed from today’s helper list.'
          : 'Great for door greeters, table hosts, or back markers.'
      );
      return next;
    });
  };

  const commGuards = useMemo(() => getEventCommGuards(event), [event]);
  const eventCommunity = useMemo(
    () => (communities || []).find((c) => c.id === event?.communityId) || null,
    [communities, event?.communityId]
  );
  const clubRequiresWaiver = hasCommunityModule(eventCommunity, 'waiver');

  const handlePingPending = async () => {
    if (!event?.id || isPingingPending) return;
    if (!commGuards.canNudgeNotHereYet) {
      toast.info('Not available yet', commGuards.nudgeNotHereYetReason || 'Opens on the day of the event.');
      return;
    }
    setIsPingingPending(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await pingPendingAttendeesAction(event.id, session?.access_token);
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
    if (!event?.id || isWrappingUp) return;
    if (!commGuards.canAskForPhotos) {
      toast.info('Opens on event day', commGuards.askForPhotosReason || 'You can ask attendees for photos starting on the day of the event.');
      return;
    }
    setIsWrappingUp(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await wrapUpEventPhotosAction(event.id, session?.access_token);
      if (res?.error) {
        toast.error('Could not send photo album invite', res.error);
      } else {
        toast.success(
          `Photo album invite sent! 📸`,
          `Notified ${res.count} attendee${res.count === 1 ? '' : 's'} to drop their snaps into the Afterglow album.`
        );
      }
    } catch (err) {
      toast.error('Wrap-up failed', err?.message || 'Please try again.');
    } finally {
      setIsWrappingUp(false);
    }
  };

  const refreshQueueCount = () => {
    if (typeof window === 'undefined') return;
    try {
      const rawCheckins = localStorage.getItem('more_offline_checkin_queue');
      const checkinQueue = rawCheckins ? JSON.parse(rawCheckins) : [];
      const rawWalkIns = localStorage.getItem('more_offline_walkin_guest_queue');
      const walkInQueue = rawWalkIns ? JSON.parse(rawWalkIns) : [];
      const count =
        (Array.isArray(checkinQueue) ? checkinQueue.length : 0) +
        (Array.isArray(walkInQueue) ? walkInQueue.length : 0);
      setQueuedCount(count);
    } catch {
      setQueuedCount(0);
    }
  };

  useEffect(() => {
    refreshQueueCount();
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    const handleOnline = async () => {
      setIsOffline(false);
      if (typeof flushOfflineCheckinQueue === 'function') {
        const synced = await flushOfflineCheckinQueue();
        refreshQueueCount();
        if (synced > 0) {
          toast.success(
            'Offline Check-Ins Synced! 📶',
            `Synced ${synced} trail check-in(s) to the cloud.`
          );
        }
      }
    };
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [onClose, flushOfflineCheckinQueue, toast]);

  const rawAttendees = (event?.id ? (eventRsvps?.[event.id] || []) : []).filter(
    (r) => r.status !== 'declined'
  );
  const registeredUserIds = useMemo(
    () => new Set(rawAttendees.map((r) => r.userId)),
    [rawAttendees]
  );

  // Enrich pre-registered attendees with user object + First-Timer & duplicate-initials detection
  const attendees = useMemo(() => {
    const enriched = rawAttendees
      .map((rsvp) => {
        const u = (users || []).find((x) => x.id === rsvp.userId);
        const fullName = resolveAttendeeFullName(u, rsvp);
        const isFirstTimer = Boolean(
          event?.communityId &&
            rsvp.userId &&
            isCommunityFirstTimer(rsvp.userId, event.communityId, event.id, events, eventRsvps)
        );
        const isBuddy = Boolean(
          Array.isArray(u?.vibes) &&
            u.vibes.some((v) => String(v).toLowerCase().includes('buddy'))
        );
        return {
          ...rsvp,
          userObj: u || null,
          name: fullName,
          avatar: resolveUserAvatar(u || { name: fullName }, fullName),
          isFirstTimer,
          isBuddy,
        };
      })
      .sort((a, b) => {
        if (Boolean(a.checkedIn) === Boolean(b.checkedIn)) {
          return a.name.localeCompare(b.name);
        }
        return a.checkedIn ? 1 : -1;
      });
    return annotateAttendeeDisambiguation(enriched);
  }, [rawAttendees, users, event?.communityId, event?.id, events, eventRsvps]);

  const firstTimersList = useMemo(
    () => attendees.filter((a) => a.isFirstTimer),
    [attendees]
  );
  const firstTimerCount = firstTimersList.length;
  const buddyCount = useMemo(
    () => attendees.filter((a) => a.isBuddy && !a.isFirstTimer).length,
    [attendees]
  );

  const walkInSelfUrl = useMemo(() => {
    if (!event?.id) return '';
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : SITE_ORIGIN || 'https://www.morecommunity.app';
    return `${origin}${getEventPath(event, events)}?walkin=1`;
  }, [event, events]);

  useEffect(() => {
    if (!showWalkInQR || !walkInSelfUrl) return;
    let cancelled = false;
    QRCode.toDataURL(walkInSelfUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#1C1915', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setWalkInQrUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showWalkInQR, walkInSelfUrl]);

  // Build Walk-In Roster from pre-loaded community members + all platform users (works 100% offline!)
  const walkInCandidates = useMemo(() => {
    const commIds = [
      event?.communityId,
      ...(Array.isArray(event?.collabCommunityIds)
        ? event.collabCommunityIds
        : []),
    ].filter(Boolean);

    const communityMemberIds = new Set();
    commIds.forEach((cid) => {
      (communityMemberships?.[cid] || []).forEach((m) => {
        const uid = m.userId || m.user_id;
        if (uid) communityMemberIds.add(uid);
      });
    });

    return (users || [])
      .filter((u) => u?.id && !registeredUserIds.has(u.id))
      .map((u) => ({
        userId: u.id,
        name: u.name || 'Community Member',
        avatar: resolveUserAvatar(u),
        isCommunityMember: communityMemberIds.has(u.id),
      }))
      .sort((a, b) => {
        if (a.isCommunityMember !== b.isCommunityMember) {
          return a.isCommunityMember ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
  }, [users, communityMemberships, event, registeredUserIds]);

  const filteredAttendees = useMemo(() => {
    let base = showFirstTimersOnly ? attendees.filter((a) => a.isFirstTimer) : attendees;
    if (!searchQuery.trim()) return base;
    const q = searchQuery.toLowerCase();
    return base.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        (a.guestName && a.guestName.toLowerCase().includes(q))
    );
  }, [attendees, searchQuery, showFirstTimersOnly]);

  const filteredWalkIns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      // By default show community members first (up to 40)
      const commOnly = walkInCandidates.filter((c) => c.isCommunityMember);
      return commOnly.length > 0 ? commOnly : walkInCandidates.slice(0, 40);
    }
    return walkInCandidates.filter((c) => c.name.toLowerCase().includes(q));
  }, [walkInCandidates, searchQuery]);

  const totalCount = attendees.length;
  const checkedInCount = attendees.filter((a) => a.checkedIn).length;
  const percentCheckedIn =
    totalCount > 0 ? Math.round((checkedInCount / totalCount) * 100) : 0;

  if (!event) return null;

  const handleToggleCheckIn = async (userId, currentStatus, name) => {
    try {
      await checkInMember(event.id, userId, !currentStatus);
      refreshQueueCount();
      toast.success(
        currentStatus ? 'Status updated' : 'Checked In! ✓',
        `${name} marked ${currentStatus ? 'pending' : 'present'}${isOffline ? ' (saved offline — will sync automatically)' : '.'
        }`
      );
    } catch (err) {
      toast.error('Check-in error', err.message || 'Could not update status');
    }
  };

  const handleCollectCashAndCheckIn = async (att, price) => {
    try {
      await checkInMember(event.id, att.userId, true, { collectCash: true });
      if (!isOffline && typeof refreshData === 'function') {
        await refreshData();
      }
      refreshQueueCount();
      toast.success(
        `£${price} Cash Collected & Checked In! ✓`,
        `${att.name} marked paid and present${isOffline ? ' (saved offline)' : '.'}`
      );
    } catch (err) {
      toast.error('Cash Check-In Error', err?.message || 'Could not log cash payment.');
    }
  };

  const handleWalkInCheckIn = async (candidate) => {
    try {
      await checkInMember(event.id, candidate.userId, true);
      refreshQueueCount();
      toast.success(
        'Walk-In Registered & Checked In! 🎉',
        `${candidate.name} was added to the event and marked present${isOffline ? ' (saved offline for pub sync)' : '.'
        }`
      );
    } catch (err) {
      toast.error(
        'Walk-In Check-In Error',
        err?.message || 'Could not register walk-in member.'
      );
    }
  };

  const handleCheckInAll = async () => {
    const pending = attendees.filter((a) => !a.checkedIn);
    if (pending.length === 0) return;
    for (const p of pending) {
      await checkInMember(event.id, p.userId, true);
    }
    refreshQueueCount();
    toast.success(
      'All checked in!',
      `Marked ${pending.length} attendee(s) present.`
    );
  };

  const handleManualSync = async () => {
    if (isSyncing || typeof flushOfflineCheckinQueue !== 'function') return;
    setIsSyncing(true);
    try {
      const synced = await flushOfflineCheckinQueue();
      refreshQueueCount();
      if (synced > 0) {
        toast.success(
          'Synced to Cloud! 📶',
          `Uploaded ${synced} queued check-in(s).`
        );
      } else {
        toast.info(
          'Queue Retained',
          'Still waiting for stronger signal — check-ins remain safely saved on your phone.'
        );
      }
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <BaseModal
      isOpen={Boolean(event)}
      onClose={onClose}
      size="md"
      variant="custom"
      closedby={showScanner ? 'none' : 'any'}
      ariaLabelledBy={titleId}
      dialogStyle={{ width: 'min(580px, calc(100vw - 24px))' }}
    >
      <div
        className="more-modal-card"
        style={{
          width: '100%',
          maxHeight: '92dvh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 16px 14px 20px',
            borderBottom: '1px solid var(--hairline-border)',
            background: 'var(--surface-elevated)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '10px',
            flexShrink: 0,
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                marginBottom: '4px',
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  background: 'var(--brand-secondary-soft)',
                  color: 'var(--brand-secondary)',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <UserCheck size={12} /> Registration
              </span>
              <span
                title="Share this 4-digit table/trail code if GPS is weak indoors"
                style={{
                  background: 'var(--surface-card)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--hairline-border-strong)',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
              >
                <Hash size={11} color="var(--brand-accent)" /> {getEventCheckInCode(event)}
              </span>
              {firstTimerCount > 0 && (
                <span
                  style={{
                    background: 'rgba(217, 155, 61, 0.16)',
                    color: 'var(--amber-500)',
                    border: '1px solid rgba(217, 155, 61, 0.32)',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Sparkles size={11} /> {firstTimerCount} First-Timer{firstTimerCount === 1 ? '' : 's'}
                </span>
              )}
            </div>
            <h1
              id={titleId}
              style={{
                margin: 0,
                fontSize: '1.15rem',
                fontFamily: 'var(--font-heading)',
                color: 'var(--ink-primary)',
                lineHeight: 1.25,
              }}
            >
              {event.title}
            </h1>
            <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', marginTop: '2px' }}>
              {event.date} • {event.time}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <InfoExplainer explainerKey="leader_registration" size={15} />
            <button
              type="button"
              onClick={() => setShowScanner(true)}
              className="interactive-press"
              title="Open camera to scan member QR tickets"
              aria-label="Scan member QR ticket"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '0 12px',
                minHeight: '44px',
                borderRadius: '999px',
                border: '1px solid rgba(58, 142, 118, 0.45)',
                background: 'var(--brand-secondary-soft)',
                color: 'var(--brand-secondary)',
                fontSize: '0.76rem',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <QrCode size={15} /> Scan QR
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close registration modal"
              className="more-modal-close"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Zero-Signal / Offline Queue Banner */}
        {(isOffline || queuedCount > 0) && (
          <div
            style={{
              padding: '10px 18px',
              background: isOffline
                ? 'rgba(245, 158, 11, 0.14)'
                : 'rgba(16, 185, 129, 0.14)',
              borderBottom: '1px solid rgba(245, 158, 11, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.78rem',
                fontWeight: 700,
                color: isOffline ? '#d97706' : '#10b981',
              }}
            >
              <WifiOff size={14} />
              <span>
                {isOffline
                  ? `Offline Trail Mode: Check-ins & walk-ins are saved on your phone (${queuedCount} queued) and auto-sync at the pub.`
                  : `${queuedCount} offline trail check-in(s) ready to sync.`}
              </span>
            </div>
            {!isOffline && queuedCount > 0 && (
              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncing}
                className="interactive-press"
                style={{
                  padding: '5px 10px',
                  borderRadius: '8px',
                  border: '1px solid rgba(16, 185, 129, 0.4)',
                  background: '#10b981',
                  color: '#fff',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <RefreshCw size={12} /> {isSyncing ? 'Syncing...' : 'Sync Now'}
              </button>
            )}
          </div>
        )}

        {/* Progress, 3 Crisp Mode Pills & Search Bar */}
        <div
          style={{
            padding: '12px 18px',
            background: 'var(--surface-card)',
            borderBottom: '1px solid var(--hairline-border)',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '8px',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
              Checked In:{' '}
              <span style={{ color: 'var(--brand-secondary)' }}>{checkedInCount}</span> /{' '}
              {totalCount} ({percentCheckedIn}%)
            </div>
            {checkedInCount < totalCount && totalCount > 0 && activeMode === 'registered' && (
              <button
                type="button"
                disabled={!commGuards.canCheckInAll}
                onClick={handleCheckInAll}
                title={!commGuards.canCheckInAll ? commGuards.checkInAllReason : 'Mark all confirmed attendees as checked in'}
                className="btn btn-outline interactive-press"
                style={{
                  padding: '5px 10px',
                  borderRadius: '8px',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  color: 'var(--brand-secondary)',
                  borderColor: 'rgba(58, 142, 118, 0.35)',
                  cursor: !commGuards.canCheckInAll ? 'not-allowed' : 'pointer',
                  opacity: !commGuards.canCheckInAll ? 0.45 : 1,
                }}
              >
                ✓ Check In All ({totalCount - checkedInCount})
              </button>
            )}
          </div>

          {/* Progress track */}
          <div
            style={{
              height: '6px',
              background: 'var(--surface-elevated)',
              borderRadius: '99px',
              overflow: 'hidden',
              marginBottom: '10px',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${percentCheckedIn}%`,
                background: 'linear-gradient(90deg, var(--brand-secondary), #52A88F)',
                borderRadius: '99px',
                transition: 'width 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            />
          </div>

          {/* 3 Mode Pills: Registration · Walk-In / QR · Day Tools */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '4px',
              marginBottom: activeMode !== 'tools' ? '10px' : 0,
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
              padding: '4px',
              borderRadius: '12px',
            }}
          >
            {[
              { id: 'registered', label: `Registration (${totalCount})`, icon: UserCheck },
              { id: 'walkin', label: 'Walk-In / QR', icon: UserPlus },
              { id: 'tools', label: 'Day Tools', icon: Wrench },
            ].map((pill) => {
              const Icon = pill.icon;
              const isActive = activeMode === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setActiveMode(pill.id)}
                  style={{
                    padding: '8px 4px',
                    borderRadius: '9px',
                    border: 'none',
                    fontSize: '0.71rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    background: isActive ? 'var(--surface-card)' : 'transparent',
                    color: isActive ? 'var(--ink-primary)' : 'var(--ink-muted)',
                    boxShadow: isActive ? '0 2px 6px rgba(0,0,0,0.1)' : 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    whiteSpace: 'nowrap',
                    minWidth: 0,
                    overflow: 'hidden',
                  }}
                >
                  <Icon size={13} color={isActive ? 'var(--brand-accent)' : 'currentColor'} />
                  <span>{pill.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search box (shown on Registration & Walk-In tabs) */}
          {activeMode !== 'tools' && (
            <div style={{ position: 'relative' }}>
              <Search
                size={15}
                color="var(--ink-muted)"
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                }}
              />
              <input
                type="text"
                placeholder={
                  activeMode === 'walkin'
                    ? 'Search any member to add & check in (works offline)...'
                    : 'Search attendee or type a walk-in member name...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px 10px 36px',
                  borderRadius: '10px',
                  border: '1px solid var(--hairline-border-strong)',
                  background: 'var(--surface-elevated)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.88rem',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          )}
        </div>

        {/* Scrollable Mode Body */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            padding: '12px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          {activeMode === 'tools' ? (
            /* Day Tools Mode: Arrival Beacon · Nudge Pending · Photo Wrap-Up */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* Arrival Beacon Card */}
              <div
                style={{
                  padding: '14px',
                  borderRadius: '14px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid rgba(235, 87, 56, 0.28)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--brand-accent)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Radio size={15} /> Share Exact Spot (&ldquo;We&apos;re Here&rdquo; Beacon)
                </div>
                <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                  Pins your exact table, bench, or trailhead onto the event page and alerts confirmed attendees.
                </p>
                {!commGuards.canShareExactSpot ? (
                  <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                    {commGuards.shareExactSpotReason || 'Opens on event day.'}
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="text"
                        value={beaconText}
                        onChange={(e) => setBeaconText(e.target.value)}
                        placeholder="e.g. Back garden table by the oak tree — red jacket!"
                        style={{
                          flex: 1,
                          padding: '10px 12px',
                          borderRadius: '10px',
                          border: '1px solid var(--hairline-border-strong)',
                          background: 'var(--surface-card)',
                          color: 'var(--ink-primary)',
                          fontSize: '0.85rem',
                          outline: 'none',
                        }}
                      />
                      <button
                        type="button"
                        disabled={isSendingBeacon || !beaconText.trim()}
                        onClick={async () => {
                          const msg = beaconText.trim();
                          if (!msg || !event?.id) return;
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
                              await addEventComment(event.id, formatArrivalBeaconComment(msg, liveCoords));
                            }
                            if (typeof sendEventReminder === 'function') {
                              await sendEventReminder(event.id, `📍 We're Here: ${msg}`);
                            }
                            toast.success(
                              'Arrival Beacon Sent! 📍',
                              liveCoords
                                ? 'Live GPS anchor + beacon pinned to Event Page and sent to attendees.'
                                : 'Pinned to the event page and sent to attendees.'
                            );
                            setBeaconText('');
                          } catch (err) {
                            toast.error('Could not send beacon', err?.message || 'Please try again.');
                          } finally {
                            setIsSendingBeacon(false);
                          }
                        }}
                        className="btn btn-primary interactive-press"
                        style={{
                          padding: '10px 14px',
                          borderRadius: '10px',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          color: '#FFFFFF',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          opacity: isSendingBeacon || !beaconText.trim() ? 0.55 : 1,
                        }}
                      >
                        <Send size={13} /> {isSendingBeacon ? 'Sending...' : 'Ping Group'}
                      </button>
                    </div>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', color: 'var(--ink-secondary)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={attachBeaconGps}
                        onChange={(e) => setAttachBeaconGps(e.target.checked)}
                        style={{ accentColor: 'var(--brand-accent)' }}
                      />
                      <MapPin size={12} color="var(--brand-accent)" />
                      <span>Attach my live GPS pin (lets members verify proximity check-in right where I&apos;m standing)</span>
                    </label>
                  </>
                )}
              </div>

              {/* Nudge Not Here Yet Card */}
              <div
                style={{
                  padding: '14px',
                  borderRadius: '14px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: 1, minWidth: '180px' }}>
                  <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                    Nudge Pending Attendees
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                    {checkedInCount < totalCount
                      ? `Send a gentle push ONLY to the ${totalCount - checkedInCount} attendee${totalCount - checkedInCount === 1 ? '' : 's'} not checked in yet.`
                      : 'Everyone registered is already checked in!'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isPingingPending || !commGuards.canNudgeNotHereYet || checkedInCount >= totalCount}
                  onClick={handlePingPending}
                  className="btn btn-outline interactive-press"
                  style={{
                    padding: '9px 14px',
                    minHeight: '40px',
                    borderRadius: '10px',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: 'var(--amber-500)',
                    borderColor: 'rgba(217, 155, 61, 0.45)',
                    background: 'rgba(217, 155, 61, 0.12)',
                    cursor: isPingingPending || !commGuards.canNudgeNotHereYet || checkedInCount >= totalCount ? 'not-allowed' : 'pointer',
                    opacity: !commGuards.canNudgeNotHereYet || checkedInCount >= totalCount ? 0.45 : 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Bell size={14} /> {isPingingPending ? 'Sending...' : `Nudge (${Math.max(0, totalCount - checkedInCount)})`}
                </button>
              </div>

              {/* Photo & Review Wrap-Up Card */}
              <div
                style={{
                  padding: '14px',
                  borderRadius: '14px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: 1, minWidth: '180px' }}>
                  <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                    Wrap Up: Photos &amp; Reviews
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                    Invite attendees to upload meetup photos and leave a quick 5-star review while memories are fresh.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isWrappingUp || !commGuards.canAskForPhotos || totalCount === 0}
                  onClick={handleWrapUpPhotos}
                  className="btn btn-primary interactive-press"
                  style={{
                    padding: '9px 14px',
                    minHeight: '40px',
                    borderRadius: '10px',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: isWrappingUp || !commGuards.canAskForPhotos || totalCount === 0 ? 'not-allowed' : 'pointer',
                    opacity: !commGuards.canAskForPhotos || totalCount === 0 ? 0.45 : 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Camera size={14} /> {isWrappingUp ? 'Sending...' : !commGuards.canAskForPhotos ? 'Event Day Only' : 'Ask for Photos'}
                </button>
              </div>
            </div>
          ) : activeMode === 'registered' ? (
            <>
              {firstTimerCount > 0 && (
                <div
                  style={{
                    padding: '11px 13px',
                    borderRadius: '12px',
                    background: isLight ? '#FFFBEB' : 'rgba(217, 119, 6, 0.12)',
                    border: '1px solid rgba(217, 119, 6, 0.34)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: isLight ? '#B45309' : '#FBBF24' }}>
                      🌱 {firstTimerCount} First-Timer{firstTimerCount === 1 ? '' : 's'} Coming Today
                    </div>
                    <div style={{ fontSize: '0.73rem', color: isLight ? '#78350F' : 'var(--slate-300)', marginTop: '2px', lineHeight: 1.35 }}>
                      Give {firstTimersList.slice(0, 3).map((f) => (f.hasDuplicateFirstName || f.hasDuplicateInitials ? f.name : (f.firstName || f.name))).join(', ')}
                      {firstTimerCount > 3 ? ` +${firstTimerCount - 3} more` : ''} a warm welcome!
                      {buddyCount > 0 ? ` (${buddyCount} welcoming ${buddyCount === 1 ? 'buddy' : 'buddies'} attending)` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowFirstTimersOnly((v) => !v)}
                    className="interactive-press"
                    style={{
                      padding: '5px 10px',
                      borderRadius: '999px',
                      fontSize: '0.71rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      background: showFirstTimersOnly ? '#D97706' : 'transparent',
                      color: showFirstTimersOnly ? '#FFFFFF' : (isLight ? '#B45309' : '#FBBF24'),
                      border: '1px solid rgba(217, 119, 6, 0.45)',
                      flexShrink: 0,
                    }}
                  >
                    {showFirstTimersOnly ? 'Showing First-Timers ×' : `Filter (${firstTimerCount})`}
                  </button>
                </div>
              )}
              {filteredAttendees.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '24px 16px',
                    color: isLight ? '#64748b' : 'var(--slate-400)',
                  }}
                >
                  <Users
                    size={28}
                    style={{ opacity: 0.3, marginBottom: '6px' }}
                  />
                  <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600 }}>
                    {searchQuery.trim()
                      ? 'No pre-registered attendees match that name.'
                      : 'No pre-registered attendees yet.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveMode('walkin')}
                    className="interactive-press"
                    style={{
                      marginTop: '10px',
                      padding: '7px 14px',
                      borderRadius: '99px',
                      border: '1px solid rgba(235, 87, 56, 0.35)',
                      background: 'rgba(235, 87, 56, 0.12)',
                      color: '#EB5738',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <UserPlus size={14} /> Check In a Walk-In Member Instead
                  </button>
                </div>
              ) : (
                filteredAttendees.map((att) => {
                  const price = Number(event?.ticketPrice ?? event?.ticket_price ?? 0);
                  const isPaid =
                    att.paymentStatus === 'paid' ||
                    att.payment_status === 'paid' ||
                    att.ticketType === 'paid' ||
                    att.ticket_type === 'paid';
                  const needsCashCollect = price > 0 && !isPaid && !att.checkedIn;
                  const isHelper = helperIds.includes(att.userId);
                  const iceContact = emergencyContactsMap?.[att.userId] || null;
                  const eventRequiresIce = Boolean(
                    event?.requireEmergencyContact ||
                      event?.require_emergency_contact ||
                      (event?.description && event.description.includes('[Emergency Contact Required]'))
                  );
                  const showMetaRow =
                    att.isFirstTimer ||
                    isHelper ||
                    (!att.isFirstTimer && att.isBuddy) ||
                    price > 0 ||
                    Boolean(att.guestName) ||
                    att.isGuestAccount ||
                    Boolean(iceContact) ||
                    eventRequiresIce ||
                    clubRequiresWaiver;
                  const waiverStatus = clubRequiresWaiver ? getUserWaiverStatus(eventCommunity, att.userId) : null;
                  const hasSignedWaiver = Boolean(waiverStatus?.current);
                  const needsWaiverResign = Boolean(waiverStatus?.needsResign);
                  const photoOptOut = Boolean(waiverStatus?.photoOptOut);

                  return (
                  <div
                    key={att.userId}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      padding: '12px 14px',
                      borderRadius: '14px',
                      background: isLight
                        ? att.checkedIn
                          ? '#f0fdf4'
                          : '#ffffff'
                        : att.checkedIn
                          ? 'rgba(16,185,129,0.08)'
                          : 'rgba(255,255,255,0.025)',
                      border: isLight
                        ? att.checkedIn
                          ? '1px solid #bbf7d0'
                          : '1px solid #e2e8f0'
                        : att.checkedIn
                          ? '1px solid rgba(16,185,129,0.34)'
                          : '1px solid rgba(255,255,255,0.07)',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {/* Row 1: Unobstructed Full Name + Check-In Action (never squished on mobile) */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          minWidth: 0,
                          flex: 1,
                        }}
                      >
                        <img
                          src={att.avatar}
                          alt={att.name}
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '50%',
                            objectFit: 'cover',
                            flexShrink: 0,
                            border: att.checkedIn
                              ? '2px solid #10b981'
                              : '1px solid var(--hairline-border-strong)',
                          }}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: '0.96rem',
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
                          {(att.disambiguationNote || att.hasDuplicateInitials) && (
                            <div
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 600,
                                color: 'var(--ink-muted)',
                                marginTop: '2px',
                                lineHeight: 1.3,
                              }}
                            >
                              {att.disambiguationNote ||
                                (att.hasDuplicateInitials
                                  ? `Shared initials (${att.initials}) — check full name`
                                  : '')}
                            </div>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          needsCashCollect
                            ? handleCollectCashAndCheckIn(att, price)
                            : handleToggleCheckIn(att.userId, att.checkedIn, att.name)
                        }
                        className="interactive-press"
                        style={{
                          padding: needsCashCollect ? '8px 11px' : '9px 14px',
                          minHeight: '38px',
                          borderRadius: '999px',
                          fontWeight: 800,
                          fontSize: '0.78rem',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          flexShrink: 0,
                          whiteSpace: 'nowrap',
                          border: 'none',
                          ...(att.checkedIn
                            ? {
                              background: '#10b981',
                              color: '#ffffff',
                              boxShadow: '0 2px 8px rgba(16,185,129,0.3)',
                            }
                            : needsCashCollect
                            ? {
                              background: 'rgba(245, 158, 11, 0.18)',
                              color: '#f59e0b',
                              border: '1px solid rgba(245, 158, 11, 0.45)',
                            }
                            : {
                              background: isLight
                                ? '#FBF3EF'
                                : 'rgba(235, 87, 56,0.16)',
                              color: isLight ? '#C85A32' : '#F27257',
                              border: isLight
                                ? '1px solid rgba(200, 90, 50, 0.35)'
                                : '1px solid rgba(235, 87, 56,0.42)',
                            }),
                        }}
                      >
                        {att.checkedIn ? (
                          <>
                            <Check size={15} strokeWidth={3} /> Present
                          </>
                        ) : needsCashCollect ? (
                          <>
                            <Banknote size={14} /> £{price} Cash
                          </>
                        ) : (
                          <>
                            <UserCheck size={15} /> Check In
                          </>
                        )}
                      </button>
                    </div>

                    {/* Row 2: Wrapped Status Badges, Host Note & Helper Toggle */}
                    {(showMetaRow || att.answer) && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          flexWrap: 'wrap',
                          paddingLeft: '50px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap', flex: 1, minWidth: 0 }}>
                          {att.isFirstTimer && (
                            <span
                              title="First-time attendee in this community — give them a warm welcome!"
                              style={{
                                fontSize: '0.68rem',
                                padding: '2px 8px',
                                borderRadius: '999px',
                                background: 'rgba(217, 119, 6, 0.16)',
                                border: '1px solid rgba(217, 119, 6, 0.34)',
                                color: '#D97706',
                                fontWeight: 800,
                              }}
                            >
                              🌱 First-Timer
                            </span>
                          )}
                          {clubRequiresWaiver && (
                            <span
                              title={
                                hasSignedWaiver
                                  ? `Waiver signed${waiverStatus?.typedName ? ` by ${waiverStatus.typedName}` : ''}${waiverStatus?.signedAt ? ` on ${new Date(waiverStatus.signedAt).toLocaleDateString('en-GB')}` : ''}`
                                  : needsWaiverResign
                                    ? 'Club waiver was updated or expired — ask attendee to re-confirm'
                                    : 'Ask this attendee to sign the club waiver before starting'
                              }
                              style={{
                                fontSize: '0.68rem',
                                padding: '2px 8px',
                                borderRadius: '999px',
                                background: hasSignedWaiver ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.14)',
                                border: hasSignedWaiver ? '1px solid rgba(16, 185, 129, 0.38)' : '1px solid rgba(245, 158, 11, 0.38)',
                                color: hasSignedWaiver ? '#10b981' : '#d97706',
                                fontWeight: 800,
                              }}
                            >
                              {hasSignedWaiver ? '✓ Waiver' : needsWaiverResign ? '⚠ Re-sign Waiver' : '⚠ No Waiver'}
                            </span>
                          )}
                          {photoOptOut && (
                            <span
                              title="This member opted out of group photos & social media on their waiver"
                              style={{
                                fontSize: '0.68rem',
                                padding: '2px 8px',
                                borderRadius: '999px',
                                background: 'rgba(139, 92, 246, 0.15)',
                                border: '1px solid rgba(139, 92, 246, 0.38)',
                                color: '#8b5cf6',
                                fontWeight: 800,
                              }}
                            >
                              📷 No Photos
                            </span>
                          )}
                          {isHelper && (
                            <span
                              title="Tagged as today's Helper (Door Greeter, Table Host, Back Marker, etc.)"
                              style={{
                                fontSize: '0.68rem',
                                padding: '2px 8px',
                                borderRadius: '999px',
                                background: 'rgba(139, 92, 246, 0.16)',
                                border: '1px solid rgba(139, 92, 246, 0.35)',
                                color: '#8b5cf6',
                                fontWeight: 800,
                              }}
                            >
                              🤝 Helper
                            </span>
                          )}
                          {!att.isFirstTimer && att.isBuddy && (
                            <span
                              title="Happy to buddy up with first-timers"
                              style={{
                                fontSize: '0.68rem',
                                padding: '2px 8px',
                                borderRadius: '999px',
                                background: 'rgba(37, 99, 235, 0.14)',
                                border: '1px solid rgba(37, 99, 235, 0.3)',
                                color: '#3b82f6',
                                fontWeight: 800,
                              }}
                            >
                              👋 Buddy
                            </span>
                          )}
                          {price > 0 && (
                            isPaid ? (
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  padding: '2px 8px',
                                  borderRadius: '999px',
                                  background: 'rgba(16, 185, 129, 0.16)',
                                  border: '1px solid rgba(16, 185, 129, 0.34)',
                                  color: '#10b981',
                                  fontWeight: 800,
                                }}
                              >
                                ✓ Paid
                              </span>
                            ) : (
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  padding: '2px 8px',
                                  borderRadius: '999px',
                                  background: 'rgba(245, 158, 11, 0.16)',
                                  border: '1px solid rgba(245, 158, 11, 0.34)',
                                  color: '#f59e0b',
                                  fontWeight: 800,
                                }}
                              >
                                Cash £{price}
                              </span>
                            )
                          )}
                          {att.guestName && (
                            <span
                              style={{
                                fontSize: '0.68rem',
                                padding: '2px 7px',
                                borderRadius: '6px',
                                background: 'rgba(56,189,248,0.18)',
                                color: '#0284c7',
                                fontWeight: 700,
                              }}
                            >
                              +1 {att.guestName}
                            </span>
                          )}
                          {att.isGuestAccount && !att.disambiguationNote && (
                            <span
                              style={{
                                fontSize: '0.66rem',
                                padding: '2px 7px',
                                borderRadius: '999px',
                                background: 'var(--surface-elevated)',
                                border: '1px solid var(--hairline-border)',
                                color: 'var(--ink-muted)',
                                fontWeight: 700,
                              }}
                            >
                              Guest RSVP
                            </span>
                          )}
                          {iceContact ? (
                            <a
                              href={`tel:${String(iceContact.contactPhone).replace(/[^0-9+]/g, '')}`}
                              onClick={(e) => e.stopPropagation()}
                              title={`Emergency contact for ${att.name} — tap to call`}
                              style={{
                                fontSize: '0.68rem',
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
                              <Phone size={11} weight="bold" /> ICE: {iceContact.contactName} ({iceContact.contactPhone})
                            </a>
                          ) : eventRequiresIce ? (
                            <span
                              style={{
                                fontSize: '0.66rem',
                                padding: '2px 7px',
                                borderRadius: '999px',
                                background: 'rgba(245, 158, 11, 0.14)',
                                border: '1px solid rgba(245, 158, 11, 0.34)',
                                color: '#d97706',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                              }}
                            >
                              <HeartPulse size={11} /> No ICE on file
                            </span>
                          ) : null}
                          {att.answer && (
                            <span
                              style={{
                                fontSize: '0.74rem',
                                color: isLight ? '#b45309' : '#fbbf24',
                                fontStyle: 'italic',
                                lineHeight: 1.35,
                              }}
                            >
                              &ldquo;{att.answer}&rdquo;
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleEventHelper(att.userId, att.name)}
                          title={isHelper ? 'Remove Helper tag' : 'Tag as today’s Helper (greeter, host, back marker)'}
                          className="interactive-press"
                          style={{
                            padding: '4px 8px',
                            borderRadius: '8px',
                            border: isHelper
                              ? '1px solid rgba(139, 92, 246, 0.45)'
                              : '1px solid var(--hairline-border-strong)',
                            background: isHelper ? 'rgba(139, 92, 246, 0.14)' : 'transparent',
                            color: isHelper ? '#8b5cf6' : 'var(--ink-muted)',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            flexShrink: 0,
                          }}
                        >
                          🤝 {isHelper ? 'Helper' : 'Tag Helper'}
                        </button>
                      </div>
                    )}
                    {/* Subtle Helper Toggle when no badges row was rendered */}
                    {!(showMetaRow || att.answer) && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '-2px' }}>
                        <button
                          type="button"
                          onClick={() => toggleEventHelper(att.userId, att.name)}
                          title="Tag as today’s Helper (greeter, host, back marker)"
                          className="interactive-press"
                          style={{
                            padding: '3px 8px',
                            borderRadius: '8px',
                            border: '1px solid var(--hairline-border)',
                            background: 'transparent',
                            color: 'var(--ink-muted)',
                            fontSize: '0.68rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          🤝 Tag Helper
                        </button>
                      </div>
                    )}
                  </div>
                  );
                })
              )}

              {/* If searching on Registered tab and there are matching Walk-In members, show them right below! */}
              {searchQuery.trim() && filteredWalkIns.length > 0 && (
                <div style={{ marginTop: '12px' }}>
                  <div
                    style={{
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      color: '#EB5738',
                      marginBottom: '6px',
                    }}
                  >
                    Walk-In Members (Not Pre-Registered)
                  </div>
                  {filteredWalkIns.slice(0, 8).map((cand) => (
                    <div
                      key={cand.userId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        padding: '10px 12px',
                        borderRadius: '12px',
                        marginBottom: '6px',
                        background: isLight
                          ? '#F7F3EC'
                          : 'rgba(255,255,255,0.03)',
                        border: '1px dashed rgba(235, 87, 56, 0.35)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          minWidth: 0,
                        }}
                      >
                        <img
                          src={cand.avatar}
                          alt={cand.name}
                          style={{
                            width: '34px',
                            height: '34px',
                            borderRadius: '50%',
                            objectFit: 'cover',
                          }}
                        />
                        <div>
                          <div
                            style={{
                              fontSize: '0.88rem',
                              fontWeight: 700,
                              color: 'var(--ink-primary)',
                            }}
                          >
                            {cand.name}
                          </div>
                          <div
                            style={{
                              fontSize: '0.7rem',
                              color: isLight ? '#64748b' : 'var(--slate-400)',
                            }}
                          >
                            {cand.isCommunityMember
                              ? 'Community Member • Walk-In'
                              : 'More. Member • Walk-In'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleWalkInCheckIn(cand)}
                        className="interactive-press"
                        style={{
                          padding: '7px 13px',
                          borderRadius: '99px',
                          background: '#EB5738',
                          color: '#fff',
                          border: 'none',
                          fontSize: '0.76rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          flexShrink: 0,
                        }}
                      >
                        <UserPlus size={13} /> + Add &amp; Check In
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            /* Walk-In Roster Mode */
            <>
              {/* Brand-New Guest Walk-In HQ: Self-Scan QR + Leader Quick-Add (Cash & PLI Waiver) */}
              <div
                style={{
                  background: isLight ? '#FFF9F6' : 'rgba(235, 87, 56, 0.07)',
                  border: '1px solid rgba(235, 87, 56, 0.28)',
                  borderRadius: '14px',
                  padding: '12px 14px',
                  marginBottom: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <UserPlus size={14} color="#EB5738" /> Brand-New Guest (Not on More Yet)
                    </div>
                    <div style={{ fontSize: '0.72rem', color: isLight ? '#6E655A' : 'var(--slate-400)', marginTop: '2px' }}>
                      Logs attendance, cash &amp; safety waiver for PLI insurance, then emails a 1-tap club invite.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowWalkInQR((v) => !v)}
                    className="interactive-press"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '6px 11px',
                      borderRadius: '999px',
                      background: showWalkInQR ? 'var(--brand-accent)' : 'var(--surface-card)',
                      border: '1px solid rgba(235, 87, 56, 0.38)',
                      color: showWalkInQR ? '#FFFFFF' : 'var(--ink-primary)',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <QrCode size={13} /> {showWalkInQR ? 'Hide QR' : 'New Guest QR'}
                  </button>
                </div>

                {showWalkInQR && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '12px',
                      borderRadius: '12px',
                      background: 'var(--surface-card)',
                      border: '1px solid rgba(235, 87, 56, 0.22)',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                      Let the guest scan with their camera to self check-in &amp; sign the safety waiver:
                    </div>
                    <div style={{ background: '#FFFFFF', padding: '10px', borderRadius: '12px' }}>
                      {walkInQrUrl ? (
                        <img src={walkInQrUrl} alt="Walk-In Self Check-In QR" style={{ width: '170px', height: '170px', display: 'block' }} />
                      ) : (
                        <div style={{ width: '170px', height: '170px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', color: '#6E655A' }}>
                          Loading QR...
                        </div>
                      )}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: isLight ? '#6E655A' : 'var(--slate-400)' }}>
                      No app download needed · Auto-checks them into this list
                    </div>
                  </div>
                )}

                {/* Quick-Add Form for Leader */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const cleanN = guestWalkInName.trim();
                    const cleanE = guestWalkInEmail.trim().toLowerCase();
                    if (!cleanN || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanE)) {
                      toast.error('Details needed', 'Please enter the guest’s name and a valid email address.');
                      return;
                    }
                    if (!guestWaiverConfirmed) {
                      toast.error('Waiver required', 'Confirm the guest acknowledged the safety waiver for PLI compliance.');
                      return;
                    }
                    const ticketPrice = Number(event?.ticketPrice || event?.ticket_price || 0);
                    const resolvedPayment = ticketPrice > 0 ? guestPaymentMethod : 'free';

                    if (isOffline) {
                      try {
                        const key = 'more_offline_walkin_guest_queue';
                        const existing = JSON.parse(localStorage.getItem(key) || '[]');
                        existing.push({
                          eventId: event.id,
                          name: cleanN,
                          email: cleanE,
                          isWalkIn: true,
                          checkInNow: true,
                          paymentMethod: resolvedPayment,
                          cashAmount: ticketPrice,
                          waiverAccepted: true,
                          waiverRecordedBy: user?.id || 'leader',
                          queuedAt: new Date().toISOString(),
                        });
                        localStorage.setItem(key, JSON.stringify(existing));
                        refreshQueueCount();
                        toast.info('Saved Offline 📶', `${cleanN} queued as walk-in — sync once back in signal.`);
                        setGuestWalkInName('');
                        setGuestWalkInEmail('');
                      } catch {
                        toast.error('Offline save failed', 'Please retry when back online.');
                      }
                      return;
                    }

                    setIsSubmittingWalkInGuest(true);
                    try {
                      let authHeader = {};
                      try {
                        const { data: { session } } = await supabase.auth.getSession();
                        if (session?.access_token) {
                          authHeader = { Authorization: `Bearer ${session.access_token}` };
                        }
                      } catch {}
                      const res = await fetch('/api/events/guest-rsvp', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...authHeader },
                        body: JSON.stringify({
                          eventId: event.id,
                          name: cleanN,
                          email: cleanE,
                          emergencyContactName: guestWalkInIceName.trim() || null,
                          emergencyContactPhone: guestWalkInIcePhone.trim() || null,
                          isWalkIn: true,
                          checkInNow: true,
                          paymentMethod: resolvedPayment,
                          cashAmount: ticketPrice,
                          waiverAccepted: true,
                          waiverRecordedBy: user?.id || 'leader',
                        }),
                      });
                      const data = await res.json().catch(() => ({}));
                      if (!res.ok || data.error) {
                        throw new Error(data.error || 'Could not check in walk-in guest.');
                      }
                      if (typeof refreshData === 'function') await refreshData();
                      loadEmergencyContacts(event.id);
                      toast.success(
                        'Walk-In Checked In! ✓',
                        `${cleanN} added (${data.paymentSummary || 'Free'}) & sent a club invite email.`
                      );
                      setGuestWalkInName('');
                      setGuestWalkInEmail('');
                      setGuestWalkInIceName('');
                      setGuestWalkInIcePhone('');
                      setActiveMode('registered');
                    } catch (err) {
                      toast.error('Walk-In Error', err?.message || 'Could not register guest.');
                    } finally {
                      setIsSubmittingWalkInGuest(false);
                    }
                  }}
                  style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="Guest full name *"
                      value={guestWalkInName}
                      onChange={(e) => setGuestWalkInName(e.target.value)}
                      style={{
                        padding: '8px 11px',
                        borderRadius: '9px',
                        border: isLight ? '1px solid #cbd5e1' : '1px solid rgba(255,255,255,0.14)',
                        background: 'var(--surface-card)',
                        color: 'var(--ink-primary)',
                        fontSize: '0.82rem',
                        outline: 'none',
                      }}
                    />
                    <input
                      type="email"
                      placeholder="Guest email (for receipt & club invite) *"
                      value={guestWalkInEmail}
                      onChange={(e) => setGuestWalkInEmail(e.target.value)}
                      style={{
                        padding: '8px 11px',
                        borderRadius: '9px',
                        border: isLight ? '1px solid #cbd5e1' : '1px solid rgba(255,255,255,0.14)',
                        background: 'var(--surface-card)',
                        color: 'var(--ink-primary)',
                        fontSize: '0.82rem',
                        outline: 'none',
                      }}
                    />
                  </div>

                  {Boolean(event?.requireEmergencyContact || event?.require_emergency_contact || event?.description?.includes('[Emergency Contact Required]')) && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
                      <input
                        type="text"
                        placeholder="Emergency contact name (ICE)"
                        value={guestWalkInIceName}
                        onChange={(e) => setGuestWalkInIceName(e.target.value)}
                        style={{
                          padding: '8px 11px',
                          borderRadius: '9px',
                          border: '1px solid rgba(235, 87, 56, 0.3)',
                          background: 'var(--surface-card)',
                          color: 'var(--ink-primary)',
                          fontSize: '0.82rem',
                          outline: 'none',
                        }}
                      />
                      <input
                        type="tel"
                        inputMode="tel"
                        placeholder="Emergency contact phone (ICE)"
                        value={guestWalkInIcePhone}
                        onChange={(e) => setGuestWalkInIcePhone(e.target.value)}
                        style={{
                          padding: '8px 11px',
                          borderRadius: '9px',
                          border: '1px solid rgba(235, 87, 56, 0.3)',
                          background: 'var(--surface-card)',
                          color: 'var(--ink-primary)',
                          fontSize: '0.82rem',
                          outline: 'none',
                        }}
                      />
                    </div>
                  )}

                  {Number(event?.ticketPrice || event?.ticket_price || 0) > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.73rem', fontWeight: 700, color: isLight ? '#475569' : 'var(--slate-300)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Banknote size={13} color="#16a34a" /> Payment:
                      </span>
                      {[
                        { id: 'cash_paid', label: `£${Number(event.ticketPrice || event.ticket_price)} Cash Received` },
                        { id: 'free', label: 'Free / Comp' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setGuestPaymentMethod(opt.id)}
                          style={{
                            padding: '4px 10px',
                            borderRadius: '999px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            background: guestPaymentMethod === opt.id ? '#16a34a' : 'transparent',
                            color: guestPaymentMethod === opt.id ? '#FFFFFF' : isLight ? '#475569' : 'var(--slate-300)',
                            border: guestPaymentMethod === opt.id ? '1px solid #16a34a' : '1px solid rgba(148,163,184,0.35)',
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.74rem', color: isLight ? '#334155' : 'var(--slate-300)', cursor: 'pointer', lineHeight: 1.4 }}>
                    <input
                      type="checkbox"
                      checked={guestWaiverConfirmed}
                      onChange={(e) => setGuestWaiverConfirmed(e.target.checked)}
                      style={{ marginTop: '2px', accentColor: '#16a34a' }}
                    />
                    <span>
                      <strong style={{ color: '#16a34a' }}>
                        <ShieldCheck size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '3px' }} />
                        Safety Waiver Confirmed:
                      </strong>{' '}
                      Guest acknowledged safety guidelines &amp; participation waiver (timestamped for PLI insurance register).
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={isSubmittingWalkInGuest}
                    className="btn btn-primary interactive-press"
                    style={{
                      padding: '9px 14px',
                      borderRadius: '10px',
                      fontSize: '0.8rem',
                      fontWeight: 800,
                      color: '#FFFFFF',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      opacity: isSubmittingWalkInGuest ? 0.65 : 1,
                    }}
                  >
                    <UserPlus size={14} />
                    {isSubmittingWalkInGuest ? 'Checking In...' : 'Add Walk-In, Check In & Email Club Invite'}
                  </button>
                </form>
              </div>

              <div
                style={{
                  fontSize: '0.74rem',
                  color: isLight ? '#475569' : 'var(--slate-400)',
                  padding: '4px 2px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                Or check in an existing More member (works offline):
              </div>
              {filteredWalkIns.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '30px 16px',
                    color: isLight ? '#64748b' : 'var(--slate-400)',
                  }}
                >
                  <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600 }}>
                    No matching members found.
                  </p>
                </div>
              ) : (
                filteredWalkIns.map((cand) => (
                  <div
                    key={cand.userId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '11px 14px',
                      borderRadius: '12px',
                      background: isLight
                        ? '#ffffff'
                        : 'rgba(255,255,255,0.025)',
                      border: isLight
                        ? '1px solid #e2e8f0'
                        : '1px solid rgba(255,255,255,0.06)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        minWidth: 0,
                        flex: 1,
                      }}
                    >
                      <img
                        src={cand.avatar}
                        alt={cand.name}
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          objectFit: 'cover',
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '0.9rem',
                            fontWeight: 700,
                            color: 'var(--ink-primary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {cand.name}
                        </div>
                        <div
                          style={{
                            fontSize: '0.72rem',
                            color: cand.isCommunityMember
                              ? '#10b981'
                              : isLight
                                ? '#64748b'
                                : 'var(--slate-400)',
                            fontWeight: 600,
                          }}
                        >
                          {cand.isCommunityMember
                            ? '✓ Community Member'
                            : 'More. App Member'}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleWalkInCheckIn(cand)}
                      className="interactive-press"
                      style={{
                        padding: '8px 14px',
                        borderRadius: '99px',
                        background: '#EB5738',
                        color: '#ffffff',
                        border: 'none',
                        fontSize: '0.78rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        flexShrink: 0,
                      }}
                    >
                      <UserPlus size={14} /> + Add &amp; Check In
                    </button>
                  </div>
                ))
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 18px max(14px, env(safe-area-inset-bottom)) 18px',
            borderTop: '1px solid var(--hairline-border)',
            background: 'var(--surface-elevated)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
            Works offline on trails &amp; post-event at the pub
          </span>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-primary interactive-press"
            style={{
              padding: '10px 24px',
              minHeight: '42px',
              borderRadius: '11px',
              fontWeight: 700,
              fontSize: '0.88rem',
            }}
          >
            Done
          </button>
        </div>
      </div>

      {showScanner && (
        <QRScanner
          eventTitle={event.title}
          onScan={(data) => {
            if (!data || !data.eventId || !data.userId) {
              toast.error('Invalid QR Code', 'Not a valid More Community ticket.');
              return { status: 'error', title: 'Invalid Ticket', subtitle: 'Not a More Community QR ticket' };
            }
            if (data.eventId !== event.id) {
              toast.error('Wrong Event', 'This ticket belongs to a different event.');
              return { status: 'error', title: 'Wrong Event', subtitle: 'Ticket is for a different event' };
            }
            const matchedUser = (users || []).find((u) => u.id === data.userId);
            const displayName = data.userName || matchedUser?.name || 'Member';
            const existing = (eventRsvps?.[event.id] || []).find(
              (r) => (r.userId || r.user_id) === data.userId
            );
            const alreadyIn = Boolean(
              existing && (existing.checkedIn || existing.checked_in || existing.status === 'checked_in')
            );
            if (alreadyIn) {
              toast.info('Already Checked In ✓', `${displayName} is already marked present.`);
              return { status: 'duplicate', title: displayName, subtitle: 'Already checked in' };
            }
            checkInMember(event.id, data.userId, true);
            refreshQueueCount();
            const price = Number(event?.ticketPrice ?? event?.ticket_price ?? 0);
            const isPaid = Boolean(
              existing &&
                (existing.paymentStatus === 'paid' ||
                  existing.payment_status === 'paid' ||
                  existing.ticketType === 'paid' ||
                  existing.ticket_type === 'paid')
            );
            toast.success('Checked In! ✓', `${displayName} verified via QR ticket.`);
            return {
              status: 'success',
              title: displayName,
              subtitle: price > 0 ? (isPaid ? 'Paid Ticket ✓' : `Cash on Arrival (£${price})`) : 'Checked In ✓',
            };
          }}
          onClose={() => setShowScanner(false)}
        />
      )}
    </BaseModal>
  );
}
