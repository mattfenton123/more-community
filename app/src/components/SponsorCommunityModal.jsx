"use client";
import React, { useState, useEffect, useRef, useId } from 'react';
import {
  X,
  Storefront as Store,
  CheckCircle as CheckCircle2,
  ArrowRight,
  ArrowLeft,
  UploadSimple as Upload,
  Globe,
  EnvelopeSimple as Mail,
  Sparkle as Sparkles,
  ChartBar as BarChart3,
  SquaresFour as LayoutGrid,
  Rss,
  ArrowSquareOut as ExternalLink,
  ShieldCheck,
  CircleNotch as Loader2,
} from '@phosphor-icons/react';
import Link from 'next/link';
import { supabase } from '../lib/supabaseClient';
import { useAppContext } from '../context/AppContext';
import { useToast } from './Toast';
import BaseModal from './ui/BaseModal';
import MoreIcon from './ui/MoreIcon';

const BUSINESS_CATEGORIES = [
  { id: 'Café / Coffee', label: 'Café / Coffee', iconName: 'coffee', tone: 'amber' },
  { id: 'Pub / Kitchen', label: 'Pub / Kitchen', iconName: 'pub', tone: 'amber' },
  { id: 'Fitness / Physio', label: 'Fitness / Physio', iconName: 'dumbbell', tone: 'accent' },
  { id: 'Wellness / Studio', label: 'Wellness / Studio', iconName: 'wellness', tone: 'spruce' },
  { id: 'Local Shop', label: 'Local Shop', iconName: 'shop', tone: 'accent' },
  { id: 'Pets & Vets', label: 'Pets & Vets', iconName: 'paw', tone: 'amber' },
  { id: 'Local Brand', label: 'Local Brand', iconName: 'building', tone: 'spruce' },
];

const MARGIN_SAFE_OFFERS = [
  {
    id: 'hub',
    label: 'Post-Meetup Hub (£0 discount)',
    value: 'Official Post-Meetup Hub — reserved tables & warm welcome for club members after meetups',
  },
  {
    id: 'upgrade',
    label: 'Free Oat Milk / Size Upgrade',
    value: 'Free oat milk or size upgrade when you show your More Community pass',
  },
  {
    id: 'bundle',
    label: 'Coffee + Pastry Club Bundle',
    value: 'Coffee + pastry bundle for £5.50 after weekend club meetups',
  },
  {
    id: 'esg',
    label: 'Brand Supporter Only (No perk needed)',
    value: '',
  },
];

const PRESET_PHOTOS = [
  {
    label: 'Coffee & Café',
    url: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=900&q=80',
  },
  {
    label: 'Pub & Social',
    url: 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=900&q=80',
  },
  {
    label: 'Studio & Wellness',
    url: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=900&q=80',
  },
  {
    label: 'Local High Street',
    url: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=900&q=80',
  },
];

const PLACEMENTS = [
  {
    icon: LayoutGrid,
    title: 'Club Page & Events',
    desc: 'Your logo, offer & link under Community Supporters and on club events.',
  },
  {
    icon: Rss,
    title: 'Home Feed & Sponsor Page',
    desc: 'Native local supporter card plus your own clickable partner profile.',
  },
  {
    icon: Mail,
    title: 'Opt-In Weekly Roundups',
    desc: 'Featured in our weekly local roundup sent to opted-in subscribers — never inside ticket receipts.',
  },
  {
    icon: BarChart3,
    title: 'Monthly Local Summary',
    desc: 'Clear views, clicks & local member reach emailed each month.',
  },
];

export default function SponsorCommunityModal({
  isOpen,
  onClose,
  community,
  selectedCommunities = [],
  onSubmitted,
}) {
  const { user, uploadImage, refreshPartnerProposals } = useAppContext();
  const { toast } = useToast();
  const fileInputRef = useRef(null);
  const titleId = useId();
  const fieldPrefix = useId();

  const targetClubs =
    Array.isArray(selectedCommunities) && selectedCommunities.length > 0
      ? selectedCommunities
      : community
        ? [community]
        : [];
  const clubCount = Math.max(1, targetClubs.length);
  const primaryClub = targetClubs[0] || community;

  const [step, setStep] = useState(1); // 1: Where seen & plan | 2: Business & offer | 3: Preview & send
  const isMultiChapterNetwork =
    clubCount >= 2 &&
    targetClubs.some(
      (c) =>
        c.parent_community_id === primaryClub?.id ||
        (primaryClub?.parent_community_id && c.parent_community_id === primaryClub.parent_community_id)
    );
  const [tier, setTier] = useState(
    isMultiChapterNetwork ? 'network_sponsor' : clubCount >= 4 ? 'town_supporter' : 'club_partner'
  );
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState('Café / Coffee');
  const [website, setWebsite] = useState('');
  const [selectedOfferId, setSelectedOfferId] = useState('hub');
  const [perk, setPerk] = useState(MARGIN_SAFE_OFFERS[0].value);
  const [tagline, setTagline] = useState('');
  const [noteToLeader, setNoteToLeader] = useState('');
  const [bannerUrl, setBannerUrl] = useState(PRESET_PHOTOS[0].url);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [previewMode, setPreviewMode] = useState('club'); // 'club' | 'feed'
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Reset cleanly whenever opened, restoring any saved draft from pre-login redirect
  useEffect(() => {
    if (isOpen) {
      let restored = false;
      try {
        const rawDraft = typeof window !== 'undefined' ? sessionStorage.getItem('more_sponsor_draft_v1') : null;
        if (rawDraft) {
          const d = JSON.parse(rawDraft);
          if (d && (!d.clubId || d.clubId === primaryClub?.id)) {
            if (d.businessName) setBusinessName(d.businessName);
            if (d.category) setCategory(d.category);
            if (d.website) setWebsite(d.website);
            if (d.perk) setPerk(d.perk);
            if (d.tagline) setTagline(d.tagline);
            if (d.noteToLeader) setNoteToLeader(d.noteToLeader);
            if (d.tier) setTier(d.tier);
            if (d.step) setStep(Number(d.step) || 2);
            restored = true;
          }
        }
      } catch {}
      if (!restored) {
        setStep(1);
        setTier(
          isMultiChapterNetwork
            ? 'network_sponsor'
            : clubCount >= 4
              ? 'town_supporter'
              : 'club_partner'
        );
      }
      setSubmittedResult(null);
      setErrorMsg('');
    }
  }, [isOpen, clubCount, isMultiChapterNetwork, primaryClub?.id]);

  const isDirty = !submittedResult && Boolean(businessName.trim() || tagline.trim() || noteToLeader.trim() || website.trim());

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const url = await uploadImage(file, 'sponsor-banners');
      if (url) setBannerUrl(url);
      toast.success('Photo uploaded');
    } catch (err) {
      toast.error('Upload failed', err?.message || 'Could not upload image');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const unitPrice =
    tier === 'network_sponsor'
      ? 99
      : tier === 'club_headline'
        ? 49
        : tier === 'town_supporter'
          ? 49
          : 15;
  const monthlyTotal =
    tier === 'network_sponsor'
      ? 99
      : tier === 'town_supporter'
        ? 49
        : clubCount * unitPrice;
  const clubShareMonthly =
    tier === 'town_supporter'
      ? 0
      : tier === 'network_sponsor'
        ? 79.2
        : Math.round(clubCount * unitPrice * 0.8 * 100) / 100;
  const platformFeeMonthly = Math.round((monthlyTotal - clubShareMonthly) * 100) / 100;
  const formatPounds = (val) => (Number.isInteger(val) ? `£${val}` : `£${val.toFixed(2)}`);

  const handleSubmit = async () => {
    if (!businessName.trim()) {
      setErrorMsg('Please enter your business name.');
      setStep(2);
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) {
        try {
          sessionStorage.setItem(
            'more_sponsor_draft_v1',
            JSON.stringify({
              clubId: primaryClub?.id || null,
              tier,
              step: 3,
              businessName,
              category,
              website,
              perk,
              tagline,
              noteToLeader,
            })
          );
        } catch {}
        const returnPath = typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/partner';
        toast.info('Draft Saved — Sign In to Submit', 'Your sponsorship pitch is saved and will restore right after sign-in.');
        if (typeof window !== 'undefined') {
          window.location.href = `/login?mode=signup&redirect=${encodeURIComponent(returnPath)}`;
        }
        return;
      }

      const res = await fetch('/api/partner-proposals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          type: 'business_sponsor',
          tier,
          communityId: primaryClub?.id || 'regional',
          communityIds: targetClubs.map((c) => c.id),
          title: businessName.trim(),
          tagline: tagline.trim() || `${category} supporting local communities`,
          category,
          description:
            noteToLeader.trim() ||
            `${businessName.trim()} would love to back ${primaryClub?.name || 'local clubs'} on More Community.`,
          perk: perk.trim(),
          website: website.trim(),
          ctaText: perk.trim() ? 'See Member Offer' : 'Visit Website',
          ctaUrl: website.trim(),
          bannerUrl,
          contactEmail: user?.email || '',
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not submit sponsorship offer');

      try {
        sessionStorage.removeItem('more_sponsor_draft_v1');
      } catch {}
      setSubmittedResult(json.proposals || []);
      onSubmitted?.(json.proposals || []);
      refreshPartnerProposals?.();
      toast.success('Sponsor proposal sent!', 'The club leader has been notified — you only pay once they approve.');
    } catch (err) {
      setErrorMsg(err?.message || 'Submission failed');
      toast.error('Could not submit', err?.message || 'Please try again');
    } finally {
      setSubmitting(false);
    }
  };

  const targetSummary =
    tier === 'town_supporter'
      ? `Town-wide placement${primaryClub?.name ? ` (across ${primaryClub.name}'s town)` : ''}`
      : clubCount > 1
        ? `${clubCount} selected local clubs`
        : primaryClub?.name || 'Local club';

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      variant="custom"
      closedby={isDirty || submitting ? 'none' : 'any'}
      dirtyGuard={isDirty && !submitting}
      preventClose={submitting}
      ariaLabelledBy={titleId}
    >
      {({ requestDismiss }) => (
      <div
        className="more-modal-card"
        style={{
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
                color: '#d97706',
                marginBottom: '4px',
              }}
            >
              <MoreIcon name="store" size={15} tone="amber" /> Sponsor a Local Club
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
                ? 'Offer Sent to Club Leader!'
                : `Sponsor ${clubCount > 1 ? `${clubCount} Local Clubs` : primaryClub?.name || 'a Local Club'}`}
            </h1>
          </div>

          <button
            type="button"
            onClick={requestDismiss}
            disabled={submitting}
            aria-label="Close sponsor modal"
            className="more-modal-close"
          >
            <X size={20} />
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
              { n: 1, label: '1. Placement & Plan' },
              { n: 2, label: '2. Business & Offer' },
              { n: 3, label: '3. Preview & Send' },
            ].map((s) => {
              const active = step === s.n;
              const done = step > s.n;
              return (
                <button
                  key={s.n}
                  type="button"
                  onClick={() => {
                    if (s.n < step || (s.n === 2) || (s.n === 3 && businessName.trim())) {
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

        {/* Scrollable Body */}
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

          {/* SUCCESS STATE */}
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
                We&apos;ve sent <strong style={{ color: 'var(--ink-primary)' }}>{businessName}</strong>&apos;s offer to{' '}
                <strong style={{ color: 'var(--ink-primary)' }}>{targetSummary}</strong>. Nothing has been charged today.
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
                <div>1. The club leader reviews your business &amp; offer in their Dashboard.</div>
                <div>2. As soon as they approve, you&apos;ll get an email &amp; notification with a 1-tap payment link.</div>
                <div>3. Complete £{monthlyTotal}/mo securely inside the app via Stripe and your placements go live straight away.</div>
              </div>
              <div style={{ display: 'flex', gap: '10px', width: '100%', marginTop: '4px' }}>
                <Link
                  href="/partner?mode=tracking"
                  onClick={() => onClose?.()}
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
                  onClick={() => onClose?.()}
                  className="btn btn-outline interactive-press"
                  style={{ padding: '11px 16px', borderRadius: '12px', fontSize: '0.86rem', fontWeight: 700 }}
                >
                  Done
                </button>
              </div>
            </div>
          ) : step === 1 ? (
            /* ===== STEP 1: WHERE YOU'LL BE SEEN + CHOOSE PLAN ===== */
            <>
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-muted)', marginBottom: '10px' }}>
                  Where your business will be seen
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '8px' }}>
                  {PLACEMENTS.map((p) => {
                    const Icon = p.icon;
                    return (
                      <div
                        key={p.title}
                        style={{
                          padding: '11px 12px',
                          borderRadius: '12px',
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border)',
                          display: 'flex',
                          gap: '10px',
                          alignItems: 'flex-start',
                        }}
                      >
                        <div
                          style={{
                            width: '30px',
                            height: '30px',
                            borderRadius: '9px',
                            background: 'var(--brand-accent-soft)',
                            color: 'var(--brand-accent)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <Icon size={15} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--ink-primary)' }}>{p.title}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)', lineHeight: 1.35, marginTop: '2px' }}>
                            {p.desc}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-muted)', marginBottom: '10px' }}>
                  Choose your lane: Sponsor a Club or Reach the Whole Town
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {/* Lane 1A: Club Supporter */}
                  <button
                    type="button"
                    onClick={() => setTier('club_partner')}
                    className="interactive-press"
                    style={{
                      textAlign: 'left',
                      padding: '14px 16px',
                      borderRadius: '14px',
                      background: tier === 'club_partner' ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                      border:
                        tier === 'club_partner'
                          ? '2px solid var(--brand-accent)'
                          : '1px solid var(--hairline-border-strong)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>
                          Club Supporter {clubCount > 1 ? `(${clubCount} clubs)` : ''}
                        </span>
                        <span
                          style={{
                            fontSize: '0.64rem',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            padding: '2px 7px',
                            borderRadius: '99px',
                            background: 'rgba(16, 185, 129, 0.14)',
                            color: '#10b981',
                          }}
                        >
                          80% to Club
                        </span>
                      </div>
                      <div style={{ fontWeight: 800, fontSize: '1.02rem', color: 'var(--brand-accent)', whiteSpace: 'nowrap' }}>
                        £{clubCount * 15}/mo
                      </div>
                    </div>
                    <p style={{ margin: '5px 0 0', fontSize: '0.79rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                      <strong style={{ color: '#10b981' }}>£{clubCount * 12}/mo goes straight to the club fund</strong> (£{clubCount * 3}/mo platform fee).{' '}
                      Your logo &amp; member offer on {clubCount > 1 ? `all ${clubCount} selected clubs'` : `${primaryClub?.name || "the club"}'s`} page, events &amp; partner profile.
                    </p>
                  </button>

                  {/* Lane 1B: Club Headline Partner */}
                  <button
                    type="button"
                    onClick={() => setTier('club_headline')}
                    className="interactive-press"
                    style={{
                      textAlign: 'left',
                      padding: '14px 16px',
                      borderRadius: '14px',
                      background: tier === 'club_headline' ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                      border:
                        tier === 'club_headline'
                          ? '2px solid var(--brand-accent)'
                          : '1px solid var(--hairline-border-strong)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>
                          Club Headline Partner {clubCount > 1 ? `(${clubCount} clubs)` : ''}
                        </span>
                        <span
                          style={{
                            fontSize: '0.64rem',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            padding: '2px 7px',
                            borderRadius: '99px',
                            background: 'rgba(16, 185, 129, 0.14)',
                            color: '#10b981',
                          }}
                        >
                          Exclusive · 80% to Club
                        </span>
                      </div>
                      <div style={{ fontWeight: 800, fontSize: '1.02rem', color: 'var(--brand-accent)', whiteSpace: 'nowrap' }}>
                        £{clubCount * 49}/mo
                      </div>
                    </div>
                    <p style={{ margin: '5px 0 0', fontSize: '0.79rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                      <strong style={{ color: '#10b981' }}>{formatPounds(Math.round(clubCount * 39.2 * 100) / 100)}/mo goes straight to the club fund.</strong>{' '}
                      1 exclusive headline spot per club — top placement on the club page, every event &amp; Official Post-Meetup Hub badge.
                    </p>
                  </button>

                  {/* Lane 1C: Multi-Chapter Network Sponsor (when sponsoring 2+ clubs/chapters) */}
                  {clubCount >= 2 && (
                    <button
                      type="button"
                      onClick={() => setTier('network_sponsor')}
                      className="interactive-press"
                      style={{
                        textAlign: 'left',
                        padding: '14px 16px',
                        borderRadius: '14px',
                        background: tier === 'network_sponsor' ? 'rgba(56, 189, 248, 0.12)' : 'var(--surface-elevated)',
                        border:
                          tier === 'network_sponsor'
                            ? '2px solid #38bdf8'
                            : '1px solid var(--hairline-border-strong)',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>
                            🏛️ Multi-Chapter Network Sponsor ({clubCount} chapters)
                          </span>
                          <span
                            style={{
                              fontSize: '0.64rem',
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              padding: '2px 7px',
                              borderRadius: '99px',
                              background: 'rgba(16, 185, 129, 0.14)',
                              color: '#10b981',
                            }}
                          >
                            1 Approval · 80% to Network
                          </span>
                        </div>
                        <div style={{ fontWeight: 800, fontSize: '1.02rem', color: '#38bdf8', whiteSpace: 'nowrap' }}>£99/mo</div>
                      </div>
                      <p style={{ margin: '5px 0 0', fontSize: '0.79rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                        <strong style={{ color: '#10b981' }}>£79.20/mo goes straight to the founding network fund.</strong>{' '}
                        Headline brand placement &amp; member perk across all {clubCount} chapters with a single Founding HQ approval.
                      </p>
                    </button>
                  )}

                  {/* Lane 2: Town Spotlight (100% More Community) */}
                  <button
                    type="button"
                    onClick={() => setTier('town_supporter')}
                    className="interactive-press"
                    style={{
                      textAlign: 'left',
                      padding: '14px 16px',
                      borderRadius: '14px',
                      background: tier === 'town_supporter' ? 'rgba(245, 158, 11, 0.12)' : 'var(--surface-elevated)',
                      border:
                        tier === 'town_supporter'
                          ? '2px solid #d97706'
                          : '1px solid var(--hairline-border-strong)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>
                          Town Spotlight
                        </span>
                        <span
                          style={{
                            fontSize: '0.64rem',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            padding: '2px 7px',
                            borderRadius: '99px',
                            background: 'rgba(245, 158, 11, 0.18)',
                            color: '#d97706',
                          }}
                        >
                          Founding Rate · std £79
                        </span>
                      </div>
                      <div style={{ fontWeight: 800, fontSize: '1.02rem', color: '#d97706', whiteSpace: 'nowrap' }}>£49/mo</div>
                    </div>
                    <p style={{ margin: '5px 0 0', fontSize: '0.79rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                      <strong>Town-wide platform placement (100% funds keeping More Community free).</strong>{' '}
                      Featured across Discover, Home Feed (<em>Paid Partner · Ad</em>) &amp; opt-in Weekly Local Roundups.
                    </p>
                  </button>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 12px',
                  borderRadius: '11px',
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  fontSize: '0.78rem',
                  color: 'var(--ink-primary)',
                }}
              >
                <ShieldCheck size={16} color="#10b981" style={{ flexShrink: 0 }} />
                <span>
                  <strong>Pay only once approved.</strong> Your sponsorship only activates and bills via Stripe after the club leader accepts — cancel anytime.
                </span>
              </div>
            </>
          ) : step === 2 ? (
            /* ===== STEP 2: YOUR BUSINESS & MARGIN-SAFE OFFER ===== */
            <>
              <div>
                <label
                  htmlFor={`${fieldPrefix}-business-name`}
                  style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}
                >
                  Business Name *
                </label>
                <input
                  id={`${fieldPrefix}-business-name`}
                  name="businessName"
                  type="text"
                  autoComplete="organization"
                  autoFocus
                  placeholder="e.g. The Pantiles Bakehouse"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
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
                <div style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}>
                  Business Type
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {BUSINESS_CATEGORIES.map((cat) => {
                    const active = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategory(cat.id)}
                        style={{
                          padding: '6px 11px',
                          borderRadius: '99px',
                          fontSize: '0.77rem',
                          fontWeight: active ? 700 : 500,
                          cursor: 'pointer',
                          background: active ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                          border: active ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                          color: active ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <MoreIcon name={cat.iconName} size={14} active={active} tone={cat.tone} />
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                <div>
                  <label
                    htmlFor={`${fieldPrefix}-website`}
                    style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}
                  >
                    Website or Instagram
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Globe size={14} color="var(--ink-muted)" style={{ position: 'absolute', left: '11px', top: '13px' }} />
                    <input
                      id={`${fieldPrefix}-website`}
                      name="website"
                      type="text"
                      autoComplete="url"
                      placeholder="thebakehouse.co.uk or @handle"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '10px 12px 10px 32px',
                        borderRadius: '11px',
                        background: 'var(--surface-elevated)',
                        border: '1px solid var(--hairline-border-strong)',
                        color: 'var(--ink-primary)',
                        fontSize: '0.86rem',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor={`${fieldPrefix}-tagline`}
                    style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}
                  >
                    Short Tagline <span style={{ color: 'var(--ink-muted)', fontWeight: 500 }}>(optional)</span>
                  </label>
                  <input
                    id={`${fieldPrefix}-tagline`}
                    name="tagline"
                    type="text"
                    placeholder="e.g. Specialty coffee & sourdough"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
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
              </div>

              {/* Photo / Logo Upload + Quick Presets */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label htmlFor={`${fieldPrefix}-photo`} style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                    Logo or Venue Photo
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
                    {uploadingPhoto ? 'Uploading...' : 'Upload Own'}
                  </button>
                  <input
                    id={`${fieldPrefix}-photo`}
                    name="sponsorPhoto"
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    style={{ display: 'none' }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                  {PRESET_PHOTOS.map((preset) => {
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
                          height: '58px',
                          background: 'var(--surface-elevated)',
                        }}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                        <span
                          style={{
                            position: 'absolute',
                            inset: 'auto 0 0 0',
                            background: 'rgba(0,0,0,0.62)',
                            color: '#fff',
                            fontSize: '0.62rem',
                            fontWeight: 700,
                            padding: '2px 4px',
                            textAlign: 'center',
                          }}
                        >
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Margin-Safe Member Offer */}
              <div>
                <label
                  htmlFor={`${fieldPrefix}-perk`}
                  style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '4px' }}
                >
                  Member Offer <span style={{ color: 'var(--ink-muted)', fontWeight: 500 }}>(optional — no margin-killing discounts needed)</span>
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
                  {MARGIN_SAFE_OFFERS.map((offer) => {
                    const active = selectedOfferId === offer.id;
                    return (
                      <button
                        key={offer.id}
                        type="button"
                        onClick={() => {
                          setSelectedOfferId(offer.id);
                          setPerk(offer.value);
                        }}
                        style={{
                          padding: '6px 10px',
                          borderRadius: '9px',
                          fontSize: '0.74rem',
                          fontWeight: active ? 700 : 500,
                          cursor: 'pointer',
                          background: active ? 'rgba(245, 158, 11, 0.14)' : 'var(--surface-elevated)',
                          border: active ? '1px solid #d97706' : '1px solid var(--hairline-border-strong)',
                          color: active ? '#d97706' : 'var(--ink-secondary)',
                        }}
                      >
                        {offer.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  id={`${fieldPrefix}-perk`}
                  name="memberOffer"
                  type="text"
                  placeholder="Describe your perk or leave blank for pure brand support"
                  value={perk}
                  onChange={(e) => {
                    setSelectedOfferId('custom');
                    setPerk(e.target.value);
                  }}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '11px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor={`${fieldPrefix}-note`}
                  style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}
                >
                  Quick note to the club leader <span style={{ color: 'var(--ink-muted)', fontWeight: 500 }}>(optional)</span>
                </label>
                <textarea
                  id={`${fieldPrefix}-note`}
                  name="noteToLeader"
                  rows={2}
                  placeholder="e.g. We're 2 minutes from your Sunday meeting point — would love to host the group for coffee afterwards!"
                  value={noteToLeader}
                  onChange={(e) => setNoteToLeader(e.target.value)}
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
            </>
          ) : (
            /* ===== STEP 3: LIVE PLACEMENT PREVIEW & SEND ===== */
            <>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-muted)' }}>
                    Live preview of how members see you
                  </div>
                  <div
                    style={{
                      display: 'inline-flex',
                      padding: '3px',
                      borderRadius: '9px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border)',
                      gap: '4px',
                    }}
                  >
                    {[
                      { id: 'club', label: 'Club Page Card' },
                      { id: 'feed', label: 'Home Feed & Email' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPreviewMode(tab.id)}
                        style={{
                          border: 'none',
                          borderRadius: '7px',
                          padding: '4px 10px',
                          fontSize: '0.73rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          background: previewMode === tab.id ? 'var(--surface-card)' : 'transparent',
                          color: previewMode === tab.id ? 'var(--ink-primary)' : 'var(--ink-muted)',
                        }}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {previewMode === 'club' ? (
                  /* Exact Club Page "Community Supporters" card preview */
                  <div
                    style={{
                      padding: '14px',
                      borderRadius: '16px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                    }}
                  >
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-muted)', marginBottom: '8px' }}>
                      Shown on {primaryClub?.name || 'Club'}&apos;s page under &ldquo;Community Supporters · Paid Local Sponsors&rdquo;
                    </div>
                    <div
                      style={{
                        background: 'var(--surface-card)',
                        border: '1px solid var(--hairline-border)',
                        borderRadius: '14px',
                        padding: '14px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '14px',
                      }}
                    >
                      <img
                        src={bannerUrl}
                        alt={businessName || 'Your business'}
                        style={{
                          width: '56px',
                          height: '56px',
                          borderRadius: '12px',
                          objectFit: 'cover',
                          flexShrink: 0,
                          border: '1px solid var(--hairline-border)',
                        }}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.68rem', color: 'var(--brand-accent)', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.06em' }}>
                          {tier === 'town_supporter'
                            ? 'Town Spotlight'
                            : tier === 'club_headline'
                              ? 'Club Headline Partner'
                              : 'Club Supporter'}
                        </div>
                        <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--ink-primary)', marginTop: '2px' }}>
                          {businessName.trim() || 'Your Business Name'}
                        </div>
                        {perk.trim() ? (
                          <div style={{ fontSize: '0.78rem', color: '#d97706', fontWeight: 600, marginTop: '3px' }}>
                            🎁 {perk.trim()}
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '3px' }}>
                            {tagline.trim() || `${category} supporting local communities`}
                          </div>
                        )}
                      </div>
                      <ExternalLink size={15} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                    </div>
                  </div>
                ) : (
                  /* Home Feed card + Club Email footer strip preview */
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div
                      style={{
                        background: 'var(--surface-elevated)',
                        border: '1px solid var(--hairline-border-strong)',
                        borderRadius: '14px',
                        overflow: 'hidden',
                      }}
                    >
                      <div style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <img
                            src={bannerUrl}
                            alt={businessName || 'Your business'}
                            style={{ width: '40px', height: '40px', borderRadius: '10px', objectFit: 'cover' }}
                          />
                          <div>
                            <div style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--ink-primary)' }}>
                              {businessName.trim() || 'Your Business Name'}
                            </div>
                            <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                              Supporting {primaryClub?.name || 'local clubs'}
                            </div>
                          </div>
                        </div>
                        <span style={{ fontSize: '0.66rem', fontWeight: 800, textTransform: 'uppercase', padding: '3px 8px', borderRadius: '99px', background: '#B45309', color: '#fff', whiteSpace: 'nowrap' }}>
                          Paid Partner · Ad
                        </span>
                      </div>
                      <div style={{ padding: '0 14px 12px', fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                        {perk.trim() || noteToLeader.trim() || `Proudly supporting ${primaryClub?.name || 'local communities'} on More Community.`}
                      </div>
                    </div>

                    <div
                      style={{
                        padding: '10px 14px',
                        borderRadius: '12px',
                        background: 'var(--surface-elevated)',
                        border: '1px dashed var(--hairline-border-strong)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        fontSize: '0.76rem',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      <span>
                        ✉️ Opt-in weekly roundup footer: <strong style={{ color: 'var(--ink-primary)' }}>Supported by {businessName.trim() || 'Your Business'}</strong>
                      </span>
                      <span style={{ color: 'var(--brand-accent)', fontWeight: 700 }}>Visit →</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Transparent Summary */}
              <div
                style={{
                  padding: '14px',
                  borderRadius: '14px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px',
                  fontSize: '0.82rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-secondary)' }}>
                  <span>Target</span>
                  <strong style={{ color: 'var(--ink-primary)' }}>{targetSummary}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-secondary)' }}>
                  <span>{tier === 'town_supporter' ? 'Monthly Town Placement (after approval)' : 'Monthly Club Sponsorship (after approval)'}</span>
                  <strong style={{ color: 'var(--ink-primary)' }}>£{monthlyTotal}/mo</strong>
                </div>
                {clubShareMonthly > 0 ? (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#10b981', fontWeight: 700 }}>
                      <span>Direct to club fund (80%)</span>
                      <span>{formatPounds(clubShareMonthly)}/mo</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-muted)', fontSize: '0.77rem' }}>
                      <span>More Community platform fee (20%)</span>
                      <span>{formatPounds(platformFeeMonthly)}/mo</span>
                    </div>
                  </>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#d97706', fontWeight: 700 }}>
                    <span>Funds keeping More Community free (100%)</span>
                    <span>£{monthlyTotal}/mo</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--brand-accent)', fontWeight: 800, paddingTop: '6px', borderTop: '1px solid var(--hairline-border)' }}>
                  <span>Due today</span>
                  <span>£0.00</span>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', lineHeight: 1.4, paddingTop: '2px' }}>
                  Commercial local marketing placement (not a charitable donation). Stripe issues a standard monthly business invoice.
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Controls */}
        {!submittedResult && (
          <div
            style={{
              padding: '14px 20px max(16px, env(safe-area-inset-bottom)) 20px',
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
                style={{ padding: '10px 14px', minHeight: '42px', borderRadius: '11px', fontSize: '0.84rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <ArrowLeft size={15} /> Back
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onClose?.()}
                className="btn btn-outline interactive-press"
                style={{ padding: '10px 14px', minHeight: '42px', borderRadius: '11px', fontSize: '0.84rem', fontWeight: 600 }}
              >
                Cancel
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 2 && !businessName.trim()) {
                    setErrorMsg('Please enter your business name to continue.');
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
                {submitting ? 'Sending Proposal...' : 'Send Sponsorship Proposal'}
              </button>
            )}
          </div>
        )}
      </div>
      )}
    </BaseModal>
  );
}
