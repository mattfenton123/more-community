"use client";
import { useState, useRef, useEffect, useMemo } from 'react';
import {
  Bell,
  Check,
  Checks as CheckCheck,
  CalendarBlank as Calendar,
  Users,
  Megaphone,
  ChatCircle as MessageCircle,
  Ticket,
  Star,
  UserPlus,
  Lightning as Zap,
  MapTrifold as Map,
  Sparkle as Sparkles,
  Lightbulb,
  Car,
  CaretRight as ChevronRight,
  X,
  ArrowLeft,
  Clock,
  Trash as Trash2,
  SlidersHorizontal,
} from '@phosphor-icons/react';
import dynamic from 'next/dynamic';
import { useAppContext } from '../context/AppContext';
import { useRouter as useNavigate } from 'next/navigation';
import { findEventByParam, getEventPath } from '../lib/eventLinks';
import { isEventUpcoming } from '../lib/calendar';

const PostMeetupReviewModal = dynamic(() => import('./PostMeetupReviewModal'), { ssr: false });

const TYPE_CONFIG = {
  alert: { icon: Zap, color: '#f59e0b', label: 'Alert' },
  broadcast: { icon: Megaphone, color: '#f59e0b', label: 'Announcement' },
  reminder: { icon: Clock, color: '#EB5738', label: 'Reminder' },
  event: { icon: Calendar, color: '#EB5738', label: 'Event' },
  event_proposal: { icon: Lightbulb, color: '#f59e0b', label: 'Event Proposal' },
  event_proposal_approved: { icon: Sparkles, color: '#10b981', label: 'Approved' },
  community: { icon: Users, color: '#3b82f6', label: 'Community' },
  message: { icon: MessageCircle, color: '#22c55e', label: 'Message' },
  comment: { icon: MessageCircle, color: '#3A8E76', label: 'Comment' },
  rsvp: { icon: Ticket, color: '#8b5cf6', label: 'RSVP' },
  badge: { icon: Star, color: '#f59e0b', label: 'Badge' },
  member: { icon: UserPlus, color: '#ec4899', label: 'Member' },
  chapter: { icon: Map, color: '#0284c7', label: 'Chapter' },
  pitch: { icon: Sparkles, color: '#10b981', label: 'Pitch' },
  idea: { icon: Lightbulb, color: '#f59e0b', label: 'Idea' },
  carpool: { icon: Car, color: '#C85A32', label: 'Carpool' },
  default: { icon: Bell, color: '#EB5738', label: 'Notification' }
};

export function normalizeNotificationLink(rawLink, notification = null) {
  const link = String(rawLink || '').trim();
  const title = String(notification?.title || '').toLowerCase();
  const msg = String(notification?.message || '').toLowerCase();

  // Route system error alerts straight to Platform Admin → System & Exports → Live Error Monitor
  if (
    title.includes('error logged') ||
    title.includes('fatal logged') ||
    (link === '/admin' && (notification?.type === 'alert' || title.includes('⚠️')))
  ) {
    return '/admin?tab=config#error-monitor';
  }

  if (!link || link === '/') {
    return '/app';
  }
  if (link.startsWith('/admin')) {
    if (title.includes('new group created')) {
      const groupNameMatch = String(notification?.title || '').match(/new group created:\s*(.+)$/i);
      const groupName = groupNameMatch?.[1]?.trim();
      if (groupName && !/[?&](?:q|community)=/i.test(link)) {
        return `/admin?tab=communities&q=${encodeURIComponent(groupName)}`;
      }
      return link.replace(/&?filter=unverified/i, '');
    }
    return link.replace(/([?&])tab=errors\b/gi, '$1tab=config') + (/[?&]tab=errors\b/i.test(link) && !link.includes('#') ? '#error-monitor' : '');
  }
  const legacyAdminMatch = link.match(/^\/community\/([^/?#]+)\/admin/i);
  if (legacyAdminMatch) {
    return `/dashboard?tab=overview&community=${legacyAdminMatch[1]}`;
  }
  if (link.startsWith('/events/') && (title.includes('crew briefing') || title.includes('marshal') || msg.includes('crew shift')) && !link.includes('#')) {
    return `${link}#crew`;
  }
  if (link.startsWith('/dashboard')) {
    let normalized = link
      .replace(/([?&])tab=members\b/gi, '$1tab=people')
      .replace(/([?&])tab=network\b/gi, '$1tab=events')
      .replace(/([?&])tab=experiences\b/gi, '$1tab=events')
      .replace(/([?&])tab=pitches\b/gi, '$1tab=overview')
      .replace(/([?&])tab=chapters\b/gi, '$1tab=settings&section=chapters');
    if (title.includes('chapter application') || title.includes('chapter returned')) {
      if (!/[?&]tab=/i.test(normalized)) {
        normalized += (normalized.includes('?') ? '&' : '?') + 'tab=settings';
      }
      if (!/[?&]section=/i.test(normalized)) {
        normalized += '&section=chapters';
      }
    } else if (title.includes('claim request') || title.includes('removal request')) {
      if (!/[?&]tab=/i.test(normalized)) {
        normalized += (normalized.includes('?') ? '&' : '?') + 'tab=settings';
      }
      if (!/[?&]section=/i.test(normalized)) {
        normalized += '&section=advanced';
      }
    }
    return normalized;
  }
  return link;
}

function getNotificationType(n) {
  const t = (n.type || '').toLowerCase();
  if (TYPE_CONFIG[t]) return t;
  const title = (n.title || '').toLowerCase();
  const msg = (n.message || '').toLowerCase();
  if (t === 'event_proposal' || title.includes('event proposal')) return 'event_proposal';
  if (t === 'event_proposal_approved' || title.includes('event idea was published')) return 'event_proposal_approved';
  if (t === 'reminder' || title.includes('reminder') || title.includes('⏰')) return 'reminder';
  if (t === 'alert' || title.includes('alert') || title.includes('urgent') || title.includes('warning')) return 'alert';
  if (t === 'broadcast' || title.includes('broadcast') || title.includes('📢') || title.includes('announcement')) return 'broadcast';
  if (t === 'chapter' || title.includes('chapter')) return 'chapter';
  if (t === 'pitch' || title.includes('pitch') || title.includes('sponsor') || title.includes('guest session')) return 'pitch';
  if (t === 'idea' || title.includes('idea') || title.includes('suggestion')) return 'idea';
  if (t === 'carpool' || title.includes('carpool') || title.includes('ride') || title.includes('lift')) return 'carpool';
  if (t === 'rsvp' || title.includes('rsvp') || title.includes('ticket') || title.includes('spot approved') || msg.includes('rsvp')) return 'rsvp';
  if (t === 'comment' || title.includes('comment') || title.includes('q&a') || title.includes('replied')) return 'comment';
  if (t === 'event' || title.includes('event') || msg.includes('event') || title.includes('walk')) return 'event';
  if (t === 'message' || title.includes('message') || msg.includes('message')) return 'message';
  if (t === 'badge' || title.includes('badge') || msg.includes('badge')) return 'badge';
  if (t === 'member' || title.includes('join') || msg.includes('joined') || msg.includes('member')) return 'member';
  if (title.includes('community')) return 'community';
  return 'default';
}

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d)) return '';
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function groupByTimeBucket(items) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;

  const today = [];
  const thisWeek = [];
  const earlier = [];

  for (const item of items) {
    const ts = new Date(item.created_at || 0).getTime();
    if (ts >= startOfToday) today.push(item);
    else if (ts >= sevenDaysAgo) thisWeek.push(item);
    else earlier.push(item);
  }

  return [
    { label: 'Today', items: today },
    { label: 'This Week', items: thisWeek },
    { label: 'Earlier', items: earlier },
  ].filter((group) => group.items.length > 0);
}

function getNotificationAction(n) {
  const title = String(n?.title || '').toLowerCase();
  const msg = String(n?.message || '').toLowerCase();
  const rawLink = normalizeNotificationLink(n?.link, n);
  const type = getNotificationType(n);

  const withPrompt = (baseUrl, promptName, keepHash = false) => {
    if (!baseUrl) return null;
    const [pathAndQuery, hash = ''] = baseUrl.split('#');
    const cleanBase = keepHash && hash ? `${pathAndQuery}#${hash}` : pathAndQuery;
    if (/[?&]prompt=/i.test(pathAndQuery)) return cleanBase;
    const sep = pathAndQuery.includes('?') ? '&' : '?';
    return `${pathAndQuery}${sep}prompt=${promptName}${keepHash && hash ? `#${hash}` : ''}`;
  };

  if (title.includes('are you free for')) {
    return { label: "📅 Reply Going / Can't Go", url: rawLink, accent: '#EB5738' };
  }
  if (title.includes('spot opened') && rawLink.includes('prompt=pass')) {
    return { label: '🎟️ My Event Pass', url: rawLink, accent: '#16a34a' };
  }
  if (title.includes('spot opened')) {
    return { label: '⚡ Claim Spot', url: rawLink, accent: '#d97706' };
  }
  if (title.includes('error logged') || title.includes('fatal logged') || rawLink.includes('#error-monitor')) {
    return { label: '🔧 Inspect Error', url: rawLink, accent: '#dc2626' };
  }
  if (title.includes('safety report') || rawLink.includes('/admin?tab=moderation')) {
    return { label: '🚩 Review Report', url: rawLink, accent: '#dc2626' };
  }
  if (title.includes('new group created') || rawLink.includes('filter=unverified')) {
    return { label: 'Open Group →', url: rawLink, accent: '#2563eb' };
  }
  if (rawLink.includes('payProposal=') || (title.includes('approved your sponsorship') && rawLink.startsWith('/partner'))) {
    return { label: '💳 Complete Sponsorship', url: rawLink, accent: '#16a34a' };
  }
  if (rawLink.includes('open=pitches')) {
    return { label: '🤝 Review Pitch', url: rawLink, accent: '#EB5738' };
  }
  if (title.includes('claim request') || title.includes('removal request')) {
    return { label: '🏛️ Manage Ownership', url: rawLink, accent: '#2563eb' };
  }
  if (title.includes('crew briefing') || rawLink.includes('#crew')) {
    return { label: '🦺 View Crew Shifts', url: rawLink, accent: '#d97706' };
  }
  if (type === 'carpool' || rawLink.includes('#carpool')) {
    return { label: '🚗 View Lift', url: rawLink, accent: '#C85A32' };
  }
  if (title.includes('handover') || title.includes('you now lead')) {
    return { label: '👑 Open Leader Hub', url: rawLink, accent: '#2563eb' };
  }
  if (title.includes('how was ') || rawLink.includes('prompt=review')) {
    return { label: '⭐ Rate Meetup', url: withPrompt(rawLink, 'review', false), accent: '#d97706', promptType: 'review' };
  }
  if (
    title.includes('thanks for coming') ||
    title.includes('great seeing you') ||
    rawLink.includes('prompt=photos') ||
    (msg.includes('photo') && rawLink.startsWith('/events/'))
  ) {
    return { label: '📸 Add Photos & Videos', url: withPrompt(rawLink, 'photos'), accent: '#EB5738' };
  }
  if (
    title.includes('starting soon') ||
    title.includes('gathering now') ||
    title.includes("we're here") ||
    rawLink.includes('prompt=checkin')
  ) {
    return { label: '👋 Check In', url: withPrompt(rawLink, 'checkin'), accent: '#16a34a' };
  }
  if (title.includes('tomorrow:') || rawLink.includes('prompt=pass')) {
    return { label: '🎟️ My Event Pass', url: withPrompt(rawLink, 'pass'), accent: '#2563eb' };
  }
  if (
    type === 'event_proposal' ||
    title.includes('co-host invite') ||
    title.includes('co-host request') ||
    title.includes('join request') ||
    title.includes('chapter application')
  ) {
    return { label: 'Review →', url: rawLink, accent: '#EB5738' };
  }
  if (type === 'poll' || title.includes('new poll')) {
    return { label: '🗳️ Vote Now', url: rawLink, accent: '#7c3aed' };
  }
  if (type === 'message' || type === 'comment') {
    return { label: '💬 Reply', url: rawLink, accent: '#16a34a' };
  }
  return null;
}

function SwipeableNotificationItem({ n, config, isAlertItem, isLight, onClick, onActionClick, onMarkRead, onDismiss }) {
  const [dragOffset, setDragOffset] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const touchStartX = useRef(0);
  const touchStartY = useRef(0);
  const isHorizontal = useRef(null);

  const Icon = config.icon;

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    isHorizontal.current = null;
    setIsSwiping(false);
  };

  const handleTouchMove = (e) => {
    const currentX = e.touches[0].clientX;
    const currentY = e.touches[0].clientY;
    const deltaX = touchStartX.current - currentX;
    const deltaY = touchStartY.current - currentY;

    if (isHorizontal.current === null) {
      if (Math.abs(deltaX) > 8 || Math.abs(deltaY) > 8) {
        isHorizontal.current = Math.abs(deltaX) > Math.abs(deltaY);
      }
    }

    if (isHorizontal.current) {
      if (deltaX > 0) {
        setDragOffset(Math.min(deltaX, 110));
        setIsSwiping(true);
      } else {
        setDragOffset(0);
      }
    }
  };

  const handleTouchEnd = () => {
    if (dragOffset >= 60) {
      if (n.is_read) {
        onDismiss(n.id);
      } else {
        onMarkRead(n.id);
      }
      if (typeof window !== 'undefined' && window.navigator?.vibrate) {
        try { window.navigator.vibrate(25); } catch {}
      }
      setDragOffset(0);
    } else {
      setDragOffset(0);
    }
    setIsSwiping(false);
    isHorizontal.current = null;
  };

  const handleClick = (e) => {
    if (dragOffset > 10) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    onClick(n);
  };

  return (
    <div
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderBottom: isLight ? '1px solid rgba(28, 25, 21, 0.08)' : '1px solid rgba(244, 241, 234, 0.07)',
        background: isLight ? '#FFFFFF' : '#1B1B1B'
      }}
    >
      {/* Background swipe reveal */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          right: 0,
          width: '112px',
          background: n.is_read ? '#DC2626' : '#C85A32',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
          gap: '3px',
          color: '#ffffff',
          fontWeight: 700,
          fontSize: '0.7rem',
          textAlign: 'center',
          padding: '0 6px',
          visibility: dragOffset > 2 ? 'visible' : 'hidden',
          zIndex: 1
        }}
      >
        {n.is_read ? <Trash2 size={17} color="#ffffff" /> : <Check size={18} strokeWidth={2.5} color="#ffffff" />}
        <span>{n.is_read ? 'Dismiss' : 'Mark read'}</span>
      </div>

      {/* Foreground row */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={handleClick}
        style={{
          position: 'relative',
          zIndex: 2,
          transform: `translateX(-${dragOffset}px)`,
          transition: isSwiping ? 'none' : 'transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
          padding: '12px 14px',
          background: isLight
            ? (n.is_read ? '#FFFFFF' : (isAlertItem ? '#FFFBEB' : '#FBF4F0'))
            : (n.is_read ? '#1B1B1B' : (isAlertItem ? '#241E14' : '#251C18')),
          borderLeft: !n.is_read
            ? (isAlertItem ? '3px solid #f59e0b' : `3px solid ${config.color}`)
            : '3px solid transparent',
          cursor: 'pointer',
          display: 'flex',
          gap: '11px',
          alignItems: 'flex-start'
        }}
      >
        {/* Type Icon */}
        <div style={{
          width: '34px', height: '34px', borderRadius: '10px', flexShrink: 0,
          background: `${config.color}18`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          marginTop: '1px'
        }}>
          <Icon size={17} color={config.color} />
        </div>

        {/* Content */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
            {!n.is_read && (
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: config.color, flexShrink: 0 }} />
            )}
            <div style={{
              fontWeight: n.is_read ? 600 : 700,
              color: isLight ? (n.is_read ? '#4A443C' : '#1C1915') : (n.is_read ? '#C8C4BC' : '#F4F1EA'),
              fontSize: '0.86rem',
              flex: 1,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}>
              {n.title}
            </div>
            <span style={{ color: isLight ? '#6E655A' : '#8F8B85', fontSize: '0.68rem', flexShrink: 0, fontWeight: 500 }}>
              {timeAgo(n.created_at)}
            </span>
          </div>

          <div style={{
            color: isLight ? '#575047' : '#B5B0A8',
            fontSize: '0.79rem',
            lineHeight: 1.4,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden'
          }}>
            {n.message}
          </div>

          {(() => {
            const cta = getNotificationAction(n);
            if (!cta || !cta.url) return null;
            return (
              <div style={{ marginTop: '7px' }}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onActionClick(n, cta.url);
                  }}
                  className="interactive-press"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: `${cta.accent}18`,
                    border: `1px solid ${cta.accent}45`,
                    color: cta.accent,
                  }}
                >
                  {cta.label}
                </button>
              </div>
            );
          })()}
        </div>

        {/* Compact clean-up actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0, alignSelf: 'center' }}>
          {!n.is_read && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMarkRead(n.id);
              }}
              title="Mark as read"
              aria-label="Mark as read"
              className="interactive-press"
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '8px',
                border: isLight ? '1px solid rgba(28, 25, 21, 0.12)' : '1px solid rgba(244, 241, 234, 0.12)',
                background: isLight ? 'rgba(28, 25, 21, 0.04)' : 'rgba(244, 241, 234, 0.06)',
                color: isLight ? '#C85A32' : '#F27257',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Check size={14} strokeWidth={2.5} />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss(n.id);
            }}
            title="Dismiss notification"
            aria-label="Dismiss notification"
            className="interactive-press"
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              border: 'none',
              background: 'transparent',
              color: isLight ? '#8A8176' : '#7A7670',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function NotificationsFeed({ onClose, isModal = false }) {
  const {
    user,
    isLoading,
    events = [],
    communities = [],
    reviews = [],
    eventRsvps = {},
    notifications = [],
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearReadNotifications,
    theme,
  } = useAppContext();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('inbox'); // 'inbox' | 'alerts' | 'history'
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState(null);
  const [reviewModalTarget, setReviewModalTarget] = useState(null);
  const [systemPrefersLight, setSystemPrefersLight] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const sync = () => setSystemPrefersLight(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const isLight = theme === 'light' || (theme === 'system' && systemPrefersLight);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (selectedNotification) {
        setSelectedNotification(null);
      } else if (isModal && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isModal, selectedNotification]);

  const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

  const inboxList = notifications.filter(n => !n.is_read || (Date.now() - new Date(n.created_at).getTime()) < THIRTY_DAYS);
  const alertsList = notifications.filter(n => {
    const type = getNotificationType(n);
    const title = (n.title || '').toLowerCase();
    return (
      type === 'alert' ||
      type === 'broadcast' ||
      type === 'chapter' ||
      type === 'pitch' ||
      type === 'idea' ||
      type === 'event_proposal' ||
      type === 'event_proposal_approved' ||
      type === 'reminder' ||
      title.includes('alert') ||
      title.includes('📢') ||
      title.includes('urgent') ||
      title.includes('approved') ||
      title.includes('chapter')
    );
  });
  const historyList = notifications.filter(n => n.is_read && (Date.now() - new Date(n.created_at).getTime()) >= THIRTY_DAYS);

  const unreadCount = notifications.filter(n => !n.is_read).length;
  const readCount = notifications.filter(n => n.is_read).length;
  const unreadAlertsCount = alertsList.filter(n => !n.is_read).length;

  let currentList = inboxList;
  if (activeTab === 'alerts') currentList = alertsList;
  if (activeTab === 'history') currentList = historyList;
  if (unreadOnly && activeTab !== 'history') {
    currentList = currentList.filter(n => !n.is_read);
  }

  const sorted = useMemo(
    () => [...currentList].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)),
    [currentList]
  );
  const grouped = useMemo(() => groupByTimeBucket(sorted), [sorted]);

  const tryOpenReviewModalDirectly = (n, url) => {
    const targetUrl = String(url || n?.link || '');
    const match = targetUrl.match(/\/events\/([^/?#]+)/i);
    let matchedEvent = null;
    if (match?.[1]) {
      const rawParam = decodeURIComponent(match[1]);
      matchedEvent = findEventByParam(events, rawParam);
    }
    // Fallback: match by event title inside "How was <Title>?" if link used an old/missing ID
    if (!matchedEvent && n?.title) {
      const titleMatch = String(n.title).match(/how was\s+(.+?)\??$/i);
      if (titleMatch?.[1]) {
        const needle = titleMatch[1].trim().toLowerCase();
        matchedEvent = (events || []).find((e) => String(e?.title || '').trim().toLowerCase() === needle) || null;
      }
    }
    if (!matchedEvent) return false;
    const matchedCommunity = (communities || []).find((c) => c.id === matchedEvent.communityId) || null;
    if (!n.is_read) markNotificationRead(n.id);
    setReviewModalTarget({ event: matchedEvent, community: matchedCommunity });
    return true;
  };

  const stashPendingPrompt = (url) => {
    if (typeof window === 'undefined' || !url) return;
    try {
      const m = String(url).match(/\/events\/([^/?#]+).*[?&]prompt=([a-z]+)/i);
      if (m?.[1] && m?.[2]) {
        sessionStorage.setItem(
          'more_pending_prompt',
          JSON.stringify({ eventParam: decodeURIComponent(m[1]), prompt: m[2].toLowerCase(), ts: Date.now() })
        );
      }
    } catch {}
  };

  const handleNotificationClick = (n) => {
    const smartAction = getNotificationAction(n);
    if (smartAction?.promptType === 'review' && tryOpenReviewModalDirectly(n, smartAction.url)) {
      return;
    }
    if (!n.is_read) markNotificationRead(n.id);
    const resolved = smartAction?.url || (n.link ? normalizeNotificationLink(n.link, n) : null);
    if (resolved) {
      stashPendingPrompt(resolved);
      if (isModal && onClose) onClose();
      navigate.push(resolved);
      return;
    }
    setSelectedNotification(n);
  };

  const handleOpenLink = (n, targetLink) => {
    const smartAction = getNotificationAction(n);
    const resolved = targetLink || smartAction?.url || normalizeNotificationLink(n.link, n);
    if ((smartAction?.promptType === 'review' || String(resolved || '').includes('prompt=review')) && tryOpenReviewModalDirectly(n, resolved)) {
      return;
    }
    if (!n.is_read) markNotificationRead(n.id);
    if (!resolved) return;
    stashPendingPrompt(resolved);
    if (isModal && onClose) onClose();
    navigate.push(resolved);
  };

  const handleMarkAllRead = () => {
    if (typeof markAllNotificationsRead === 'function') {
      markAllNotificationsRead();
    } else {
      notifications.filter(n => !n.is_read).forEach(n => markNotificationRead(n.id));
    }
  };

  const handleDismiss = (id) => {
    if (typeof deleteNotification === 'function') {
      deleteNotification(id);
    } else {
      markNotificationRead(id);
    }
  };

  if (selectedNotification) {
    const type = getNotificationType(selectedNotification);
    const config = TYPE_CONFIG[type] || TYPE_CONFIG.default;
    const Icon = config.icon;
    const resolvedDetailLink = selectedNotification.link
      ? normalizeNotificationLink(selectedNotification.link, selectedNotification)
      : null;

    return (
      <div
        className="notifications-feed"
        style={{
          width: '100%',
          maxWidth: isModal ? '420px' : '100%',
          borderRadius: '18px',
          overflow: 'hidden',
          border: isLight ? '1px solid rgba(28, 25, 21, 0.12)' : '1px solid rgba(244, 241, 234, 0.14)',
          background: isLight ? '#FFFFFF' : '#1B1B1B',
          boxShadow: isLight ? '0 10px 30px rgba(28, 25, 21, 0.08)' : '0 20px 40px rgba(0,0,0,0.6)'
        }}
      >
        <div style={{
          padding: '14px 16px',
          borderBottom: isLight ? '1px solid rgba(28, 25, 21, 0.10)' : '1px solid #252525',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: isLight ? '#F7F3EC' : '#252525'
        }}>
          <button
            onClick={() => setSelectedNotification(null)}
            className="interactive-press"
            style={{
              background: 'transparent', border: 'none',
              color: isLight ? '#1C1915' : '#F4F1EA',
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px',
              fontWeight: 700, fontSize: '0.86rem', padding: 0
            }}
          >
            <ArrowLeft size={16} /> Back
          </button>
          {isModal && onClose && (
            <button
              onClick={onClose}
              style={{ background: 'transparent', border: 'none', color: isLight ? '#6E655A' : '#9E9B95', cursor: 'pointer', padding: '4px', display: 'flex' }}
              title="Close"
            >
              <X size={18} />
            </button>
          )}
        </div>
        <div style={{ padding: '20px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: `${config.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon size={20} color={config.color} />
            </div>
            <div>
              <div style={{ fontSize: '0.68rem', fontWeight: 800, color: config.color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {config.label} · {timeAgo(selectedNotification.created_at)}
              </div>
              <h4 style={{ margin: '2px 0 0', fontSize: '1rem', fontWeight: 700, color: isLight ? '#1C1915' : '#F4F1EA' }}>
                {selectedNotification.title}
              </h4>
            </div>
          </div>
          <p style={{ margin: '0 0 20px', fontSize: '0.88rem', lineHeight: 1.55, color: isLight ? '#4A443C' : '#C8C4BC', whiteSpace: 'pre-wrap' }}>
            {selectedNotification.message}
          </p>
          <div style={{ display: 'flex', gap: '8px' }}>
            {resolvedDetailLink && (
              <button
                onClick={() => handleOpenLink(selectedNotification, resolvedDetailLink)}
                className="btn btn-primary interactive-press"
                style={{ flex: 1, padding: '11px 16px', borderRadius: '12px', fontWeight: 700, fontSize: '0.86rem', color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                Open <ChevronRight size={15} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                handleDismiss(selectedNotification.id);
                setSelectedNotification(null);
              }}
              className="interactive-press"
              style={{
                padding: '11px 14px',
                borderRadius: '12px',
                background: isLight ? '#F3EFE6' : '#252525',
                border: 'none',
                color: isLight ? '#6E655A' : '#9E9B95',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="notifications-feed"
      style={{
        width: '100%',
        maxWidth: isModal ? '420px' : '100%',
        borderRadius: '18px',
        overflow: 'hidden',
        border: isLight ? '1px solid rgba(28, 25, 21, 0.12)' : '1px solid rgba(244, 241, 234, 0.14)',
        background: isLight ? '#FFFFFF' : '#1B1B1B',
        boxShadow: isLight ? '0 10px 30px rgba(28, 25, 21, 0.08)' : '0 20px 40px rgba(0,0,0,0.6)'
      }}
    >
      {/* Top Action Bar */}
      <div style={{
        padding: isModal ? '12px 14px' : '10px 14px',
        borderBottom: isLight ? '1px solid rgba(28, 25, 21, 0.09)' : '1px solid #252525',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        flexWrap: 'wrap',
        background: isLight ? '#F7F3EC' : '#252525'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {isModal ? (
            <h3 style={{ margin: 0, color: isLight ? '#1C1915' : '#F4F1EA', fontSize: '0.96rem', fontFamily: 'var(--font-heading)', display: 'flex', alignItems: 'center', gap: '7px' }}>
              <Bell size={17} color={isLight ? '#C85A32' : '#EB5738'} /> Notifications
            </h3>
          ) : (
            <button
              type="button"
              onClick={() => setUnreadOnly((v) => !v)}
              className="interactive-press"
              style={{
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: unreadOnly ? 'var(--brand-accent)' : (isLight ? '#FFFFFF' : '#1B1B1B'),
                color: unreadOnly ? '#FFFFFF' : (isLight ? '#4A443C' : '#C8C4BC'),
                border: unreadOnly ? 'none' : (isLight ? '1px solid rgba(28, 25, 21, 0.14)' : '1px solid rgba(244, 241, 234, 0.14)'),
              }}
            >
              {unreadOnly ? `✓ Unread Only (${unreadCount})` : `Unread Only (${unreadCount})`}
            </button>
          )}
          {isModal && (
            <button
              type="button"
              onClick={() => setUnreadOnly((v) => !v)}
              className="interactive-press"
              style={{
                padding: '3px 8px',
                borderRadius: '999px',
                fontSize: '0.68rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: unreadOnly ? 'var(--brand-accent)' : 'transparent',
                color: unreadOnly ? '#FFFFFF' : (isLight ? '#6E655A' : '#9E9B95'),
                border: unreadOnly ? 'none' : (isLight ? '1px solid rgba(28, 25, 21, 0.16)' : '1px solid rgba(244, 241, 234, 0.16)'),
              }}
            >
              Unread
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="interactive-press"
              style={{
                background: isLight ? 'rgba(200, 90, 50, 0.10)' : 'rgba(235, 87, 56, 0.14)',
                border: isLight ? '1px solid rgba(200, 90, 50, 0.25)' : '1px solid rgba(235, 87, 56, 0.28)',
                borderRadius: '8px',
                padding: '4px 8px',
                color: isLight ? '#A33F1B' : '#F27257',
                fontSize: '0.69rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <CheckCheck size={12} /> Read all
            </button>
          )}
          {readCount > 0 && typeof clearReadNotifications === 'function' && (
            <button
              type="button"
              onClick={clearReadNotifications}
              className="interactive-press"
              title="Remove all read notifications"
              style={{
                background: 'transparent',
                border: isLight ? '1px solid rgba(28, 25, 21, 0.14)' : '1px solid rgba(244, 241, 234, 0.14)',
                borderRadius: '8px',
                padding: '4px 8px',
                color: isLight ? '#6E655A' : '#9E9B95',
                fontSize: '0.69rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <Trash2 size={11} /> Clear read
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (isModal && onClose) onClose();
              navigate.push('/settings');
            }}
            title="Notification preferences"
            aria-label="Notification preferences"
            className="interactive-press"
            style={{
              background: 'transparent',
              border: 'none',
              color: isLight ? '#6E655A' : '#9E9B95',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              padding: '4px'
            }}
          >
            <SlidersHorizontal size={15} />
          </button>
          {isModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="interactive-press"
              style={{
                background: 'transparent',
                border: 'none',
                color: isLight ? '#6E655A' : '#9E9B95',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                padding: '4px'
              }}
              title="Close"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* 3 Tabs: Inbox, Alerts, History */}
      <div style={{
        display: 'flex',
        borderBottom: isLight ? '1px solid rgba(28, 25, 21, 0.10)' : '1px solid #252525',
        background: isLight ? '#EFE9DE' : '#212121'
      }}>
        {[
          { id: 'inbox', label: 'Inbox', count: unreadCount },
          { id: 'alerts', label: 'Alerts', count: unreadAlertsCount, isAlert: true },
          { id: 'history', label: 'Older', count: 0 },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={{
                flex: 1,
                padding: '9px 8px',
                background: 'transparent',
                border: 'none',
                borderBottom: active
                  ? `2px solid ${tab.isAlert ? '#f59e0b' : (isLight ? '#C85A32' : '#EB5738')}`
                  : '2px solid transparent',
                color: active
                  ? (tab.isAlert ? (isLight ? '#b45309' : '#fbbf24') : (isLight ? '#A33F1B' : '#F27257'))
                  : (isLight ? '#6E655A' : '#9E9B95'),
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
              }}
            >
              {tab.isAlert && <Zap size={12} />}
              {tab.label}
              {tab.count > 0 && (
                <span style={{
                  fontSize: '0.62rem',
                  padding: '1px 5px',
                  borderRadius: '99px',
                  background: tab.isAlert ? '#d97706' : (isLight ? '#C85A32' : '#EB5738'),
                  color: '#ffffff',
                  fontWeight: 800,
                }}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Grouped List */}
      <div style={{ maxHeight: isModal ? 'min(440px, calc(100dvh - 230px))' : 'none', overflowY: isModal ? 'auto' : 'visible', background: isLight ? '#FFFFFF' : '#1B1B1B' }}>
        {isLoading ? (
          <div style={{ padding: '38px 16px', textAlign: 'center', color: isLight ? '#6E655A' : '#9E9B95', fontSize: '0.88rem' }}>
            Loading notifications...
          </div>
        ) : !user?.id ? (
          <div style={{ padding: '38px 16px', textAlign: 'center', color: isLight ? '#6E655A' : '#9E9B95' }}>
            <Bell size={32} style={{ opacity: 0.25, marginBottom: '10px' }} />
            <p style={{ margin: '0 0 8px', fontSize: '0.92rem', fontWeight: 700, color: isLight ? '#1C1915' : '#F4F1EA' }}>Sign in to view notifications</p>
            <button
              type="button"
              onClick={() => navigate.push('/login?redirect=%2Fnotifications')}
              className="btn btn-primary interactive-press"
              style={{ padding: '9px 18px', borderRadius: '99px', fontSize: '0.82rem', fontWeight: 700, color: '#FFFFFF' }}
            >
              Sign In
            </button>
          </div>
        ) : grouped.length === 0 ? (
          <div style={{ padding: '42px 16px', textAlign: 'center', color: isLight ? '#6E655A' : '#9E9B95' }}>
            <Bell size={32} style={{ opacity: 0.25, marginBottom: '10px', color: isLight ? '#C85A32' : 'inherit' }} />
            <p style={{ margin: '0 0 4px', fontSize: '0.92rem', fontWeight: 700, color: isLight ? '#1C1915' : '#F4F1EA' }}>
              {unreadOnly ? 'All caught up — zero unread!' : activeTab === 'alerts' ? 'No active alerts' : 'Your inbox is spotless'}
            </p>
            <p style={{ margin: 0, fontSize: '0.78rem', color: isLight ? '#6E655A' : '#9E9B95' }}>
              {unreadOnly
                ? 'Tap "Unread" above to view previously read updates.'
                : 'New event reminders, announcements, and replies will appear here.'}
            </p>
          </div>
        ) : (
          grouped.map((group) => (
            <div key={group.label}>
              <div
                style={{
                  padding: '7px 14px',
                  fontSize: '0.67rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: isLight ? '#6E655A' : '#8F8B85',
                  background: isLight ? '#FAF7F2' : '#161616',
                  borderBottom: isLight ? '1px solid rgba(28, 25, 21, 0.06)' : '1px solid rgba(244, 241, 234, 0.05)',
                }}
              >
                {group.label}
              </div>
              {group.items.map((n) => {
                const type = getNotificationType(n);
                const config = TYPE_CONFIG[type] || TYPE_CONFIG.default;
                const isAlertItem = type === 'alert' || type === 'broadcast' || type === 'reminder' || type === 'chapter';
                return (
                  <SwipeableNotificationItem
                    key={n.id}
                    n={n}
                    config={config}
                    isAlertItem={isAlertItem}
                    isLight={isLight}
                    onClick={handleNotificationClick}
                    onActionClick={handleOpenLink}
                    onMarkRead={markNotificationRead}
                    onDismiss={handleDismiss}
                  />
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Inline Post-Meetup Review Modal (opens instantly from Rate Meetup notifications) */}
      {reviewModalTarget?.event && (() => {
        const targetEv = reviewModalTarget.event;
        const targetComm = reviewModalTarget.community;
        const cid = targetComm?.id || targetEv.communityId;
        const hasExistingReview = Boolean(
          user?.id && cid && (reviews || []).some((r) => r.user_id === user.id && r.target_id === cid)
        );
        const nextEv = (events || [])
          .filter(
            (e) =>
              e?.id !== targetEv.id &&
              e.communityId === cid &&
              e.status !== 'cancelled' &&
              e.status !== 'proposed' &&
              isEventUpcoming(e)
          )
          .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))[0] || null;
        const evPath = getEventPath(targetEv, events);
        const rsvps = eventRsvps?.[targetEv.id] || [];
        const canAccessMedia = Boolean(
          user?.id &&
            (user.isAdmin ||
              user.ledCommunities?.includes(cid) ||
              rsvps.some((r) => r.userId === user.id && (r.status === 'going' || r.status === 'checked_in' || r.checkedIn || r.checked_in)))
        );

        return (
          <PostMeetupReviewModal
            isOpen={true}
            onClose={() => {
              setReviewModalTarget(null);
              if (isModal && onClose) onClose();
            }}
            event={targetEv}
            community={targetComm}
            events={events}
            nextCommunityEvent={nextEv}
            hasExistingReview={hasExistingReview}
            canAccessEventPhotos={canAccessMedia}
            onUploadMedia={
              canAccessMedia
                ? () => {
                    setReviewModalTarget(null);
                    if (isModal && onClose) onClose();
                    stashPendingPrompt(`${evPath}?prompt=photos`);
                    navigate.push(`${evPath}?prompt=photos`);
                  }
                : undefined
            }
            onSeeWhoYouMet={() => {
              setReviewModalTarget(null);
              if (isModal && onClose) onClose();
              navigate.push(`${evPath}#afterglow`);
            }}
          />
        );
      })()}
    </div>
  );
}
