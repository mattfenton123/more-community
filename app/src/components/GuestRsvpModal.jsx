"use client";
import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Check, CalendarBlank as Calendar, MapPin, Users, ShareNetwork as Share2, Ticket, ArrowRight, ChatCircle as MessageCircle, ShieldCheck, Money as Banknote, Sparkle as Sparkles, FirstAidKit as HeartPulse } from '@phosphor-icons/react';
import { getGoogleCalendarUrl, generateIcsDataUri } from '../lib/calendarInvite';
import { useAppContext } from '../context/AppContext';
import { getEventUrl, SITE_ORIGIN } from '../lib/eventLinks';
import { formatShareLocation } from '../lib/location';
import { hasCommunityModule, getEffectiveWaiverText } from '../lib/communityExtras';
import BaseModal from './ui/BaseModal';

const InstallAppPromptCard = dynamic(() => import('./InstallAppPromptCard'), { ssr: false });

const inputStyle = {
  width: '100%',
  padding: '11px 13px',
  borderRadius: '11px',
  border: '1px solid var(--hairline-border-strong)',
  background: 'var(--surface-elevated)',
  color: 'var(--ink-primary)',
  fontSize: '0.9rem',
  fontFamily: 'inherit',
};

export default function GuestRsvpModal({ event, community = null, isOpen, onClose, onSuccess, walkInMode = false, aiPrefill = null }) {
  const { theme, refreshData } = useAppContext();
  const isLight = theme === 'light';

  const [name, setName] = useState(aiPrefill?.name || '');
  const [email, setEmail] = useState(aiPrefill?.email || '');
  const [hasPlusOne, setHasPlusOne] = useState(Boolean(aiPrefill?.plusOneName));
  const [guestName, setGuestName] = useState(aiPrefill?.plusOneName || '');
  const [guestEmail, setGuestEmail] = useState('');
  const [answer, setAnswer] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [waiverAccepted, setWaiverAccepted] = useState(false);
  const [photoOptOut, setPhotoOptOut] = useState(false);
  const [walkInPayMethod, setWalkInPayMethod] = useState('cash_pending');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [confirmedData, setConfirmedData] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!aiPrefill) return;
    if (aiPrefill.name) setName((prev) => prev || aiPrefill.name);
    if (aiPrefill.email) setEmail((prev) => prev || aiPrefill.email);
    if (aiPrefill.plusOneName) {
      setHasPlusOne(true);
      setGuestName((prev) => prev || aiPrefill.plusOneName);
    }
  }, [aiPrefill]);

  if (!isOpen || !event) return null;

  const rsvpQuestion = event.rsvpQuestion || (event.description?.match(/\[RSVP Question: ([^\]]+)\]/)?.[1] || '');
  const requiresClubWaiver = Boolean(
    hasCommunityModule(community, 'waiver') || community?.require_waiver
  );
  const effectiveWaiverText = requiresClubWaiver ? getEffectiveWaiverText(community) : '';
  const requiresEmergencyContact = Boolean(
    event.requireEmergencyContact ||
      event.require_emergency_contact ||
      (event.description && event.description.includes('[Emergency Contact Required]'))
  );
  const ticketPrice = Number(event.ticketPrice || event.ticket_price || 0);
  const isDirty = !confirmedData && Boolean(name.trim() || email.trim() || guestName.trim() || answer.trim() || emergencyContactName.trim() || emergencyContactPhone.trim());

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setError('Please provide your name and email address.');
      return;
    }
    if (requiresEmergencyContact) {
      const digits = emergencyContactPhone.replace(/[^0-9+]/g, '');
      if (!emergencyContactName.trim() || digits.length < 6) {
        setError('Please enter an emergency contact name and valid phone number for this event.');
        return;
      }
    }
    if ((walkInMode || requiresClubWaiver) && !waiverAccepted) {
      setError('Please confirm the safety & participation waiver before reserving your spot.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/events/guest-rsvp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: event.id,
          name: name.trim(),
          email: email.trim(),
          guestName: hasPlusOne ? guestName.trim() : null,
          guestEmail: hasPlusOne ? guestEmail.trim() : null,
          answer: answer.trim() || null,
          emergencyContactName: emergencyContactName.trim() || null,
          emergencyContactPhone: emergencyContactPhone.trim() || null,
          isWalkIn: walkInMode,
          checkInNow: walkInMode,
          paymentMethod: walkInMode ? (ticketPrice > 0 ? walkInPayMethod : 'free') : 'free',
          cashAmount: ticketPrice,
          waiverAccepted: walkInMode || requiresClubWaiver ? waiverAccepted : false,
          photoOptOut: requiresClubWaiver ? photoOptOut : false,
          waiverRecordedBy: walkInMode ? 'self_qr' : 'guest_rsvp',
          aiReferralSource: aiPrefill?.source || null,
        }),
      });

      const rawText = await res.text();
      let data = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = {
            error: res.ok
              ? 'Unexpected response from server. Please try again.'
              : `Request failed (${res.status}). Please try again.`,
          };
        }
      }
      if (!res.ok || data.error) {
        throw new Error(data.error || `Failed to submit RSVP (${res.status}).`);
      }

      setConfirmedData(data);
      if (refreshData) refreshData();
      if (onSuccess) onSuccess(data);
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : SITE_ORIGIN;
  const eventLink = event?.id
    ? getEventUrl(event, { origin })
    : typeof window !== 'undefined'
      ? window.location.href
      : SITE_ORIGIN;

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(eventLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };
  const shareText = encodeURIComponent(`I'm going to ${event.title} on ${event.date}! Come along with me: ${eventLink}`);
  const whatsappUrl = `https://api.whatsapp.com/send?text=${shareText}`;
  const googleCalUrl = getGoogleCalendarUrl(event);
  const icsDataUri = generateIcsDataUri(event);

  const modalTitle = confirmedData
    ? walkInMode
      ? "You're Checked In!"
      : "You're Going!"
    : walkInMode
      ? 'Quick Walk-In Check-In'
      : 'Reserve Your Spot';

  const modalEyebrow = confirmedData
    ? walkInMode
      ? 'Check-In Confirmed'
      : 'Pass Confirmed'
    : event.title;

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      closedby={isLoading || isDirty ? 'none' : 'any'}
      preventClose={isLoading}
      dirtyGuard={isDirty && !isLoading}
      eyebrow={modalEyebrow}
      title={modalTitle}
      icon={confirmedData ? <Check size={20} strokeWidth={3} /> : <Ticket size={19} />}
      footer={
        confirmedData ? (
          <button
            type="button"
            onClick={onClose}
            className="btn btn-primary interactive-press"
            style={{ width: '100%', padding: '12px', minHeight: '44px', borderRadius: '12px', fontWeight: 700, fontSize: '0.9rem' }}
          >
            Done
          </button>
        ) : (
          <button
            type="submit"
            form="guest-rsvp-form"
            disabled={isLoading}
            className="btn btn-primary interactive-press"
            style={{
              width: '100%',
              padding: '13px 16px',
              minHeight: '46px',
              borderRadius: '12px',
              fontWeight: 800,
              fontSize: '0.94rem',
              cursor: isLoading ? 'wait' : 'pointer',
              opacity: isLoading ? 0.72 : 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            {isLoading
              ? walkInMode
                ? 'Checking In...'
                : 'Reserving...'
              : walkInMode
                ? 'Complete Walk-In Check-In →'
                : 'Confirm Spot & Get Meeting Point →'}
          </button>
        )
      }
    >
      {confirmedData ? (
        /* STEP 2: TIGHTENED 2-CARD CONFIRMATION VIEW (fits above fold on 390px) */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* Card 1: Pass + Meeting Point */}
          <div
            style={{
              background: 'var(--brand-accent-soft)',
              border: '1px solid rgba(235, 87, 56, 0.3)',
              borderRadius: '16px',
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span
                style={{
                  padding: '3px 10px',
                  borderRadius: '8px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border)',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  color: 'var(--brand-accent)',
                }}
              >
                {confirmedData.ticketNumber}
              </span>
              {confirmedData.waiverAcceptedAt && (
                <span
                  style={{
                    padding: '3px 9px',
                    borderRadius: '8px',
                    background: 'var(--brand-secondary-soft)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: 'var(--brand-secondary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <ShieldCheck size={12} /> Safety Waiver Logged
                </span>
              )}
            </div>

            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
              {walkInMode ? 'Check-in, waiver & club invite sent to ' : 'Confirmation pass emailed to '}
              <strong style={{ color: 'var(--ink-primary)' }}>{confirmedData.attendeeEmail}</strong>.
            </p>

            <div
              style={{
                paddingTop: '10px',
                borderTop: '1px solid var(--hairline-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px',
              }}
            >
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--brand-accent)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <MapPin size={12} /> Meeting Point
              </div>
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                {formatShareLocation(event.location, 'Location on event page')}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                {event.date} at {event.time}
              </div>
            </div>
          </div>

          {/* Card 2: Quick Actions (Calendar · Share · Join Community) */}
          <div
            style={{
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
              borderRadius: '16px',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <a
                href={googleCalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="interactive-press"
                style={{
                  padding: '10px 10px',
                  borderRadius: '10px',
                  background: 'var(--brand-accent)',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Calendar size={14} /> Google Cal
              </a>
              <a
                href={icsDataUri}
                download={`${event.title || 'event'}.ics`}
                className="interactive-press"
                style={{
                  padding: '10px 10px',
                  borderRadius: '10px',
                  background: 'var(--surface-card)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--hairline-border-strong)',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Calendar size={14} /> Apple / Outlook
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="interactive-press"
                style={{
                  background: '#16a34a',
                  color: '#ffffff',
                  textDecoration: 'none',
                  padding: '10px 10px',
                  borderRadius: '10px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <MessageCircle size={14} /> Invite via WhatsApp
              </a>
              <button
                type="button"
                onClick={handleCopyLink}
                className="interactive-press"
                style={{
                  background: 'var(--surface-card)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--hairline-border-strong)',
                  padding: '10px 10px',
                  borderRadius: '10px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                }}
              >
                <Share2 size={13} /> {copiedLink ? '✓ Copied' : 'Copy Link'}
              </button>
            </div>

            {walkInMode && (
              <a
                href={`/login?signup=1&email=${encodeURIComponent(confirmedData.attendeeEmail || '')}&name=${encodeURIComponent(confirmedData.attendeeName || '')}${event.communityId ? `&joinCommunity=${encodeURIComponent(event.communityId)}` : ''}`}
                className="interactive-press"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: 'var(--brand-secondary-soft)',
                  border: '1px solid rgba(58, 142, 118, 0.35)',
                  color: 'var(--brand-secondary)',
                  fontSize: '0.83rem',
                  fontWeight: 800,
                  textDecoration: 'none',
                }}
              >
                Join {community?.name || 'this Community'} on More <ArrowRight size={14} />
              </a>
            )}
          </div>

          <InstallAppPromptCard compact isLight={isLight} />
        </div>
      ) : (
        /* STEP 1: GUEST RSVP INPUT FORM */
        <form id="guest-rsvp-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
            Enter your details to receive your digital pass and exact meeting point — no password required.
          </p>

          {aiPrefill && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'var(--brand-secondary-soft)',
                border: '1px solid rgba(58, 142, 118, 0.32)',
                color: 'var(--brand-secondary)',
                fontSize: '0.78rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <Sparkles size={15} style={{ flexShrink: 0 }} />
              <span>Pre-filled from your AI assistant — review and tap confirm below.</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              style={{
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: 'var(--red-400)',
                fontSize: '0.82rem',
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="guest-rsvp-name"
              style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '5px' }}
            >
              Your Full Name *
            </label>
            <input
              id="guest-rsvp-name"
              name="name"
              type="text"
              autoComplete="name"
              required
              autoFocus
              placeholder="e.g. Sarah Jenkins"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label
              htmlFor="guest-rsvp-email"
              style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '5px' }}
            >
              Email Address *
            </label>
            <input
              id="guest-rsvp-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={inputStyle}
            />
            <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', marginTop: '4px', display: 'block' }}>
              We&apos;ll email your pass &amp; meeting point instantly.
            </span>
          </div>

          {/* Emergency Contact (ICE) — shown when enabled by event leader */}
          {requiresEmergencyContact && (
            <div
              style={{
                background: 'rgba(235, 87, 56, 0.08)',
                border: '1px solid rgba(235, 87, 56, 0.3)',
                borderRadius: '12px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 800, color: 'var(--brand-accent)' }}>
                <HeartPulse size={15} /> Emergency Contact (Required by Host)
              </div>
              <p style={{ margin: 0, fontSize: '0.73rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                Shared privately with the event leader only in case something goes wrong.
              </p>
              <input
                id="guest-rsvp-ice-name"
                name="emergencyContactName"
                type="text"
                autoComplete="off"
                required
                placeholder="Emergency contact full name *"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                style={{ ...inputStyle, background: 'var(--surface-card)', fontSize: '0.86rem' }}
              />
              <input
                id="guest-rsvp-ice-phone"
                name="emergencyContactPhone"
                type="tel"
                inputMode="tel"
                autoComplete="off"
                required
                placeholder="Emergency contact phone number *"
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
                style={{ ...inputStyle, background: 'var(--surface-card)', fontSize: '0.86rem' }}
              />
            </div>
          )}

          {/* +1 Guest Pass */}
          <div
            style={{
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
              borderRadius: '12px',
              padding: '12px',
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Users size={16} color="var(--brand-accent)" />
                <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                  Bring a friend (+1 Guest Pass)?
                </span>
              </div>
              <input
                type="checkbox"
                checked={hasPlusOne}
                onChange={(e) => setHasPlusOne(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: 'var(--brand-accent)', cursor: 'pointer' }}
              />
            </label>

            {hasPlusOne && (
              <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <input
                  id="guest-rsvp-plusone-name"
                  name="guestName"
                  type="text"
                  placeholder="Friend's Name"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  style={{ ...inputStyle, background: 'var(--surface-card)', fontSize: '0.86rem' }}
                />
                <input
                  id="guest-rsvp-plusone-email"
                  name="guestEmail"
                  type="email"
                  inputMode="email"
                  placeholder="Friend's Email (to send them the meeting point)"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  style={{ ...inputStyle, background: 'var(--surface-card)', fontSize: '0.86rem' }}
                />
              </div>
            )}
          </div>

          {/* Host's Custom Micro-Question */}
          {rsvpQuestion && (
            <div>
              <label
                htmlFor="guest-rsvp-answer"
                style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '5px' }}
              >
                Host Question: &ldquo;{rsvpQuestion}&rdquo;
              </label>
              <input
                id="guest-rsvp-answer"
                name="answer"
                type="text"
                placeholder="Your answer (optional)"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                style={inputStyle}
              />
            </div>
          )}

          {/* Walk-In Payment & Required Club Digital Waiver */}
          {(walkInMode || requiresClubWaiver) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {walkInMode && ticketPrice > 0 && (
                <div
                  style={{
                    padding: '12px',
                    borderRadius: '12px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border)',
                  }}
                >
                  <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--ink-primary)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Banknote size={14} color="var(--brand-secondary)" /> Walk-In Ticket (£{ticketPrice})
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {[
                      { id: 'cash_pending', label: `Paying £${ticketPrice} Cash to Host` },
                      { id: 'free', label: 'Free First Taster / Invited' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setWalkInPayMethod(opt.id)}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '999px',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          background: walkInPayMethod === opt.id ? 'var(--brand-secondary)' : 'var(--surface-card)',
                          color: walkInPayMethod === opt.id ? '#FFFFFF' : 'var(--ink-secondary)',
                          border:
                            walkInPayMethod === opt.id
                              ? '1px solid var(--brand-secondary)'
                              : '1px solid var(--hairline-border-strong)',
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {requiresClubWaiver && effectiveWaiverText && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: '11px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border)',
                    fontSize: '0.75rem',
                    color: 'var(--ink-secondary)',
                    lineHeight: 1.5,
                    maxHeight: '130px',
                    overflowY: 'auto',
                  }}
                >
                  <div style={{ fontWeight: 800, color: 'var(--ink-primary)', marginBottom: '4px', fontSize: '0.74rem' }}>
                    🛡️ {community?.name || 'Club'} Participation Waiver
                  </div>
                  {effectiveWaiverText}
                </div>
              )}

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  padding: '12px',
                  borderRadius: '12px',
                  background: waiverAccepted ? 'var(--brand-secondary-soft)' : 'var(--brand-accent-soft)',
                  border: waiverAccepted
                    ? '1px solid rgba(58, 142, 118, 0.4)'
                    : '1px solid rgba(235, 87, 56, 0.3)',
                  fontSize: '0.78rem',
                  color: 'var(--ink-primary)',
                  cursor: 'pointer',
                  lineHeight: 1.45,
                }}
              >
                <input
                  type="checkbox"
                  checked={waiverAccepted}
                  onChange={(e) => setWaiverAccepted(e.target.checked)}
                  style={{ marginTop: '3px', width: '16px', height: '16px', accentColor: 'var(--brand-secondary)' }}
                />
                <span>
                  <strong style={{ color: 'var(--brand-secondary)' }}>
                    {requiresClubWaiver
                      ? 'Club Safety Waiver & Acknowledgement (Required):'
                      : 'Health & Safety Participation Acknowledgement (Required):'}
                  </strong>{' '}
                  {requiresClubWaiver
                    ? 'I have read and agree to the club participation waiver above, confirm my participation is voluntary, and understand my full name above serves as my digital signature.'
                    : "I confirm my participation is voluntary and I am in suitable health to take part. I agree to follow the host's safety guidelines and consent to my attendance being logged on the host's safety register."}
                </span>
              </label>

              {requiresClubWaiver && (
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '9px',
                    padding: '9px 12px',
                    borderRadius: '11px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border)',
                    fontSize: '0.76rem',
                    color: 'var(--ink-secondary)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={photoOptOut}
                    onChange={(e) => setPhotoOptOut(e.target.checked)}
                    style={{ width: '15px', height: '15px' }}
                  />
                  <span>📷 Prefer not to appear in club photos / social media (shown discreetly to hosts only)</span>
                </label>
              )}
            </div>
          )}
        </form>
      )}
    </BaseModal>
  );
}
