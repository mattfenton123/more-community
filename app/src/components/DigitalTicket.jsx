"use client";
import { useEffect, useId, useRef, useState } from 'react';
import { X, CalendarBlank as Calendar, MapPin, Ticket, WifiSlash as WifiOff, CheckCircle as CheckCircle2, NavigationArrow as Navigation, DownloadSimple as Download, Sparkle as Sparkles, Users, Money as Banknote, Compass, ShieldCheck, ChatCircle as MessageCircle, Sun } from '@phosphor-icons/react';
import QRCode from 'qrcode';
import InfoExplainer from './InfoExplainer';
import BaseModal from './ui/BaseModal';
import { cleanLocationName, formatShareLocation, parseLocationCoords } from '../lib/location';
import { useAppContext } from '../context/AppContext';
import { extractVenuePerk, isCheckedInRsvp } from '../lib/inPersonGraph';

export default function DigitalTicket({ event, community, user, onClose, isCheckedIn: isCheckedInProp }) {
  const titleId = useId();
  const { eventRsvps } = useAppContext() || {};
  const myRsvp = (event?.id && user?.id ? eventRsvps?.[event.id] || [] : []).find(
    (r) => (r.userId || r.user_id) === user.id
  );
  const isCheckedIn = Boolean(isCheckedInProp || isCheckedInRsvp(myRsvp));
  const venuePerk = extractVenuePerk(event?.description);
  const canvasRef = useRef(null);
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [cachedQrUrl, setCachedQrUrl] = useState(null);

  // Monitor online / offline network status
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Generate QR Code & persist offline ticket pass
  useEffect(() => {
    if (!event || !user) return;

    const storageKey = `more_ticket_${event.id}_${user.id}`;
    
    // Check if we already cached this ticket locally
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.qrDataUrl) {
          setCachedQrUrl(parsed.qrDataUrl);
        }
      }
    } catch (err) {}

    if (canvasRef.current) {
      const ticketPayload = JSON.stringify({
        type: 'more_ticket',
        eventId: event.id,
        userId: user.id,
        userName: user.name || 'Member',
        eventTitle: event.title,
        communityId: event.communityId,
        date: event.date,
        time: event.time,
        ts: Date.now()
      });

      QRCode.toCanvas(canvasRef.current, ticketPayload, {
        width: 196,
        margin: 2,
        color: {
          dark: '#111111',
          light: '#FFFFFF'
        }
      }, (err) => {
        if (!err && canvasRef.current) {
          try {
            const dataUrl = canvasRef.current.toDataURL('image/png');
            setCachedQrUrl(dataUrl);

            // Save complete ticket record to localStorage for 100% offline trail access
            const ticketRecord = {
              id: `${event.id}_${user.id}`,
              eventId: event.id,
              userId: user.id,
              userName: user.name || 'Member',
              eventTitle: event.title,
              date: event.date,
              time: event.time,
              location: event.location,
              meetingPoint: event.meetingPoint || '',
              communityName: community?.name || event.communityName || 'More Community',
              communityImage: community?.image || event.image || '/logo.png',
              collabCommunityIds: event.collabCommunityIds || [],
              qrDataUrl: dataUrl,
              cachedAt: new Date().toISOString()
            };

            localStorage.setItem(storageKey, JSON.stringify(ticketRecord));

            // Also maintain master offline tickets registry
            const registry = JSON.parse(localStorage.getItem('more_offline_tickets_index') || '[]');
            if (!registry.includes(storageKey)) {
              registry.unshift(storageKey);
              localStorage.setItem('more_offline_tickets_index', JSON.stringify(registry.slice(0, 30)));
            }
          } catch (e) {
            console.warn('Could not cache ticket locally:', e);
          }
        }
      });
    }
  }, [event, user, community]);

  if (!event || !user) return null;

  const handleSaveToWallet = () => {
    if (!cachedQrUrl) return;
    try {
      const link = document.createElement('a');
      link.download = `more-pass-${event.title.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}.png`;
      link.href = cachedQrUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('Pass Saved!', { body: `${event.title} digital pass saved for offline access.` });
      }
    } catch (e) {
      console.warn('Wallet save:', e);
    }
  };

  const parsedPin = parseLocationCoords(event.location) || (event.lat && event.lng ? { lat: event.lat, lng: event.lng } : null);
  const cleanTicketLoc = formatShareLocation(event.location, 'See map directions');
  const mapsPinLine = parsedPin ? `\n🗺️ Map Pin: https://maps.google.com/?q=${Number(parsedPin.lat).toFixed(5)},${Number(parsedPin.lng).toFixed(5)}` : '';
  const emergencyCoordsText = `${event.title}\n📍 Location: ${event.meetingPoint ? event.meetingPoint + ' (' + cleanTicketLoc + ')' : cleanTicketLoc}\n🧭 GPS: ${parsedPin ? `${Number(parsedPin.lat).toFixed(5)}, ${Number(parsedPin.lng).toFixed(5)}` : cleanTicketLoc}${mapsPinLine}\n👤 Attendee: ${user.name || 'Member'}${event.guestName ? ' (+1 ' + event.guestName + ')' : ''}`;

  const handleCopyEmergencyInfo = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(emergencyCoordsText);
      setCopiedCoords(true);
      setTimeout(() => setCopiedCoords(false), 2500);
    }
  };

  const resolvedWhatsApp = event?.whatsappGroup || (event?.description?.match(/\[WhatsApp: ([^\]]+)\]/)?.[1] || '') || community?.whatsapp_group || null;

  const handleCopyDirections = () => {
    const textToCopy = `${event.title}\n📍 Meeting Point: ${event.meetingPoint || cleanTicketLoc}\n📅 ${event.date} at ${event.time}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(textToCopy);
      setCopiedCoords(true);
      setTimeout(() => setCopiedCoords(false), 2500);
    }
  };

  const handleDownloadTicket = () => {
    if (cachedQrUrl) {
      const a = document.createElement('a');
      a.href = cachedQrUrl;
      a.download = `ticket-${event.title.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${parsedPin ? `${parsedPin.lat},${parsedPin.lng}` : encodeURIComponent(cleanLocationName(event.location) || 'Tunbridge Wells')}`;

  return (
    <BaseModal
      isOpen={Boolean(event && user)}
      onClose={onClose}
      size="sm"
      variant="custom"
      closedby="any"
      ariaLabelledBy={titleId}
    >
      <div
        className="more-modal-card"
        style={{
          width: '100%',
          maxHeight: '92dvh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Zero-Signal Offline Ready + Outdoor Brightness Banner */}
        <div
          style={{
            padding: '10px 16px',
            background: isOffline ? 'rgba(224, 72, 72, 0.16)' : 'var(--brand-accent-soft)',
            borderBottom: '1px solid var(--hairline-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            fontSize: '0.74rem',
            fontWeight: 700,
            color: isOffline ? 'var(--red-400)' : 'var(--brand-accent)',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {isOffline ? <WifiOff size={13} /> : <CheckCircle2 size={13} />}
            <span>{isOffline ? 'Offline Mode Active' : 'Offline-Ready Pass'}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--ink-secondary)', fontWeight: 600 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.7rem' }}>
              <Sun size={12} /> Raise brightness outdoors
            </span>
            <InfoExplainer explainerKey="member_ticket" size={12} />
          </div>
        </div>

        {/* Ticket Header */}
        <div
          style={{
            padding: '16px 16px 12px 22px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '12px',
            flexShrink: 0,
          }}
        >
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                color: isCheckedIn ? 'var(--brand-secondary)' : 'var(--brand-accent)',
                fontSize: '0.75rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                marginBottom: '4px',
              }}
            >
              {isCheckedIn ? <ShieldCheck size={14} /> : <Ticket size={14} />}
              {isCheckedIn ? 'Verified Checked-In Pass' : 'Official Event Pass'}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {community?.image && (
                <img src={community.image} alt="" style={{ width: '18px', height: '18px', borderRadius: '50%', objectFit: 'cover' }} />
              )}
              <span style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem', fontWeight: 600 }}>
                {community?.name || 'More Community'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="more-modal-close"
            aria-label="Close event pass"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Ticket Body */}
        <div
          style={{
            flex: '1 1 auto',
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            paddingBottom: 'max(18px, env(safe-area-inset-bottom))',
          }}
        >
          {/* Verified Check-In & Local Venue Perk Banner */}
          {(isCheckedIn || venuePerk) && (
            <div style={{ padding: '0 22px 12px' }}>
              <div
                style={{
                  padding: '11px 14px',
                  borderRadius: '14px',
                  background: isCheckedIn ? 'var(--brand-secondary-soft)' : 'rgba(217, 155, 61, 0.14)',
                  border: isCheckedIn
                    ? '1px solid rgba(58, 142, 118, 0.45)'
                    : '1px dashed rgba(217, 155, 61, 0.45)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: isCheckedIn ? 'var(--brand-secondary)' : 'var(--amber-500)',
                  }}
                >
                  <Sparkles size={13} />
                  {isCheckedIn ? 'Checked In · Verified Attendee' : 'Venue Perk — Unlocks on Check-In'}
                </div>
                {venuePerk ? (
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--ink-primary)', lineHeight: 1.35 }}>
                    {venuePerk}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.35 }}>
                    Show this live verified pass to your host or venue partner.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Co-Host Badge if joint event */}
          {event.collabCommunityIds && event.collabCommunityIds.length > 0 && (
            <div style={{ padding: '0 22px 12px' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '4px 10px',
                  borderRadius: '99px',
                  background: 'rgba(56,189,248,0.12)',
                  border: '1px solid rgba(56,189,248,0.25)',
                  fontSize: '0.72rem',
                  color: 'var(--ink-primary)',
                  fontWeight: 600,
                }}
              >
                <Users size={12} /> Joint Community Co-Host Event
              </div>
            </div>
          )}

          {/* Event Info */}
          <div style={{ padding: '0 22px 14px' }}>
            <h1
              id={titleId}
              style={{
                fontFamily: 'var(--font-heading)',
                fontSize: '1.35rem',
                color: 'var(--ink-primary)',
                margin: '0 0 12px 0',
                lineHeight: 1.25,
              }}
            >
              {event.title}
            </h1>

            {/* Guest Pass indicator */}
            {(event.guestName || user?.guestName) && (
              <div style={{ marginBottom: '10px' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '3px 10px',
                    borderRadius: '99px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                  }}
                >
                  <Users size={12} /> Includes +1 Guest: {event.guestName || user?.guestName}
                </span>
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--ink-secondary)', fontSize: '0.88rem' }}>
                <Calendar size={15} color="var(--brand-accent)" />
                <span>
                  {event.date} • {event.time}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', color: 'var(--ink-secondary)', fontSize: '0.88rem' }}>
                <MapPin size={15} color="var(--brand-accent)" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <span>{formatShareLocation(event.location, 'Location TBA')}</span>
                  {event.meetingPoint && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--brand-accent)', marginTop: '2px', fontWeight: 600 }}>
                      Meeting point: {event.meetingPoint}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {event.ticketPrice > 0 && (
              <div style={{ marginTop: '12px' }}>
                {event.isCashOnArrival || event.ticketType === 'cash_on_arrival' ? (
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 12px',
                      borderRadius: '99px',
                      background: 'rgba(217, 155, 61, 0.16)',
                      border: '1px solid rgba(217, 155, 61, 0.4)',
                      color: 'var(--amber-500)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                    }}
                  >
                    <Banknote size={14} /> Cash Due at Door: £{event.ticketPrice.toFixed(2)}
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 12px',
                      borderRadius: '99px',
                      background: 'var(--brand-accent-soft)',
                      border: '1px solid rgba(235, 87, 56, 0.35)',
                      color: 'var(--brand-accent)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                    }}
                  >
                    <CheckCircle2 size={14} /> Paid Online &bull; £{event.ticketPrice.toFixed(2)}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Perforated Divider */}
          <div style={{ position: 'relative', height: '20px' }}>
            <div style={{ borderTop: '2px dashed var(--hairline-border-strong)', position: 'absolute', left: '18px', right: '18px', top: '50%' }} />
          </div>

          {/* High-Contrast Black-on-White QR Code Section (Outdoor Sunlight Scannable) */}
          <div style={{ padding: '10px 22px 6px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div
              style={{
                background: '#FFFFFF',
                borderRadius: '18px',
                padding: '12px',
                border: '1px solid rgba(0, 0, 0, 0.08)',
                marginBottom: '12px',
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '220px',
                minWidth: '220px',
              }}
            >
              <canvas ref={canvasRef} style={{ display: 'block', borderRadius: '8px' }} />
            </div>
            <div style={{ textAlign: 'center', marginBottom: '14px' }}>
              <div style={{ color: 'var(--ink-primary)', fontWeight: 700, fontSize: '0.96rem' }}>{user.name || 'Member'}</div>
              <div style={{ color: 'var(--ink-muted)', fontSize: '0.78rem', marginTop: '2px' }}>
                Present this code to your host at check-in
              </div>
            </div>

            {/* Wallet Pass Download Button */}
            <div style={{ width: '100%', marginBottom: '8px' }}>
              <button
                type="button"
                onClick={handleSaveToWallet}
                className="interactive-press"
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '11px 14px',
                  minHeight: '44px',
                  borderRadius: '12px',
                  background: 'var(--brand-accent-soft)',
                  border: '1px solid rgba(235, 87, 56, 0.35)',
                  color: 'var(--brand-accent)',
                  cursor: 'pointer',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                }}
              >
                <Download size={14} /> Save Pass to Device (Offline Ready)
              </button>
            </div>

            {/* Unlocked WhatsApp Carpool & Chat for Ticket Holders */}
            {resolvedWhatsApp && (
              <div style={{ width: '100%', marginBottom: '8px' }}>
                <a
                  href={resolvedWhatsApp.startsWith('http') ? resolvedWhatsApp : `https://${resolvedWhatsApp}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="interactive-press"
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '11px 14px',
                    minHeight: '44px',
                    borderRadius: '12px',
                    background: 'var(--brand-secondary-soft)',
                    border: '1px solid rgba(58, 142, 118, 0.4)',
                    color: 'var(--brand-secondary)',
                    textDecoration: 'none',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                  }}
                >
                  <MessageCircle size={14} /> Join WhatsApp Carpool & Group Chat
                </a>
              </div>
            )}

            {/* Quick Actions for Outdoor Trails */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', width: '100%' }}>
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="interactive-press"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '10px 12px',
                  minHeight: '42px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)',
                  textDecoration: 'none',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                }}
              >
                <Navigation size={13} color="var(--brand-accent)" /> Directions
              </a>

              <button
                type="button"
                onClick={handleCopyEmergencyInfo}
                className="interactive-press"
                title="Copy GPS coordinates and meeting landmark for SMS sharing when there is zero mobile data"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '10px 12px',
                  minHeight: '42px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                }}
              >
                {copiedCoords ? (
                  <>
                    <CheckCircle2 size={13} color="var(--brand-secondary)" />
                    <span style={{ color: 'var(--brand-secondary)' }}>Copied SMS!</span>
                  </>
                ) : (
                  <>
                    <Compass size={13} color="var(--brand-accent)" />
                    <span>Copy GPS (SMS)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </BaseModal>
  );
}
