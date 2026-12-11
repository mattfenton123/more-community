"use client";
import React, { useState, useEffect, useRef, useId } from 'react';
import {
  X,
  Award,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Upload,
  Calendar,
  Compass,
  Bell,
  Ticket,
  ShieldCheck,
  Users,
  Clock,
  Loader2,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { supabase } from '../lib/supabaseClient';
import { useAppContext } from '../context/AppContext';
import { useToast } from './Toast';

const DISCIPLINES = [
  '🧘 Yoga & Pilates',
  '🌬️ Breathwork',
  '🥾 Guided Hike',
  '🏃 Running Clinic',
  '🎨 Art & Craft',
  '🍳 Food & Tasting',
  '📸 Photography',
  '🌿 Nature & Foraging',
];

const DURATIONS = ['60 mins', '90 mins', '2 hours', 'Half day'];

const WORKSHOP_PHOTOS = [
  {
    label: 'Outdoors / Hike',
    url: 'https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=900&q=80',
  },
  {
    label: 'Yoga / Wellness',
    url: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=900&q=80',
  },
  {
    label: 'Creative Craft',
    url: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=900&q=80',
  },
  {
    label: 'Running / Fitness',
    url: 'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?auto=format&fit=crop&w=900&q=80',
  },
];

const WORKSHOP_PLACEMENTS = [
  {
    icon: Calendar,
    title: 'Official Club Event Page',
    desc: 'Published by the club leader as a bookable guest session.',
  },
  {
    icon: Compass,
    title: 'Discover & Events Feed',
    desc: 'Visible to local people searching for upcoming sessions nearby.',
  },
  {
    icon: Bell,
    title: 'Club Alerts & Emails',
    desc: 'Included in club notifications and weekly meetup roundups.',
  },
  {
    icon: Ticket,
    title: 'In-App Tickets & QR Check-In',
    desc: 'Members pay securely via Stripe inside the app — zero chasing cash.',
  },
];

export default function WorkshopPitchModal({
  isOpen,
  onClose,
  community,
  onSubmitted,
}) {
  const { user, uploadImage, refreshPartnerProposals } = useAppContext();
  const { toast } = useToast();
  const dialogRef = useRef(null);
  const fileInputRef = useRef(null);
  const titleId = useId();

  const [step, setStep] = useState(1); // 1: Workshop & where booked | 2: Pricing & split | 3: Host & preview
  const [workshopTitle, setWorkshopTitle] = useState('');
  const [discipline, setDiscipline] = useState('🧘 Yoga & Pilates');
  const [duration, setDuration] = useState('90 mins');
  const [description, setDescription] = useState('');
  const [bannerUrl, setBannerUrl] = useState(WORKSHOP_PHOTOS[1].url);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [ticketPrice, setTicketPrice] = useState(18);
  const [clubCut, setClubCut] = useState(3);
  const [minCapacity, setMinCapacity] = useState(4);
  const [maxCapacity, setMaxCapacity] = useState(14);

  const [hostName, setHostName] = useState(user?.name || '');
  const [qualifications, setQualifications] = useState('');
  const [website, setWebsite] = useState('');
  const [hasInsurance, setHasInsurance] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setSubmittedResult(null);
      setErrorMsg('');
      if (user?.name && !hostName) setHostName(user.name);
    }
  }, [isOpen, user?.name]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      try {
        dialog.showModal();
      } catch {
        // Already open
      }
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose?.();
    };
    dialog.addEventListener('close', handleClose);

    let cleanupFallback = () => {};
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const onDown = (e) => {
        pressedOutside = isOutside(e);
      };
      const onUp = (e) => {
        if (pressedOutside && isOutside(e)) dialog.close();
      };
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onDown);
        dialog.removeEventListener('pointerup', onUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupFallback();
    };
  }, [onClose]);

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const url = await uploadImage(file, 'event-banners');
      if (url) setBannerUrl(url);
      toast.success('Workshop cover uploaded');
    } catch (err) {
      toast.error('Upload failed', err?.message || 'Could not upload image');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const safePrice = Math.max(0, Number(ticketPrice) || 0);
  const safeClubCut = Math.max(0, Math.min(safePrice, Number(clubCut) || 0));
  const hostTakePerTicket = Math.max(0, safePrice - safeClubCut);
  const sampleBookings = Math.min(Math.max(1, maxCapacity || 10), 10);

  const handleSubmit = async () => {
    if (!workshopTitle.trim()) {
      setErrorMsg('Please give your workshop a clear title.');
      setStep(1);
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) {
        throw new Error('Please sign in first to pitch a workshop.');
      }

      const res = await fetch('/api/partner-proposals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          type: 'guest_session',
          tier: 'guest_workshop',
          communityId: community?.id,
          title: workshopTitle.trim(),
          category: discipline,
          description:
            description.trim() ||
            `${duration} guest ${discipline.replace(/^[^\w]+/, '').trim()} session tailored for ${community?.name || 'your club'}.`,
          website: website.trim(),
          bannerUrl,
          proposerName: hostName.trim() || user?.name || 'Guest Instructor',
          contactEmail: user?.email || '',
          sessionDetails: {
            discipline,
            duration,
            minCapacity: Number(minCapacity) || 4,
            maxCapacity: Number(maxCapacity) || 14,
            ticketPrice: safePrice,
            clubCut: safeClubCut,
            hostName: hostName.trim() || user?.name || 'Guest Instructor',
            qualifications: qualifications.trim(),
            hasInsurance,
          },
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not submit workshop pitch');

      setSubmittedResult(json.proposals || []);
      onSubmitted?.(json.proposals || []);
      refreshPartnerProposals?.();
      toast.success('Workshop pitch sent!', `${community?.name || 'The club'}'s leader has been notified.`);
    } catch (err) {
      setErrorMsg(err?.message || 'Submission failed');
      toast.error('Could not submit', err?.message || 'Please try again');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="more-modal-dialog"
      aria-labelledby={titleId}
      {...{ closedby: 'any' }}
    >
      <div
        style={{
          background: 'var(--surface-card)',
          border: '1px solid var(--hairline-border-strong)',
          borderRadius: '22px',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.42)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '92dvh',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 20px 14px',
            borderBottom: '1px solid var(--hairline-border)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '12px',
            flexShrink: 0,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.72rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--brand-accent)',
                marginBottom: '4px',
              }}
            >
              <Award size={13} /> Lead a Guest Workshop · £0 Upfront
            </div>
            <h1
              id={titleId}
              style={{
                margin: 0,
                fontSize: '1.22rem',
                fontWeight: 800,
                fontFamily: 'var(--font-heading)',
                color: 'var(--ink-primary)',
                lineHeight: 1.25,
              }}
            >
              {submittedResult
                ? 'Workshop Pitch Sent!'
                : `Pitch a Workshop to ${community?.name || 'This Club'}`}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close modal"
            className="interactive-press"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
              color: 'var(--ink-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Step Indicator */}
        {!submittedResult && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '6px',
              padding: '10px 20px',
              background: 'var(--surface-elevated)',
              borderBottom: '1px solid var(--hairline-border)',
              flexShrink: 0,
            }}
          >
            {[
              { n: 1, label: '1. Your Workshop' },
              { n: 2, label: '2. Price & Split' },
              { n: 3, label: '3. Host & Preview' },
            ].map((s) => {
              const active = step === s.n;
              const done = step > s.n;
              return (
                <button
                  key={s.n}
                  type="button"
                  onClick={() => {
                    if (s.n < step || (s.n > 1 && workshopTitle.trim())) {
                      setStep(s.n);
                    }
                  }}
                  style={{
                    border: 'none',
                    borderRadius: '8px',
                    padding: '6px 8px',
                    background: active ? 'var(--surface-card)' : 'transparent',
                    color: active
                      ? 'var(--ink-primary)'
                      : done
                        ? '#10b981'
                        : 'var(--ink-muted)',
                    fontSize: '0.73rem',
                    fontWeight: active ? 800 : 600,
                    cursor: 'pointer',
                    textAlign: 'center',
                    boxShadow: active ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                  }}
                >
                  {done ? '✓ ' : ''}
                  {s.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Body */}
        <div style={{ padding: '18px 20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {errorMsg && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: 'var(--red-400)',
                fontSize: '0.82rem',
                fontWeight: 600,
              }}
            >
              {errorMsg}
            </div>
          )}

          {submittedResult ? (
            <div style={{ textAlign: 'center', padding: '14px 6px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '58px',
                  height: '58px',
                  borderRadius: '50%',
                  background: 'rgba(16, 185, 129, 0.14)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  color: '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <CheckCircle2 size={30} />
              </div>
              <p style={{ margin: 0, fontSize: '0.94rem', color: 'var(--ink-secondary)', lineHeight: 1.55, maxWidth: '420px' }}>
                Your workshop <strong style={{ color: 'var(--ink-primary)' }}>&ldquo;{workshopTitle}&rdquo;</strong> is now in{' '}
                <strong style={{ color: 'var(--ink-primary)' }}>{community?.name || 'the club'}</strong>&apos;s Leader Inbox.
              </p>
              <div
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '14px',
                  borderRadius: '14px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  fontSize: '0.82rem',
                  color: 'var(--ink-secondary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ fontWeight: 800, color: 'var(--ink-primary)', fontSize: '0.84rem' }}>What happens next</div>
                <div>1. The club leader reviews your workshop, ticket price &amp; club split.</div>
                <div>2. When they accept, they pick a date &amp; publish it directly to the club calendar.</div>
                <div>3. Members get notified &amp; book tickets in-app via Stripe.</div>
              </div>
              <div style={{ display: 'flex', gap: '10px', width: '100%', marginTop: '4px' }}>
                <Link
                  href="/partner?mode=tracking"
                  onClick={() => dialogRef.current?.close()}
                  className="btn btn-primary interactive-press"
                  style={{
                    flex: 1,
                    padding: '11px 16px',
                    borderRadius: '12px',
                    textDecoration: 'none',
                    fontWeight: 800,
                    fontSize: '0.86rem',
                    textAlign: 'center',
                  }}
                >
                  Track in My Portal →
                </Link>
                <button
                  type="button"
                  onClick={() => dialogRef.current?.close()}
                  className="btn btn-outline interactive-press"
                  style={{ padding: '11px 16px', borderRadius: '12px', fontSize: '0.86rem', fontWeight: 700 }}
                >
                  Done
                </button>
              </div>
            </div>
          ) : step === 1 ? (
            /* ===== STEP 1: WHERE BOOKED & WORKSHOP BASICS ===== */
            <>
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-muted)', marginBottom: '10px' }}>
                  Where members find &amp; book your workshop
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '8px' }}>
                  {WORKSHOP_PLACEMENTS.map((p) => {
                    const Icon = p.icon;
                    return (
                      <div
                        key={p.title}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '12px',
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border)',
                          display: 'flex',
                          gap: '9px',
                          alignItems: 'flex-start',
                        }}
                      >
                        <div
                          style={{
                            width: '28px',
                            height: '28px',
                            borderRadius: '8px',
                            background: 'var(--brand-accent-soft)',
                            color: 'var(--brand-accent)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <Icon size={14} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--ink-primary)' }}>{p.title}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', lineHeight: 1.35, marginTop: '2px' }}>
                            {p.desc}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}>
                  Workshop Title *
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="e.g. 90-Min Trail Running Technique & Mobility Clinic"
                  value={workshopTitle}
                  onChange={(e) => setWorkshopTitle(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px 13px',
                    borderRadius: '11px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.92rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}>
                  Discipline
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {DISCIPLINES.map((d) => {
                    const active = discipline === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDiscipline(d)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: '99px',
                          fontSize: '0.75rem',
                          fontWeight: active ? 700 : 500,
                          cursor: 'pointer',
                          background: active ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                          border: active ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                          color: active ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                        }}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}>
                    Session Length
                  </label>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {DURATIONS.map((dur) => (
                      <button
                        key={dur}
                        type="button"
                        onClick={() => setDuration(dur)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '9px',
                          fontSize: '0.78rem',
                          fontWeight: duration === dur ? 700 : 500,
                          cursor: 'pointer',
                          background: duration === dur ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                          border: duration === dur ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                          color: duration === dur ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                        }}
                      >
                        {dur}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}>
                    What members will experience
                  </label>
                  <textarea
                    rows={2}
                    placeholder="What's included, skill level, and what members should bring..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '11px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)',
                      fontSize: '0.85rem',
                      fontFamily: 'inherit',
                      resize: 'vertical',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              {/* Cover Photo */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                    Workshop Cover Photo
                  </label>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingPhoto}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                      borderRadius: '8px',
                      padding: '5px 10px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: 'var(--ink-primary)',
                      cursor: 'pointer',
                    }}
                  >
                    {uploadingPhoto ? <Loader2 size={13} className="spin" /> : <Upload size={13} />}
                    {uploadingPhoto ? 'Uploading...' : 'Upload Photo'}
                  </button>
                  <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePhotoUpload} style={{ display: 'none' }} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                  {WORKSHOP_PHOTOS.map((preset) => {
                    const active = bannerUrl === preset.url;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setBannerUrl(preset.url)}
                        style={{
                          padding: 0,
                          borderRadius: '10px',
                          overflow: 'hidden',
                          border: active ? '2px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                          cursor: 'pointer',
                          position: 'relative',
                          height: '56px',
                          background: 'var(--surface-elevated)',
                        }}
                      >
                        <img src={preset.url} alt={preset.label} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                        <span style={{ position: 'absolute', inset: 'auto 0 0 0', background: 'rgba(0,0,0,0.62)', color: '#fff', fontSize: '0.62rem', fontWeight: 700, padding: '2px 4px', textAlign: 'center' }}>
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : step === 2 ? (
            /* ===== STEP 2: PRICING & FAIR CLUB SPLIT ===== */
            <>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}>
                  Member Ticket Price (£)
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
                  {[
                    { label: 'Free Taster', price: 0, cut: 0 },
                    { label: '£12', price: 12, cut: 2 },
                    { label: '£18', price: 18, cut: 3 },
                    { label: '£25', price: 25, cut: 5 },
                    { label: '£35', price: 35, cut: 5 },
                  ].map((p) => {
                    const active = Number(ticketPrice) === p.price;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setTicketPrice(p.price);
                          setClubCut(p.cut);
                        }}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '10px',
                          fontSize: '0.8rem',
                          fontWeight: active ? 800 : 600,
                          cursor: 'pointer',
                          background: active ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                          border: active ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                          color: active ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                        }}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="number"
                  min="0"
                  max="500"
                  step="1"
                  value={ticketPrice}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value) || 0);
                    setTicketPrice(val);
                    if (clubCut > val) setClubCut(val);
                  }}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '11px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.92rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}>
                  Club Fund Share per Ticket (£)
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
                  {[
                    { label: '£0 (Free taster)', val: 0 },
                    { label: '£3 / ticket', val: Math.min(safePrice, 3) },
                    { label: '£5 / ticket', val: Math.min(safePrice, 5) },
                    { label: '20% to club', val: Math.round(safePrice * 0.2 * 100) / 100 },
                  ].map((opt) => {
                    const active = Math.abs(safeClubCut - opt.val) < 0.01;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setClubCut(opt.val)}
                        style={{
                          padding: '6px 11px',
                          borderRadius: '9px',
                          fontSize: '0.76rem',
                          fontWeight: active ? 700 : 500,
                          cursor: 'pointer',
                          background: active ? 'rgba(16, 185, 129, 0.14)' : 'var(--surface-elevated)',
                          border: active ? '1px solid #10b981' : '1px solid var(--hairline-border-strong)',
                          color: active ? '#10b981' : 'var(--ink-secondary)',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="number"
                  min="0"
                  max={safePrice}
                  step="0.5"
                  value={clubCut}
                  onChange={(e) => setClubCut(Math.max(0, Math.min(safePrice, Number(e.target.value) || 0)))}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '11px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.9rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}>
                    Min Group Size
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={minCapacity}
                    onChange={(e) => setMinCapacity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '11px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)',
                      fontSize: '0.9rem',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}>
                    Max Capacity
                  </label>
                  <input
                    type="number"
                    min={minCapacity}
                    max="300"
                    value={maxCapacity}
                    onChange={(e) => setMaxCapacity(Math.max(minCapacity, parseInt(e.target.value, 10) || minCapacity))}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '11px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)',
                      fontSize: '0.9rem',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              {/* Live Payout Calculator */}
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: '14px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-muted)' }}>
                  Example Payout ({sampleBookings} bookings out of {maxCapacity})
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div style={{ padding: '10px', borderRadius: '10px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', fontWeight: 700 }}>You Earn</div>
                    <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--brand-accent)' }}>
                      £{(hostTakePerTicket * sampleBookings).toFixed(0)}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--ink-secondary)' }}>£{hostTakePerTicket.toFixed(2)} / ticket</div>
                  </div>
                  <div style={{ padding: '10px', borderRadius: '10px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', fontWeight: 700 }}>
                      {community?.name || 'Club'} Fund
                    </div>
                    <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#10b981' }}>
                      £{(safeClubCut * sampleBookings).toFixed(0)}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--ink-secondary)' }}>£{safeClubCut.toFixed(2)} / ticket</div>
                  </div>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                  £0 upfront fee to pitch — you only pay standard card processing when tickets sell.
                </div>
              </div>
            </>
          ) : (
            /* ===== STEP 3: CREDENTIALS & LIVE EVENT PREVIEW ===== */
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}>
                    Your Name *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Hannah Brooks"
                    value={hostName}
                    onChange={(e) => setHostName(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '11px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)',
                      fontSize: '0.88rem',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}>
                    Website or Instagram
                  </label>
                  <input
                    type="text"
                    placeholder="@handle or website.co.uk"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '11px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)',
                      fontSize: '0.88rem',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}>
                  Qualifications or Experience (1 line for the leader)
                </label>
                <input
                  type="text"
                  placeholder="e.g. UK Athletics Running Coach · 200hr Yoga Alliance · First Aid Certified"
                  value={qualifications}
                  onChange={(e) => setQualifications(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '11px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.86rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  padding: '11px 13px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  color: 'var(--ink-primary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={hasInsurance}
                  onChange={(e) => setHasInsurance(e.target.checked)}
                  style={{ marginTop: '2px', width: '16px', height: '16px' }}
                />
                <span>
                  <strong>I hold Public Liability Insurance</strong> covering participants for this activity (reassures the club host).
                </span>
              </label>

              {/* Live Event Card Preview */}
              <div>
                <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-muted)', marginBottom: '8px' }}>
                  Preview on {community?.name || 'Club'}&apos;s Event Calendar
                </div>
                <div
                  style={{
                    borderRadius: '16px',
                    overflow: 'hidden',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                  }}
                >
                  <div style={{ height: '120px', position: 'relative' }}>
                    <img src={bannerUrl} alt={workshopTitle || 'Workshop'} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    <span
                      style={{
                        position: 'absolute',
                        top: '10px',
                        right: '10px',
                        padding: '4px 10px',
                        borderRadius: '99px',
                        background: 'rgba(18,18,18,0.82)',
                        color: '#fff',
                        fontSize: '0.74rem',
                        fontWeight: 800,
                      }}
                    >
                      {safePrice > 0 ? `£${safePrice}` : 'Free'}
                    </span>
                  </div>
                  <div style={{ padding: '12px 14px' }}>
                    <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--brand-accent)', textTransform: 'uppercase' }}>
                      {community?.name || 'Local Club'} · Guest Workshop
                    </div>
                    <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--ink-primary)', marginTop: '3px' }}>
                      {workshopTitle.trim() || 'Your Workshop Title'}
                    </div>
                    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '6px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} /> {duration}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Users size={12} /> Up to {maxCapacity} spots
                      </span>
                      {hasInsurance && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#10b981', fontWeight: 700 }}>
                          <ShieldCheck size={12} /> Insured Host
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {!submittedResult && (
          <div
            style={{
              padding: '14px 20px',
              borderTop: '1px solid var(--hairline-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              flexShrink: 0,
            }}
          >
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="btn btn-outline interactive-press"
                style={{ padding: '10px 14px', borderRadius: '11px', fontSize: '0.84rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <ArrowLeft size={15} /> Back
              </button>
            ) : (
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="btn btn-outline interactive-press"
                style={{ padding: '10px 14px', borderRadius: '11px', fontSize: '0.84rem', fontWeight: 600 }}
              >
                Cancel
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 1 && !workshopTitle.trim()) {
                    setErrorMsg('Please enter a workshop title first.');
                    return;
                  }
                  setErrorMsg('');
                  setStep((s) => s + 1);
                }}
                className="btn btn-primary interactive-press"
                style={{
                  padding: '10px 18px',
                  borderRadius: '11px',
                  fontSize: '0.86rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                Continue <ArrowRight size={15} />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="btn btn-primary interactive-press"
                style={{
                  padding: '11px 20px',
                  borderRadius: '11px',
                  fontSize: '0.86rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                {submitting ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
                {submitting ? 'Sending Pitch...' : 'Send Workshop Pitch (£0 Upfront)'}
              </button>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
