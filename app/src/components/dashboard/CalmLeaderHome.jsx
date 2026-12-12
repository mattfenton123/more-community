"use client";
import React, { useState, useMemo } from 'react';
import {
  CalendarBlank as Calendar,
  Plus,
  DownloadSimple as Download,
  Flame,
  ChatCircle as MessageCircle,
  Copy,
  Check,
  QrCode,
  Users,
  Broadcast as Radio,
  Sparkle as Sparkles,
  ArrowRight,
  MapPin,
  Clock,
} from '@phosphor-icons/react';
import { isEventUpcoming, parseEventDateTime } from '../../lib/calendar';
import { getCommunitySlug } from '../../lib/communityLinks';
import { SITE_ORIGIN, getEventPath } from '../../lib/eventLinks';
import { cleanLocationName } from '../../lib/location';
import { isCommunityFirstTimer } from '../../lib/inPersonGraph';

export default function CalmLeaderHome({
  community,
  communities = [],
  communityEvents = [],
  events = [],
  eventRsvps = {},
  memberList = [],
  onCreateEvent,
  onOpenImporter,
  onOpenClubQR,
  onOpenEventDay,
  onOpenPeople,
  onSwitchToPro,
  router,
  toast,
}) {
  const [copiedLink, setCopiedLink] = useState(false);

  const nextEvent = useMemo(() => {
    const upcoming = (communityEvents || [])
      .filter((e) => e.status !== 'cancelled' && e.status !== 'proposed' && isEventUpcoming(e))
      .sort(
        (a, b) =>
          (parseEventDateTime(a.date, a.time)?.getTime() || 0) -
          (parseEventDateTime(b.date, b.time)?.getTime() || 0)
      );
    return upcoming[0] || null;
  }, [communityEvents]);

  const nextEventRsvps = useMemo(() => {
    if (!nextEvent?.id) return [];
    return (eventRsvps?.[nextEvent.id] || []).filter(
      (r) => r.status !== 'declined' && r.status !== 'waitlist'
    );
  }, [nextEvent, eventRsvps]);

  const firstTimerCount = useMemo(() => {
    if (!nextEvent?.id) return 0;
    return nextEventRsvps.filter((r) =>
      isCommunityFirstTimer(r.userId || r.user_id, nextEvent.communityId, nextEvent.id, events, eventRsvps)
    ).length;
  }, [nextEvent, nextEventRsvps, events, eventRsvps]);

  const clubUrl = `${SITE_ORIGIN}/community/${getCommunitySlug(community, communities)}`;
  const shareUrl = nextEvent ? `${SITE_ORIGIN}${getEventPath(nextEvent, events)}` : clubUrl;
  const whatsappInviteText = nextEvent
    ? `Hey! Come along to "${nextEvent.title}" with ${community.name} on ${nextEvent.date}${
        nextEvent.time ? ` at ${nextEvent.time}` : ''
      } 👋 Tap to RSVP (no password needed): ${shareUrl}`
    : `Hey! Join ${community.name} on More Community to see our upcoming local meetups 👋 ${clubUrl}`;

  const whatsappHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(whatsappInviteText)}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      toast?.success('Invite link copied!', 'Paste it into WhatsApp, Instagram, or a text.');
      setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      toast?.info('Copy link', shareUrl);
    }
  };

  return (
    <div style={{ padding: '0 20px 44px', display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '1040px' }}>
      {/* Calm Welcome Banner */}
      <div
        style={{
          padding: '20px 22px',
          borderRadius: '20px',
          background: 'linear-gradient(135deg, rgba(235, 87, 56, 0.12) 0%, rgba(16, 185, 129, 0.08) 100%)',
          border: '1px solid var(--hairline-border-strong)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '14px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#10b981', marginBottom: '4px' }}>
            ✨ Calm Leader Mode · Just the 3 Essentials
          </div>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.3rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
            {community.name}
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
            {memberList.length} member{memberList.length === 1 ? '' : 's'} ·{' '}
            {nextEvent ? `Next meetup: ${nextEvent.title} (${nextEvent.date})` : 'Ready for your first meetup'}
          </p>
        </div>

        <button
          type="button"
          onClick={onSwitchToPro}
          className="interactive-press"
          style={{
            padding: '9px 14px',
            borderRadius: '11px',
            border: '1px solid var(--hairline-border-strong)',
            background: 'var(--surface-card)',
            color: 'var(--ink-primary)',
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          Show All Pro Tools <ArrowRight size={14} />
        </button>
      </div>

      {/* The 3 Calm Essential Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', gap: '14px' }}>
        {/* Card 1: Put Up Your Next Meetup */}
        <div
          style={{
            padding: '20px',
            borderRadius: '18px',
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border-strong)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(235, 87, 56, 0.14)', color: '#EB5738', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Calendar size={20} />
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#EB5738' }}>Step 1</div>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--ink-primary)' }}>Put Up a Meetup</div>
            </div>
          </div>

          <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--ink-secondary)', lineHeight: 1.5, flex: 1 }}>
            Post your next gathering in 30 seconds — or import existing dates straight from Spond, Eventbrite, or a flyer photo.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <button
              type="button"
              onClick={onCreateEvent}
              className="btn btn-primary interactive-press"
              style={{ width: '100%', minHeight: '46px', borderRadius: '12px', fontWeight: 800, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
            >
              <Plus size={16} /> New Event
            </button>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '7px' }}>
              <button
                type="button"
                onClick={onOpenImporter}
                className="btn btn-outline interactive-press"
                style={{ minHeight: '40px', borderRadius: '10px', fontSize: '0.76rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
              >
                <Download size={13} /> 60-Sec Import
              </button>
              <button
                type="button"
                onClick={() => router.push('/discover#ideas')}
                className="btn btn-outline interactive-press"
                style={{ minHeight: '40px', borderRadius: '10px', fontSize: '0.76rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
              >
                <Flame size={13} color="#EB5738" /> Suggest an Idea
              </button>
            </div>
          </div>
        </div>

        {/* Card 2: Fill the Room (Share to WhatsApp) */}
        <div
          style={{
            padding: '20px',
            borderRadius: '18px',
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border-strong)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(22, 163, 74, 0.14)', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <MessageCircle size={20} />
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#16a34a' }}>Step 2</div>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--ink-primary)' }}>Fill the Room</div>
            </div>
          </div>

          <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--ink-secondary)', lineHeight: 1.5, flex: 1 }}>
            People can RSVP in 1 tap with zero password needed. Drop your link into WhatsApp or print your club QR code.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="interactive-press"
              style={{
                width: '100%',
                minHeight: '46px',
                borderRadius: '12px',
                background: '#16a34a',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '0.86rem',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
              }}
            >
              <MessageCircle size={16} /> Share to WhatsApp
            </a>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '7px' }}>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="btn btn-outline interactive-press"
                style={{ minHeight: '40px', borderRadius: '10px', fontSize: '0.76rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
              >
                {copiedLink ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
                {copiedLink ? 'Copied!' : 'Copy Link'}
              </button>
              <button
                type="button"
                onClick={onOpenClubQR}
                className="btn btn-outline interactive-press"
                style={{ minHeight: '40px', borderRadius: '10px', fontSize: '0.76rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
              >
                <QrCode size={13} /> Club QR
              </button>
            </div>
          </div>
        </div>

        {/* Card 3: Who's Coming & Host Brief */}
        <div
          style={{
            padding: '20px',
            borderRadius: '18px',
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border-strong)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Users size={20} />
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#f59e0b' }}>Step 3</div>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--ink-primary)' }}>Who&rsquo;s Coming</div>
            </div>
          </div>

          {nextEvent ? (
            <div style={{ padding: '10px 12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', flex: 1 }}>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--ink-primary)', marginBottom: '4px' }}>
                {nextEvent.title}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', fontSize: '0.74rem', color: 'var(--ink-muted)', marginBottom: '8px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                  <Clock size={12} /> {nextEvent.date} {nextEvent.time || ''}
                </span>
                {nextEvent.location && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                    <MapPin size={12} /> {cleanLocationName(nextEvent.location)}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, padding: '3px 9px', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
                  ✓ {nextEventRsvps.length} going
                </span>
                {firstTimerCount > 0 && (
                  <span style={{ fontSize: '0.74rem', fontWeight: 800, padding: '3px 9px', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.16)', color: '#f59e0b' }}>
                    🌱 {firstTimerCount} first-timer{firstTimerCount === 1 ? '' : 's'}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--ink-secondary)', lineHeight: 1.5, flex: 1 }}>
              Once you publish an event, you’ll see who’s coming, first-timers to welcome, and a 1-tap Quick Plan Change button right here.
            </p>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <button
              type="button"
              onClick={onOpenEventDay}
              className="btn btn-outline interactive-press"
              style={{
                width: '100%',
                minHeight: '46px',
                borderRadius: '12px',
                fontWeight: 800,
                borderColor: 'rgba(245, 158, 11, 0.45)',
                color: '#f59e0b',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
              }}
            >
              <Radio size={15} /> Host Brief &amp; Plan Change
            </button>
            <button
              type="button"
              onClick={onOpenPeople}
              className="btn btn-outline interactive-press"
              style={{ width: '100%', minHeight: '40px', borderRadius: '10px', fontSize: '0.76rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
            >
              <Users size={13} /> View {memberList.length} Member{memberList.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>

      {/* Subtle footer switch */}
      <div style={{ textAlign: 'center', paddingTop: '6px' }}>
        <button
          type="button"
          onClick={onSwitchToPro}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--ink-muted)',
            fontSize: '0.8rem',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <Sparkles size={13} color="#EB5738" /> Need Stripe finance, custom emails, sponsors, or safety packs? Switch to Full Pro Tools →
        </button>
      </div>
    </div>
  );
}
