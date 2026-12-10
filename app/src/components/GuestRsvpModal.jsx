"use client";
import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Check, X, Calendar, MapPin, Users, Mail, User, Share2, ExternalLink, Ticket, ArrowRight, MessageCircle, ShieldCheck, Banknote, Sparkles } from 'lucide-react';
import { getGoogleCalendarUrl, generateIcsDataUri } from '../lib/calendarInvite';
import { useAppContext } from '../context/AppContext';
import { getEventUrl, SITE_ORIGIN } from '../lib/eventLinks';
import { formatShareLocation } from '../lib/location';

const InstallAppPromptCard = dynamic(() => import('./InstallAppPromptCard'), { ssr: false });

export default function GuestRsvpModal({ event, community = null, isOpen, onClose, onSuccess, walkInMode = false, aiPrefill = null }) {
  const { theme, refreshData } = useAppContext();
  const isLight = theme === 'light';

  const [name, setName] = useState(aiPrefill?.name || '');
  const [email, setEmail] = useState(aiPrefill?.email || '');
  const [hasPlusOne, setHasPlusOne] = useState(Boolean(aiPrefill?.plusOneName));
  const [guestName, setGuestName] = useState(aiPrefill?.plusOneName || '');
  const [guestEmail, setGuestEmail] = useState('');
  const [answer, setAnswer] = useState('');
  const [waiverAccepted, setWaiverAccepted] = useState(false);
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
  const ticketPrice = Number(event.ticketPrice || event.ticket_price || 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setError('Please provide your name and email address.');
      return;
    }
    if (walkInMode && !waiverAccepted) {
      setError('Please confirm the safety & participation waiver to check in.');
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
          isWalkIn: walkInMode,
          checkInNow: walkInMode,
          paymentMethod: walkInMode ? (ticketPrice > 0 ? walkInPayMethod : 'free') : 'free',
          cashAmount: ticketPrice,
          waiverAccepted: walkInMode ? waiverAccepted : false,
          waiverRecordedBy: 'self_qr',
          aiReferralSource: aiPrefill?.source || null,
        })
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
              : `Request failed (${res.status}). Please try again.`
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
  const eventLink = event?.id ? getEventUrl(event, { origin }) : (typeof window !== 'undefined' ? window.location.href : SITE_ORIGIN);

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(eventLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };
  const shareText = encodeURIComponent(`I'm going to ${event.title} on ${event.date}! Come along with me: ${eventLink}`);
  const whatsappUrl = `https://api.whatsapp.com/send?text=${shareText}`;
  const googleCalUrl = getGoogleCalendarUrl(event);
  const icsDataUri = generateIcsDataUri(event);

  return (
    <div 
      className="modal-overlay" 
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'rgba(0,0,0,0.75)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div 
        onClick={e => e.stopPropagation()}
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '480px',
          maxHeight: '90vh',
          borderRadius: '20px',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          background: isLight ? '#ffffff' : '#1B1B1B',
          border: isLight ? '1px solid rgba(0,0,0,0.1)' : '1px solid rgba(255,255,255,0.1)',
          boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
          animation: 'slideDownFade 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
          padding: 0
        }}
      >
        {/* Header */}
        <div style={{
          padding: '16px 20px',
          borderBottom: isLight ? '1px solid rgba(0,0,0,0.06)' : '1px solid rgba(255,255,255,0.06)',
          background: isLight ? '#F7F3EC' : 'rgba(0,0,0,0.2)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              background: 'rgba(217, 70, 40, 0.15)',
              color: '#C85A32',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Ticket size={16} />
            </div>
            <span style={{ fontSize: '0.9rem', fontWeight: 800, color: isLight ? '#1C1915' : '#ffffff' }}>
              {confirmedData
                ? walkInMode
                  ? 'Checked In!'
                  : 'Ticket Confirmed'
                : walkInMode
                  ? 'Quick Walk-In Check-In'
                  : 'Reserve Spot & Meeting Point'}
            </span>
          </div>
          <button 
            type="button" 
            onClick={onClose} 
            className="interactive-press"
            style={{ background: 'transparent', border: 'none', color: isLight ? '#6E655A' : 'var(--slate-400)', cursor: 'pointer', padding: '4px' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
          {confirmedData ? (
            /* STEP 2: CONFIRMATION & FLYWHEEL */
            <div>
              <div style={{ textAlign: 'center', padding: '12px 0 20px' }}>
                <div style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px'
                }}>
                  <Check size={32} strokeWidth={3} />
                </div>
                <h2 style={{ margin: '0 0 4px', fontSize: '1.25rem', color: isLight ? '#1C1915' : '#ffffff' }}>
                  {walkInMode ? "You're Checked In!" : "You're going!"}
                </h2>
                <p style={{ margin: 0, fontSize: '0.85rem', color: isLight ? '#6E655A' : 'var(--slate-400)' }}>
                  {walkInMode
                    ? <>Your check-in, waiver &amp; club invite have been sent to <strong>{confirmedData.attendeeEmail}</strong>.</>
                    : <>A confirmation ticket has been sent to <strong>{confirmedData.attendeeEmail}</strong>.</>}
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                  <span style={{ padding: '3px 10px', borderRadius: '6px', background: isLight ? '#EFE9DE' : 'rgba(255,255,255,0.06)', fontSize: '0.75rem', fontWeight: 700, color: '#C85A32' }}>
                    {confirmedData.ticketNumber}
                  </span>
                  {confirmedData.waiverAcceptedAt && (
                    <span style={{ padding: '3px 10px', borderRadius: '6px', background: 'rgba(16,185,129,0.14)', fontSize: '0.73rem', fontWeight: 700, color: '#15803D', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <ShieldCheck size={12} /> Safety Waiver Logged
                    </span>
                  )}
                </div>
                {walkInMode && (
                  <a
                    href={`/login?signup=1&email=${encodeURIComponent(confirmedData.attendeeEmail || '')}&name=${encodeURIComponent(confirmedData.attendeeName || '')}${event.communityId ? `&joinCommunity=${encodeURIComponent(event.communityId)}` : ''}`}
                    className="btn btn-primary interactive-press"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      marginTop: '14px',
                      padding: '10px 18px',
                      borderRadius: '999px',
                      color: '#FFFFFF',
                      fontSize: '0.84rem',
                      fontWeight: 800,
                      textDecoration: 'none',
                    }}
                  >
                    Join {community?.name || 'this Community'} on More <ArrowRight size={14} />
                  </a>
                )}
              </div>

              {/* Meeting Point Box */}
              <div style={{
                background: isLight ? '#FBF3EF' : 'rgba(217, 70, 40, 0.1)',
                border: isLight ? '1px solid rgba(200, 90, 50, 0.28)' : '1px solid rgba(217, 70, 40, 0.3)',
                borderRadius: '12px',
                padding: '14px',
                marginBottom: '16px'
              }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#C85A32', textTransform: 'uppercase', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <MapPin size={12} /> Meeting Point
                </div>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: isLight ? '#1C1915' : '#ffffff', marginBottom: '6px' }}>
                  {formatShareLocation(event.location, 'Location on event page')}
                </div>
                <div style={{ fontSize: '0.78rem', color: isLight ? '#6E655A' : 'var(--slate-300)' }}>
                  {event.date} at {event.time}
                </div>
              </div>

              {/* Add to Calendar Section */}
              <div style={{ display: 'flex', gap: '8px', marginBottom: '18px' }}>
                <a
                  href={googleCalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="interactive-press"
                  style={{
                    flex: 1,
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: '#C85A32',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    textAlign: 'center'
                  }}
                >
                  <Calendar size={15} /> Add to Google Cal
                </a>
                <a
                  href={icsDataUri}
                  download={`${event.title || 'event'}.ics`}
                  className="interactive-press"
                  style={{
                    flex: 1,
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: isLight ? '#EFE9DE' : 'rgba(255,255,255,0.06)',
                    color: isLight ? '#1C1915' : '#ffffff',
                    border: isLight ? '1px solid rgba(28, 25, 21, 0.16)' : '1px solid rgba(255,255,255,0.1)',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    textAlign: 'center'
                  }}
                >
                  <Calendar size={15} /> Apple / Outlook
                </a>
              </div>

              {/* Viral Growth Box: WhatsApp Referral */}
              <div style={{
                background: 'rgba(34, 197, 94, 0.08)',
                border: '1px solid rgba(34, 197, 94, 0.25)',
                borderRadius: '14px',
                padding: '14px',
                textAlign: 'center',
                marginBottom: '16px'
              }}>
                <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#16a34a', marginBottom: '4px' }}>
                  🤝 Events are better with company!
                </div>
                <p style={{ margin: '0 0 12px', fontSize: '0.78rem', color: isLight ? '#475569' : 'var(--slate-400)' }}>
                  Invite a friend or share with your group in 1 tap:
                </p>
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="interactive-press"
                    style={{
                      background: '#22c55e',
                      color: '#ffffff',
                      textDecoration: 'none',
                      padding: '8px 16px',
                      borderRadius: '999px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <MessageCircle size={15} /> WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="interactive-press"
                    style={{
                      background: isLight ? '#ffffff' : 'rgba(255,255,255,0.08)',
                      color: isLight ? '#1C1915' : '#ffffff',
                      border: isLight ? '1px solid rgba(28, 25, 21, 0.16)' : '1px solid rgba(255,255,255,0.1)',
                      padding: '8px 14px',
                      borderRadius: '999px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    <Share2 size={13} /> {copiedLink ? '✓ Copied' : 'Copy Link'}
                  </button>
                </div>
              </div>

              <InstallAppPromptCard compact isLight={isLight} />

              <button
                type="button"
                onClick={onClose}
                className="btn btn-outline interactive-press"
                style={{ width: '100%', padding: '10px', borderRadius: '10px', fontWeight: 700, fontSize: '0.85rem' }}
              >
                Done
              </button>
            </div>
          ) : (
            /* STEP 1: GUEST RSVP INPUT FORM */
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <h3 style={{ margin: '0 0 4px', fontSize: '1.15rem', color: isLight ? '#1C1915' : '#ffffff' }}>
                  {event.title}
                </h3>
                <p style={{ margin: 0, fontSize: '0.8rem', color: isLight ? '#6E655A' : 'var(--slate-400)' }}>
                  Enter your details to receive your digital ticket and exact meeting point.
                </p>
              </div>

              {aiPrefill && (
                <div style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: isLight ? 'rgba(13, 148, 136, 0.08)' : 'rgba(20, 184, 166, 0.12)',
                  border: '1px solid rgba(20, 184, 166, 0.3)',
                  color: isLight ? '#0f766e' : '#5eead4',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}>
                  <Sparkles size={15} style={{ flexShrink: 0 }} />
                  <span>Pre-filled from your AI assistant — review your details and tap confirm to reserve your spot.</span>
                </div>
              )}

              {error && (
                <div style={{ padding: '8px 12px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444', fontSize: '0.78rem' }}>
                  {error}
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: isLight ? '#334155' : 'var(--slate-300)', marginBottom: '4px' }}>
                  Your Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sarah Jenkins"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: isLight ? '1px solid rgba(28, 25, 21, 0.16)' : '1px solid rgba(255,255,255,0.1)',
                    background: isLight ? '#F7F3EC' : 'rgba(0,0,0,0.2)',
                    color: isLight ? '#1C1915' : '#ffffff',
                    fontSize: '0.88rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: isLight ? '#334155' : 'var(--slate-300)', marginBottom: '4px' }}>
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  placeholder="name@example.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: isLight ? '1px solid rgba(28, 25, 21, 0.16)' : '1px solid rgba(255,255,255,0.1)',
                    background: isLight ? '#F7F3EC' : 'rgba(0,0,0,0.2)',
                    color: isLight ? '#1C1915' : '#ffffff',
                    fontSize: '0.88rem'
                  }}
                />
                <span style={{ fontSize: '0.7rem', color: isLight ? '#6E655A' : 'var(--slate-500)', marginTop: '2px', display: 'block' }}>
                  We'll email your pass & meeting point. No password required.
                </span>
              </div>

              {/* +1 Guest Pass */}
              <div style={{
                background: isLight ? '#F7F3EC' : 'rgba(255,255,255,0.03)',
                border: isLight ? '1px solid #e2e8f0' : '1px solid rgba(255,255,255,0.06)',
                borderRadius: '12px',
                padding: '12px'
              }}>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Users size={16} color="#C85A32" />
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: isLight ? '#1C1915' : '#ffffff' }}>
                      Bring a friend (+1 Guest Pass)?
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={hasPlusOne}
                    onChange={e => setHasPlusOne(e.target.checked)}
                    style={{ width: '16px', height: '16px', accentColor: '#C85A32', cursor: 'pointer' }}
                  />
                </label>

                {hasPlusOne && (
                  <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="Friend's Name"
                      value={guestName}
                      onChange={e => setGuestName(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: isLight ? '1px solid rgba(28, 25, 21, 0.16)' : '1px solid rgba(255,255,255,0.1)',
                        background: isLight ? '#ffffff' : 'rgba(0,0,0,0.2)',
                        color: isLight ? '#1C1915' : '#ffffff',
                        fontSize: '0.82rem'
                      }}
                    />
                    <input
                      type="email"
                      placeholder="Friend's Email (to send them their meeting point)"
                      value={guestEmail}
                      onChange={e => setGuestEmail(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: isLight ? '1px solid rgba(28, 25, 21, 0.16)' : '1px solid rgba(255,255,255,0.1)',
                        background: isLight ? '#ffffff' : 'rgba(0,0,0,0.2)',
                        color: isLight ? '#1C1915' : '#ffffff',
                        fontSize: '0.82rem'
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Host's Custom Micro-Question */}
              {rsvpQuestion && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: isLight ? '#334155' : 'var(--slate-300)', marginBottom: '4px' }}>
                    Host Question: &ldquo;{rsvpQuestion}&rdquo;
                  </label>
                  <input
                    type="text"
                    placeholder="Your answer (optional)"
                    value={answer}
                    onChange={e => setAnswer(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: isLight ? '1px solid rgba(28, 25, 21, 0.16)' : '1px solid rgba(255,255,255,0.1)',
                      background: isLight ? '#F7F3EC' : 'rgba(0,0,0,0.2)',
                      color: isLight ? '#1C1915' : '#ffffff',
                      fontSize: '0.82rem'
                    }}
                  />
                </div>
              )}

              {/* Walk-In Payment & PLI Safety Waiver */}
              {walkInMode && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {ticketPrice > 0 && (
                    <div
                      style={{
                        padding: '11px 12px',
                        borderRadius: '11px',
                        background: isLight ? '#F7F3EC' : 'rgba(255,255,255,0.04)',
                        border: isLight ? '1px solid rgba(28, 25, 21, 0.12)' : '1px solid rgba(255,255,255,0.1)',
                      }}
                    >
                      <div style={{ fontSize: '0.74rem', fontWeight: 800, color: isLight ? '#1C1915' : '#FFFFFF', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <Banknote size={14} color="#16a34a" /> Walk-In Ticket (£{ticketPrice})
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
                              padding: '6px 11px',
                              borderRadius: '999px',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              background: walkInPayMethod === opt.id ? '#16a34a' : 'transparent',
                              color: walkInPayMethod === opt.id ? '#FFFFFF' : isLight ? '#4A443C' : 'var(--slate-300)',
                              border: walkInPayMethod === opt.id ? '1px solid #16a34a' : '1px solid rgba(148,163,184,0.35)',
                            }}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '9px',
                      padding: '11px 12px',
                      borderRadius: '11px',
                      background: waiverAccepted ? 'rgba(16, 185, 129, 0.10)' : isLight ? '#FFF7F4' : 'rgba(235, 87, 56, 0.08)',
                      border: waiverAccepted ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(235, 87, 56, 0.28)',
                      fontSize: '0.76rem',
                      color: isLight ? '#1C1915' : '#e2e8f0',
                      cursor: 'pointer',
                      lineHeight: 1.45,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={waiverAccepted}
                      onChange={(e) => setWaiverAccepted(e.target.checked)}
                      style={{ marginTop: '3px', accentColor: '#16a34a' }}
                    />
                    <span>
                      <strong style={{ color: '#15803D' }}>Safety &amp; Insurance Waiver (Required):</strong>{' '}
                      I confirm I am fit to participate in this community activity, accept the group&apos;s safety guidelines, and consent to my attendance being logged on the host&apos;s safety register.
                    </span>
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="btn btn-primary interactive-press"
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: '12px',
                  background: '#C85A32',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '0.92rem',
                  border: 'none',
                  cursor: isLoading ? 'not-allowed' : 'pointer',
                  opacity: isLoading ? 0.7 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 15px rgba(217, 70, 40, 0.4)'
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
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
