"use client";
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  ShieldCheck,
  CheckCircle as CheckCircle2,
  Heart,
  ArrowSquareOut as ExternalLink,
  ShoppingBag,
  Users,
  Phone,
  CameraSlash,
  Warning as AlertTriangle,
  FirstAidKit as HeartPulse,
} from '@phosphor-icons/react';
import { supabase } from '../lib/supabaseClient';
import { useAppContext } from '../context/AppContext';
import { useToast } from './Toast';
import BaseModal from './ui/BaseModal';
import { getMyEmergencyContactAction } from '../lib/actions';
import { resolveUserAvatar } from '../lib/avatar';
import {
  hasCommunityModule,
  getUserWaiverStatus,
  getEffectiveWaiverText,
  MORE_PLATFORM_WAIVER_NOTICE,
  DEFAULT_SAFEGUARDING_SUMMARY,
  UK_CRISIS_HELPLINES,
  sanitizeExternalUrl,
} from '../lib/communityExtras';

const StripeEmbeddedCheckoutModal = dynamic(() => import('./StripeEmbeddedCheckoutModal'), { ssr: false });

export function ClubWaiverForm({ community, user, onSigned, onCancel, redirectPath }) {
  const router = useRouter();
  const { signCommunityWaiver } = useAppContext();
  const { toast } = useToast();
  const existingStatus = getUserWaiverStatus(community, user?.id);

  const [typedName, setTypedName] = useState(existingStatus?.typedName || user?.name || '');
  const [iceName, setIceName] = useState('');
  const [icePhone, setIcePhone] = useState('');
  const [photoOptOut, setPhotoOptOut] = useState(Boolean(existingStatus?.photoOptOut));
  const [waiverChecked, setWaiverChecked] = useState(false);
  const [signing, setSigning] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (!token) return;
        const ec = await getMyEmergencyContactAction(token);
        if (active && ec) {
          if (ec.contactName) setIceName((prev) => prev || ec.contactName);
          if (ec.contactPhone) setIcePhone((prev) => prev || ec.contactPhone);
        }
      } catch {
        // Non-fatal
      }
    })();
    return () => { active = false; };
  }, [user?.id]);

  const waiverText = getEffectiveWaiverText(community);
  const hasPlatformNotice = waiverText.toLowerCase().includes('more community');

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    if (!user?.id) {
      router.push(`/login?redirect=${encodeURIComponent(redirectPath || `/community/${community.id}`)}`);
      return;
    }
    const cleanName = typedName.trim();
    if (cleanName.length < 2) {
      toast.error('Full Name Required', 'Please type your full name to confirm the waiver.');
      return;
    }
    if (!waiverChecked) return;
    setSigning(true);
    try {
      await signCommunityWaiver(community.id, {
        typedName: cleanName,
        iceName: iceName.trim(),
        icePhone: icePhone.trim(),
        photoOptOut,
      });
      toast.success(
        'Waiver Signed ✓',
        photoOptOut
          ? 'Your ✓ Waiver and 📷 No Photos badges are now saved for Roll Call.'
          : 'Your ✓ Waiver badge will show automatically on Roll Call.'
      );
      onSigned?.();
    } catch (err) {
      toast.error('Could not save waiver', err?.message || 'Please try again.');
    } finally {
      setSigning(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div
        style={{
          maxHeight: '220px',
          overflowY: 'auto',
          padding: '12px 14px',
          borderRadius: '11px',
          background: 'var(--surface-elevated)',
          border: '1px solid var(--hairline-border)',
          fontSize: '0.78rem',
          color: 'var(--ink-secondary)',
          lineHeight: 1.58,
          whiteSpace: 'pre-line',
        }}
      >
        {waiverText}
        {!hasPlatformNotice && (
          <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed var(--hairline-border-strong)', fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
            {MORE_PLATFORM_WAIVER_NOTICE}
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px' }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '4px' }}>
            Full Legal Name (Digital Signature) *
          </label>
          <input
            type="text"
            required
            value={typedName}
            onChange={(e) => setTypedName(e.target.value)}
            placeholder="e.g. Alex Morgan"
            style={{ width: '100%', padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.84rem' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '4px' }}>
            Emergency Contact (ICE Name)
          </label>
          <input
            type="text"
            value={iceName}
            onChange={(e) => setIceName(e.target.value)}
            placeholder="Partner, family or friend"
            style={{ width: '100%', padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.84rem' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '4px' }}>
            Emergency Phone (Private · Leads Only)
          </label>
          <input
            type="tel"
            value={icePhone}
            onChange={(e) => setIcePhone(e.target.value)}
            placeholder="07700 900123"
            style={{ width: '100%', padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.84rem' }}
          />
        </div>
      </div>

      <div style={{ fontSize: '0.71rem', color: 'var(--ink-muted)', lineHeight: 1.4 }}>
        🔒 UK GDPR: Your ICE number is saved privately on your profile and is only visible to verified volunteer leads on Event Roll Call in an emergency — never shown publicly.
      </div>

      <label
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '8px',
          padding: '9px 11px',
          borderRadius: '10px',
          background: photoOptOut ? 'rgba(139, 92, 246, 0.09)' : 'var(--surface-elevated)',
          border: photoOptOut ? '1px solid rgba(139, 92, 246, 0.35)' : '1px solid var(--hairline-border)',
          fontSize: '0.78rem',
          color: 'var(--ink-primary)',
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        <input
          type="checkbox"
          checked={photoOptOut}
          onChange={(e) => setPhotoOptOut(e.target.checked)}
          style={{ marginTop: '2px' }}
        />
        <span>
          <strong>📷 Prefer not to appear in group photos / social media</strong> — adds a discreet <em>No Photos</em> reminder for leads on Roll Call.
        </span>
      </label>

      <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.8rem', color: 'var(--ink-primary)', fontWeight: 700, cursor: 'pointer' }}>
        <input
          type="checkbox"
          checked={waiverChecked}
          onChange={(e) => setWaiverChecked(e.target.checked)}
          style={{ marginTop: '3px' }}
        />
        <span>I confirm I have read, understood, and agree to this participation acknowledgement &amp; safety waiver.</span>
      </label>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          type="submit"
          disabled={!waiverChecked || typedName.trim().length < 2 || signing}
          className="btn btn-primary interactive-press"
          style={{ padding: '9px 16px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 800, color: '#FFFFFF', opacity: (!waiverChecked || typedName.trim().length < 2) ? 0.55 : 1 }}
        >
          {signing ? 'Saving Waiver...' : user?.id ? 'Sign & Save Waiver ✓' : 'Sign In to Confirm Waiver'}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="btn btn-outline"
            style={{ padding: '8px 14px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 700 }}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

export function ClubWaiverModal({ isOpen, onClose, community, user, redirectPath }) {
  if (!isOpen || !community) return null;
  return (
    <BaseModal isOpen={isOpen} onClose={onClose} maxWidth="580px" title={`🛡️ ${community.name} — Participation Waiver`}>
      <div style={{ padding: '4px 2px' }}>
        <ClubWaiverForm
          community={community}
          user={user}
          redirectPath={redirectPath}
          onSigned={onClose}
          onCancel={onClose}
        />
      </div>
    </BaseModal>
  );
}

export default function CommunityModulesSection({
  community,
  leaderUser,
  coHostUsers = [],
  onOpenProfile,
}) {
  const router = useRouter();
  const { user } = useAppContext();
  const { toast } = useToast();

  const [showWaiverBox, setShowWaiverBox] = useState(false);

  const [showDonateDrawer, setShowDonateDrawer] = useState(false);
  const [donationAmount, setDonationAmount] = useState(10);
  const [includeTip, setIncludeTip] = useState(true);
  const [startingDonation, setStartingDonation] = useState(false);
  const [embeddedCheckout, setEmbeddedCheckout] = useState(null);

  if (!community) return null;

  const hasWaiver = hasCommunityModule(community, 'waiver');
  const hasFirstTimer = hasCommunityModule(community, 'first_timer');
  const hasTeamRota = hasCommunityModule(community, 'team_rota');
  const hasSafeguarding = hasCommunityModule(community, 'safeguarding');
  const hasFundraising = hasCommunityModule(community, 'fundraising');

  if (!hasWaiver && !hasFirstTimer && !hasTeamRota && !hasSafeguarding && !hasFundraising) {
    return null;
  }

  const waiverStatus = getUserWaiverStatus(community, user?.id);
  const userSignedWaiver = waiverStatus.current;
  const rhythmSteps = Array.isArray(community.first_timer_rhythm) ? community.first_timer_rhythm : [];
  const kitItems = Array.isArray(community.first_timer_kit) ? community.first_timer_kit : [];
  const teamMembers = [
    ...(leaderUser ? [{ ...leaderUser, teamRole: 'Lead Organiser' }] : []),
    ...coHostUsers.map((u) => ({ ...u, teamRole: 'Chapter Lead' })),
  ];
  const donateUrl = sanitizeExternalUrl(community.donate_url);
  const shopUrl = sanitizeExternalUrl(community.shop_url);
  const hasStripeConnect = Boolean(
    community.stripe_account_id && !String(community.stripe_account_id).startsWith('acct_express_demo')
  );
  const tipAmount = includeTip ? Math.round(Number(donationAmount || 0) * 0.1 * 100) / 100 : 0;

  const handleStartNativeDonation = async () => {
    if (!user?.id) {
      router.push(`/login?redirect=${encodeURIComponent(`/community/${community.id}`)}`);
      return;
    }
    setStartingDonation(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('Please sign in to donate.');

      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          type: 'club_donation',
          communityId: community.id,
          donationAmount: Number(donationAmount),
          tipAmount: Number(tipAmount),
          embedded: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not start donation checkout.');

      if (data.simulated) {
        toast.success('Thank you for supporting the club! 💛', `£${donationAmount} contribution recorded (test mode).`);
        setShowDonateDrawer(false);
        return;
      }

      if (data.embedded && data.clientSecret) {
        setEmbeddedCheckout({
          clientSecret: data.clientSecret,
          stripeAccount: data.stripeAccount || null,
          title: `Support ${community.name}`,
          subtitle: `£${donationAmount} to ${community.name} (0% platform fee)${tipAmount > 0 ? ` + £${tipAmount.toFixed(2)} optional tip to More` : ''}`,
        });
      } else if (data.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      toast.error('Donation Checkout Failed', err?.message || 'Please try again.');
    } finally {
      setStartingDonation(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', marginBottom: '26px' }}>
      {/* 1. Digital Member Waiver Module */}
      {hasWaiver && (
        <div
          id="club-waiver"
          style={{
            padding: '16px 18px',
            borderRadius: '16px',
            background: userSignedWaiver
              ? 'rgba(16, 185, 129, 0.08)'
              : waiverStatus.needsResign
                ? 'rgba(245, 158, 11, 0.09)'
                : 'rgba(235, 87, 56, 0.06)',
            border: userSignedWaiver
              ? '1px solid rgba(16, 185, 129, 0.32)'
              : waiverStatus.needsResign
                ? '1px solid rgba(245, 158, 11, 0.38)'
                : '1px solid rgba(235, 87, 56, 0.3)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {waiverStatus.needsResign ? (
                <AlertTriangle size={22} color="#f59e0b" style={{ flexShrink: 0 }} />
              ) : (
                <ShieldCheck size={22} color={userSignedWaiver ? '#10b981' : 'var(--brand-accent)'} style={{ flexShrink: 0 }} />
              )}
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  {userSignedWaiver
                    ? 'Participation Waiver Signed ✓'
                    : waiverStatus.needsResign
                      ? 'Waiver Updated — Please Re-Confirm'
                      : 'First-Timer Participation Waiver'}
                  {userSignedWaiver && waiverStatus.photoOptOut && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.68rem', fontWeight: 800, padding: '2px 7px', borderRadius: '99px', background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6' }}>
                      <CameraSlash size={11} /> No Photos
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                  {userSignedWaiver
                    ? `Signed by ${waiverStatus.typedName || 'you'} on ${new Date(waiverStatus.signedAt).toLocaleDateString('en-GB')} · Valid for 12 months on Roll Call.`
                    : waiverStatus.needsResign
                      ? waiverStatus.expired
                        ? 'Your annual waiver has expired — please review and re-confirm before your next session.'
                        : 'The club updated its safety waiver — please review and re-confirm once.'
                      : 'Sign once before your first session — includes private emergency contact (ICE) and optional photo opt-out.'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowWaiverBox((v) => !v)}
              className={userSignedWaiver ? 'btn btn-outline interactive-press' : 'btn btn-primary interactive-press'}
              style={{
                padding: '8px 14px',
                borderRadius: '10px',
                fontSize: '0.8rem',
                fontWeight: 800,
                color: userSignedWaiver ? 'var(--ink-primary)' : '#FFFFFF',
              }}
            >
              {showWaiverBox
                ? 'Hide Waiver'
                : userSignedWaiver
                  ? 'Update ICE / Preferences'
                  : waiverStatus.needsResign
                    ? 'Review & Re-Confirm'
                    : 'Read & Sign Waiver'}
            </button>
          </div>

          {showWaiverBox && (
            <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)' }}>
              <ClubWaiverForm
                community={community}
                user={user}
                redirectPath={`/community/${community.id}`}
                onSigned={() => setShowWaiverBox(false)}
                onCancel={() => setShowWaiverBox(false)}
              />
            </div>
          )}
        </div>
      )}

      {/* 2. Structured First-Timer Guide & Kit List Module */}
      {hasFirstTimer && (rhythmSteps.length > 0 || kitItems.length > 0) && (
        <div style={{ padding: '18px 20px', borderRadius: '18px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--brand-accent)' }}>
              First-Timer Friendly Guide
            </div>
            <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.08rem', fontWeight: 800, margin: '2px 0 0', color: 'var(--ink-primary)' }}>
              What to Expect &amp; What to Bring
            </h3>
          </div>

          {rhythmSteps.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '8px' }}>
              {rhythmSteps.map((step, idx) => {
                const title = typeof step === 'string' ? step : step.title;
                const detail = typeof step === 'string' ? '' : step.detail;
                return (
                  <div key={idx} style={{ padding: '10px 12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--brand-accent)', marginBottom: '2px' }}>
                      {String(idx + 1).padStart(2, '0')} · {title}
                    </div>
                    {detail && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                        {detail}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {kitItems.length > 0 && (
            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--ink-primary)', marginBottom: '7px' }}>
                🎒 What to Bring
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {kitItems.map((item, idx) => (
                  <span
                    key={idx}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '5px 10px',
                      borderRadius: '99px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      color: 'var(--ink-primary)',
                    }}
                  >
                    <CheckCircle2 size={12} color="#10b981" /> {item}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Volunteer Team Grid Module */}
      {hasTeamRota && teamMembers.length > 0 && (
        <div style={{ padding: '18px 20px', borderRadius: '18px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '12px' }}>
            <Users size={17} color="var(--brand-accent)" />
            <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.02rem', fontWeight: 800, margin: 0, color: 'var(--ink-primary)' }}>
              Meet the Volunteer Team
            </h3>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            {teamMembers.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onOpenProfile?.(m.id)}
                className="interactive-press"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '9px',
                  padding: '8px 12px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <img
                  src={resolveUserAvatar(m, m.name)}
                  alt={m.name}
                  style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover' }}
                />
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)' }}>{m.name}</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--ink-secondary)' }}>{m.teamRole}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4. Free-Club Support, Native Donations (0% Club Fee + Optional Donor Tip) & Merch Module */}
      {hasFundraising && (hasStripeConnect || donateUrl || shopUrl) && (
        <div style={{ padding: '18px 20px', borderRadius: '18px', background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.09) 0%, rgba(235, 87, 56, 0.05) 100%)', border: '1px solid rgba(245, 158, 11, 0.32)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ maxWidth: '480px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '3px' }}>
                Support This Community
              </div>
              <div style={{ fontFamily: 'var(--font-heading)', fontSize: '1.02rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
                Back {community.name}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: '3px', lineHeight: 1.45 }}>
                {community.support_pitch || '100% of direct donations go straight to the club (0% More platform fee) to help keep sessions welcoming and free.'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {hasStripeConnect && (
                <button
                  type="button"
                  onClick={() => setShowDonateDrawer((v) => !v)}
                  className="btn btn-primary interactive-press"
                  style={{ padding: '9px 15px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 800, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Heart size={15} weight="fill" /> Donate Direct
                </button>
              )}
              {donateUrl && (
                <a
                  href={donateUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={hasStripeConnect ? 'btn btn-outline interactive-press' : 'btn btn-primary interactive-press'}
                  style={{ padding: '9px 14px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 700, textDecoration: 'none', color: hasStripeConnect ? 'var(--ink-primary)' : '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Heart size={14} /> Donate / JustGiving <ExternalLink size={12} />
                </a>
              )}
              {shopUrl && (
                <a
                  href={shopUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline interactive-press"
                  style={{ padding: '9px 14px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <ShoppingBag size={14} /> Club Shop <ExternalLink size={12} />
                </a>
              )}
            </div>
          </div>

          {showDonateDrawer && hasStripeConnect && (
            <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                {[5, 10, 20, 50].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDonationAmount(amt)}
                    style={{
                      padding: '7px 14px',
                      borderRadius: '99px',
                      fontSize: '0.82rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      border: donationAmount === amt ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                      background: donationAmount === amt ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                      color: donationAmount === amt ? 'var(--brand-accent)' : 'var(--ink-primary)',
                    }}
                  >
                    £{amt}
                  </button>
                ))}
                <input
                  type="number"
                  min={2}
                  max={500}
                  value={donationAmount}
                  onChange={(e) => setDonationAmount(Math.max(2, Math.min(500, Number(e.target.value) || 2)))}
                  aria-label="Custom donation amount in pounds"
                  style={{ width: '74px', padding: '7px 9px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontSize: '0.82rem', fontWeight: 700 }}
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.78rem', color: 'var(--ink-secondary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={includeTip}
                  onChange={(e) => setIncludeTip(e.target.checked)}
                  style={{ marginTop: '2px' }}
                />
                <span>
                  Add an optional <strong style={{ color: 'var(--ink-primary)' }}>10% tip (+£{(Number(donationAmount || 0) * 0.1).toFixed(2)})</strong> to help keep More Community 100% free for grassroots clubs (0% is ever taken from your £{donationAmount} donation).
                </span>
              </label>

              <button
                type="button"
                disabled={startingDonation}
                onClick={handleStartNativeDonation}
                className="btn btn-primary interactive-press"
                style={{ alignSelf: 'flex-start', padding: '9px 16px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 800, color: '#FFFFFF' }}
              >
                {startingDonation
                  ? 'Opening Secure Checkout...'
                  : `Contribute £${(Number(donationAmount || 0) + tipAmount).toFixed(2)} via Stripe`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* 5. Safeguarding & UK Crisis Helpline Footer Module */}
      {hasSafeguarding && (
        <div style={{ padding: '14px 16px', borderRadius: '14px', background: 'rgba(16, 185, 129, 0.06)', border: '1px solid rgba(16, 185, 129, 0.25)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.8rem', fontWeight: 800, color: '#10b981' }}>
            <HeartPulse size={15} /> Safeguarding &amp; Wellbeing Support
            {community.safeguarding_lead_name && (
              <span style={{ fontWeight: 600, color: 'var(--ink-secondary)' }}>· Safeguarding Lead: {community.safeguarding_lead_name}</span>
            )}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
            {DEFAULT_SAFEGUARDING_SUMMARY}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', paddingTop: '2px' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-primary)' }}>Need support right now?</span>
            {UK_CRISIS_HELPLINES.map((h) => (
              <a
                key={h.name}
                href={h.href}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 10px',
                  borderRadius: '99px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  color: 'var(--ink-primary)',
                  textDecoration: 'none',
                }}
              >
                <Phone size={11} color="#10b981" /> {h.name}: {h.detail}
              </a>
            ))}
          </div>
        </div>
      )}

      {embeddedCheckout && (
        <StripeEmbeddedCheckoutModal
          isOpen={true}
          clientSecret={embeddedCheckout.clientSecret}
          stripeAccount={embeddedCheckout.stripeAccount}
          title={embeddedCheckout.title}
          subtitle={embeddedCheckout.subtitle}
          onClose={() => setEmbeddedCheckout(null)}
          onComplete={() => {
            setEmbeddedCheckout(null);
            setShowDonateDrawer(false);
            toast.success('Thank you for supporting the club! 💛', `Your contribution to ${community.name} is confirmed.`);
          }}
        />
      )}
    </div>
  );
}
