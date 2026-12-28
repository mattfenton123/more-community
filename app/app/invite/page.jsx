"use client";
import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useAppContext } from '../../src/context/AppContext';
import { MapPin, Users, Heartbeat as HeartPulse, ArrowRight, Compass } from '@phosphor-icons/react';
import { FALLBACK_IMAGES } from '../../src/lib/constants';
import { getCommunityLocation } from '../../src/lib/location';
import { supabase } from '../../src/lib/supabaseClient';
import { useToast } from '../../src/components/Toast';

export default function InvitePageWrapper() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--surface-canvas)', color: 'var(--brand-accent)' }}>Loading...</div>}>
      <InvitePage />
    </Suspense>
  );
}

function InvitePage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const code = searchParams.get('code');
  const handoverChapterId = searchParams.get('handover');
  const { toast } = useToast();

  const { user, isLoading: appLoading, prescribingLinks, communities, joinCommunity, claimChapterHandover } = useAppContext();
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [chapterTermsAccepted, setChapterTermsAccepted] = useState(false);
  const [prescription, setPrescription] = useState(null);
  const [community, setCommunity] = useState(null);
  const isHandoverInvite = Boolean(handoverChapterId && code && String(code).startsWith('HO-'));

  useEffect(() => {
    // Wait for AppContext initial load before concluding an invite link is missing
    if (appLoading && (!communities || communities.length === 0)) {
      return;
    }
    if (isHandoverInvite) {
      const target = (communities || []).find((c) => c.id === handoverChapterId) || null;
      setCommunity(target);
      setLoading(false);
      return;
    }
    if (!code) {
      setLoading(false);
      return;
    }

    const link = (prescribingLinks || []).find(l => l.id === code);
    if (link) {
      setPrescription(link);
      const targetCommunityId = link.communityId;
      const foundCommunity = targetCommunityId
        ? (communities || []).find(c => c.id === targetCommunityId)
        : (communities || [])[0] || null;
      setCommunity(foundCommunity);
    }
    setLoading(false);
  }, [code, handoverChapterId, isHandoverInvite, prescribingLinks, communities, appLoading]);

  const handleClaimHandover = async () => {
    const returnUrl = `/invite?handover=${encodeURIComponent(handoverChapterId)}&code=${encodeURIComponent(code)}`;
    if (!user?.id) {
      router.push(`/login?mode=signup&redirect=${encodeURIComponent(returnUrl)}`);
      return;
    }
    setJoining(true);
    try {
      const res = await claimChapterHandover(handoverChapterId, code);
      toast.success(`You now lead ${res?.chapterName || community?.name || 'this chapter'}!`, 'Opening your Leader Dashboard...');
      router.push(`/dashboard?community=${encodeURIComponent(handoverChapterId)}`);
    } catch (err) {
      toast.error('Handover Failed', err?.message || 'This handover link may have expired or already been claimed.');
    } finally {
      setJoining(false);
    }
  };

  const handleClaimAndJoin = async () => {
    if (!community) {
      router.push('/discover');
      return;
    }
    const destination = `/community/${community.id}`;
    if (!user?.id) {
      const returnUrl = code ? `/invite?code=${encodeURIComponent(code)}` : destination;
      router.push(`/login?mode=signup&redirect=${encodeURIComponent(returnUrl)}`);
      return;
    }
    setJoining(true);
    try {
      if (code && !isHandoverInvite) {
        try {
          await supabase.rpc('redeem_prescribing_link', { p_code: code });
        } catch {
          // Non-fatal referral counter update
        }
      }
      if (typeof joinCommunity === 'function') {
        await joinCommunity(community.id);
      }
      toast.success(`Welcome to ${community.name}!`, 'You have joined this community.');
      router.push(destination);
    } catch (err) {
      console.error('Invite join error:', err);
      router.push(destination);
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--surface-canvas)' }}>
        <div style={{ color: 'var(--brand-accent)', fontWeight: 600 }}>Loading invite details...</div>
      </div>
    );
  }

  if (isHandoverInvite) {
    const isChildChapter = Boolean(community?.parent_community_id || community?.parentCommunityId);
    const entityLabel = isChildChapter ? 'chapter' : 'community';
    const entityLabelCap = isChildChapter ? 'Chapter' : 'Community';
    const locationLabel = community ? (getCommunityLocation(community) || (isChildChapter ? 'Local Town' : 'Local Area')) : (isChildChapter ? 'Local Chapter' : 'Local Community');
    return (
      <div style={{ minHeight: '100dvh', background: 'var(--surface-canvas)', color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '24px', padding: '36px 28px', width: '100%', maxWidth: '540px', textAlign: 'center', boxShadow: '0 16px 40px rgba(0,0,0,0.18)' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'var(--brand-accent-soft)', border: '1px solid rgba(235, 87, 56, 0.35)', padding: '6px 14px', borderRadius: '20px', color: 'var(--brand-accent)', fontSize: '0.82rem', fontWeight: 700, marginBottom: '18px' }}>
            {isChildChapter ? '🏛️ Official Chapter Leadership Handover' : '🤝 Community Leadership Handover'}
          </div>
          <h1 style={{ fontSize: '1.8rem', fontFamily: 'var(--font-heading)', fontWeight: 800, margin: '0 0 12px', lineHeight: 1.2 }}>
            Lead <span style={{ color: 'var(--brand-accent)' }}>{community?.name || `Your Local ${entityLabelCap}`}</span>
          </h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.95rem', lineHeight: 1.6, marginBottom: '20px' }}>
            {isChildChapter
              ? `You’ve been invited to take over leadership of this chapter (${locationLabel}) — with its page, weekly calendar, and founding chapter network already set up for you. Free forever.`
              : `Your community page (${locationLabel}) — including branding, bio, and events — has been set up and is ready for you to take over. Claim ownership below to open your Leader Dashboard.`}
          </p>
          {isChildChapter && (
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                textAlign: 'left',
                padding: '12px 14px',
                borderRadius: '12px',
                background: 'var(--surface-elevated)',
                border: chapterTermsAccepted ? '1px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--hairline-border-strong)',
                marginBottom: '16px',
                cursor: 'pointer',
                fontSize: '0.8rem',
                color: 'var(--ink-secondary)',
                lineHeight: 1.48,
              }}
            >
              <input
                type="checkbox"
                checked={chapterTermsAccepted}
                onChange={(e) => setChapterTermsAccepted(e.target.checked)}
                style={{ marginTop: '3px', flexShrink: 0 }}
              />
              <span>
                I understand I am volunteering to lead an official chapter of this network; the network brand name, logo, and chapter slot remain part of the founding community.
              </span>
            </label>
          )}
          <button
            type="button"
            disabled={joining || (isChildChapter && Boolean(user?.id) && !chapterTermsAccepted)}
            onClick={handleClaimHandover}
            className="btn btn-primary interactive-press"
            style={{
              width: '100%',
              padding: '15px',
              fontSize: '1rem',
              fontWeight: 800,
              borderRadius: '14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              color: '#FFFFFF',
              opacity: isChildChapter && Boolean(user?.id) && !chapterTermsAccepted ? 0.55 : 1,
            }}
          >
            {joining ? 'Transferring Leadership...' : user?.id ? `Accept & Lead This ${entityLabelCap}` : `Sign Up & Claim ${entityLabelCap}`} <ArrowRight size={18} />
          </button>
          {!user?.id && (
            <button
              type="button"
              onClick={() => {
                const returnUrl = `/invite?handover=${encodeURIComponent(handoverChapterId)}&code=${encodeURIComponent(code)}`;
                router.push(`/login?mode=login&redirect=${encodeURIComponent(returnUrl)}`);
              }}
              className="btn btn-outline interactive-press"
              style={{ width: '100%', marginTop: '10px', padding: '12px 15px', fontSize: '0.88rem', fontWeight: 700, borderRadius: '12px' }}
            >
              Already have a More account? Sign in to claim
            </button>
          )}
          <p style={{ color: 'var(--ink-muted)', fontSize: '0.76rem', marginTop: '12px' }}>
            {isChildChapter
              ? 'Single-use secure handover link — works for both new signups and existing More accounts. Founding HQ remains linked as your parent network.'
              : `Single-use secure handover link — works for both new signups and existing More accounts. Once claimed, you become the primary Leader of this ${entityLabel}.`}
          </p>
        </div>
      </div>
    );
  }

  if (!code) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--surface-canvas)', color: 'var(--ink-primary)', padding: '24px', textAlign: 'center' }}>
        <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'var(--brand-accent-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '20px' }}>
          <Compass size={30} color="var(--brand-accent)" />
        </div>
        <h1 style={{ fontSize: '1.65rem', fontFamily: 'var(--font-heading)', fontWeight: 800, marginBottom: '10px' }}>Find Your Local Community</h1>
        <p style={{ color: 'var(--ink-secondary)', maxWidth: '400px', lineHeight: 1.6 }}>
          Explore local walking groups, clubs, and real-life meetups happening near you on More Community.
        </p>
        <button onClick={() => router.push('/discover')} className="btn btn-primary interactive-press" style={{ marginTop: '24px', padding: '12px 24px', borderRadius: '12px', fontWeight: 700 }}>
          Explore Communities
        </button>
      </div>
    );
  }

  if (!prescription || !community) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--surface-canvas)', color: 'var(--ink-primary)', padding: '24px', textAlign: 'center' }}>
        <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(244,63,94,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '20px' }}>
          <HeartPulse size={30} color="#f43f5e" />
        </div>
        <h1 style={{ fontSize: '1.65rem', fontFamily: 'var(--font-heading)', fontWeight: 800, marginBottom: '12px' }}>Invite Link Not Found</h1>
        <p style={{ color: 'var(--ink-secondary)', maxWidth: '400px', lineHeight: 1.6 }}>
          We couldn’t find an active referral matching this link. You can still browse all local communities directly.
        </p>
        <button onClick={() => router.push('/discover')} className="btn btn-primary interactive-press" style={{ marginTop: '24px', padding: '12px 24px', borderRadius: '12px', fontWeight: 700 }}>
          Explore Communities
        </button>
      </div>
    );
  }

  const locationLabel = getCommunityLocation(community) || 'Local Community';

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--surface-canvas)', color: 'var(--ink-primary)', position: 'relative', overflow: 'hidden' }}>
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: '48%',
        background: `url(${community.image || FALLBACK_IMAGES.walking})`,
        backgroundSize: 'cover', backgroundPosition: 'center', opacity: 0.25
      }}>
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, transparent 0%, var(--surface-canvas) 100%)' }} />
      </div>

      <div style={{ position: 'relative', zIndex: 1, maxWidth: '580px', margin: '0 auto', padding: '56px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
        <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '24px', padding: '36px 28px', width: '100%', marginTop: '24px', boxShadow: '0 16px 40px rgba(0,0,0,0.12)' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'var(--brand-accent-soft)', border: '1px solid rgba(235, 87, 56, 0.3)', padding: '6px 14px', borderRadius: '20px', color: 'var(--brand-accent)', fontSize: '0.82rem', fontWeight: 700, marginBottom: '20px' }}>
            <HeartPulse size={15} /> Community Wellbeing Referral
          </div>

          <h1 style={{ fontSize: '1.9rem', fontFamily: 'var(--font-heading)', fontWeight: 800, color: 'var(--ink-primary)', margin: '0 0 14px 0', lineHeight: 1.2 }}>
            You’ve been invited to join <span style={{ color: 'var(--brand-accent)' }}>{community.name}</span>
          </h1>

          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.98rem', lineHeight: 1.6, marginBottom: '26px' }}>
            Recommended as part of your wellbeing plan: <strong>{prescription.name}</strong>.
          </p>

          <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', marginBottom: '30px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--ink-muted)', fontSize: '0.88rem', fontWeight: 600 }}>
              <MapPin size={15} color="var(--brand-accent)" /> {locationLabel}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--ink-muted)', fontSize: '0.88rem', fontWeight: 600 }}>
              <Users size={15} color="var(--brand-accent)" /> {community.members || 1} members
            </div>
          </div>

          <button
            type="button"
            disabled={joining}
            onClick={handleClaimAndJoin}
            className="btn btn-primary interactive-press"
            style={{ width: '100%', padding: '15px', fontSize: '1rem', fontWeight: 800, borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
          >
            {joining ? 'Joining...' : user?.id ? 'Accept & Join Community' : 'Claim Invite & Sign Up'} <ArrowRight size={18} />
          </button>

          <p style={{ color: 'var(--ink-muted)', fontSize: '0.78rem', marginTop: '14px' }}>
            Free to join — you can leave at any time.
          </p>
        </div>
      </div>
    </div>
  );
}
