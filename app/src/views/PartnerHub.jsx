"use client";
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Users,
  MapPin,
  CalendarBlank as Calendar,
  Storefront as Store,
  MagnifyingGlass as Search,
  CaretRight as ChevronRight,
  Clock,
  CheckCircle as CheckCircle2,
  XCircle,
  ChartBar as BarChart3,
  Medal as Award,
  CreditCard,
  ArrowSquareOut as ExternalLink,
  Sparkle as Sparkles,
  CircleNotch as Loader2,
  Buildings as Building2,
} from '@phosphor-icons/react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { supabase } from '../lib/supabaseClient';
import { getMySponsorAnalyticsAction } from '../lib/actions';
import { useAppContext } from '../context/AppContext';
import {
  cleanLocationName,
  matchCommunityLocation,
  getUkRegionForEntity,
  UK_NATIONS_AND_REGIONS,
} from '../lib/location';
import { getCommunityPath, getCommunitySlug } from '../lib/communityLinks';
import { getEventPath } from '../lib/eventLinks';
import { isEventUpcoming } from '../lib/calendar';
import { isCommunityPubliclyListed, isCommunityDirectory } from '../lib/communityVisibility';
import { useToast } from '../components/Toast';
import AppHeader from '../components/AppHeader';
import MoreIcon, { MoreBadgeIcon } from '../components/ui/MoreIcon';
import SponsorCommunityModal from '../components/SponsorCommunityModal';
import WorkshopPitchModal from '../components/WorkshopPitchModal';

const StripeEmbeddedCheckoutModal = dynamic(
  () => import('../components/StripeEmbeddedCheckoutModal'),
  { ssr: false }
);

const NICHE_CATEGORIES = [
  { id: 'All', label: 'All Niches', iconName: 'grid', tone: 'accent' },
  { id: 'Dogs', label: 'Dogs & Pets', iconName: 'paw', tone: 'amber', match: ['Dog Walking', 'Pets'] },
  { id: 'Running', label: 'Running & Athletics', iconName: 'run', tone: 'accent', match: ['Running', 'Athletics', 'Fitness'] },
  { id: 'Walking', label: 'Walking & Hiking', iconName: 'walk', tone: 'spruce', match: ['Walking', 'Hiking', 'Adventure'] },
  { id: 'Wellness', label: 'Wellness & Yoga', iconName: 'wellness', tone: 'spruce', match: ['Wellness', 'Yoga', 'Mental Health'] },
  { id: 'Creative', label: 'Creative & Arts', iconName: 'palette', tone: 'amber', match: ['Creative', 'Art', 'Photography', 'Craft'] },
  { id: 'Social', label: 'Food & Social', iconName: 'coffee', tone: 'amber', match: ['Food & Drink', 'Social', 'Book Club', 'Coffee'] },
];

export default function PartnerHub() {
  const { communities, events = [], user, refreshData, refreshPartnerProposals } = useAppContext();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const router = useRouter();

  const initialModeParam = searchParams?.get('mode');
  const payProposalParam = searchParams?.get('payProposal');
  const networkParam = searchParams?.get('network');
  const clubParam = searchParams?.get('club');
  const sponsorCheckoutStatus = searchParams?.get('sponsor_checkout');
  const checkoutSessionParam = searchParams?.get('session_id');
  const checkoutProposalParam = searchParams?.get('proposal');
  const [showMediaKit, setShowMediaKit] = useState(false);
  const autoOpenedNetworkRef = useRef(false);

  const [activePortalTab, setActivePortalTab] = useState(
    initialModeParam === 'partners'
      ? 'partners'
      : initialModeParam === 'tracking' || payProposalParam || sponsorCheckoutStatus
        ? 'tracking'
        : 'sponsors'
  ); // 'sponsors' | 'partners' | 'tracking'

  useEffect(() => {
    if (initialModeParam === 'sponsors' || initialModeParam === 'partners' || initialModeParam === 'tracking') {
      setActivePortalTab(initialModeParam);
    } else if (payProposalParam || sponsorCheckoutStatus) {
      setActivePortalTab('tracking');
    }
  }, [initialModeParam, payProposalParam, sponsorCheckoutStatus]);

  const [selectedNiche, setSelectedNiche] = useState('All');
  const [locationSearch, setLocationSearch] = useState('');
  const [selectedRegion, setSelectedRegion] = useState('All Regions');

  // Dedicated modal state (separated cleanly!)
  const [sponsorModalClubs, setSponsorModalClubs] = useState([]);
  const [showSponsorModal, setShowSponsorModal] = useState(false);
  const [workshopModalClub, setWorkshopModalClub] = useState(null);

  // Multi-club sponsor selection state (Business Sponsors tab only)
  const [selectedClubIds, setSelectedClubIds] = useState([]);

  // Live persisted proposals from Supabase (/api/partner-proposals?scope=mine)
  const [myProposals, setMyProposals] = useState([]);
  const [loadingProposals, setLoadingProposals] = useState(false);
  const [sponsorStatsById, setSponsorStatsById] = useState({});
  const [openingBillingPortal, setOpeningBillingPortal] = useState(false);

  // In-app Stripe Embedded Checkout state for activating approved sponsor offers
  const [activatingId, setActivatingId] = useState(null);
  const [embeddedCheckout, setEmbeddedCheckout] = useState(null);
  const autoOpenedPayRef = useRef(false);

  const loadMyProposals = useCallback(async () => {
    if (!user?.id) {
      setMyProposals([]);
      return;
    }
    setLoadingProposals(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) return;
      const res = await fetch('/api/partner-proposals?scope=mine', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setMyProposals(Array.isArray(json?.proposals) ? json.proposals : []);
      }
      try {
        const stats = await getMySponsorAnalyticsAction(token);
        if (stats?.bySponsor) setSponsorStatsById(stats.bySponsor);
      } catch {}
    } catch (err) {
      console.warn('Could not load partner proposals:', err?.message || err);
    } finally {
      setLoadingProposals(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadMyProposals();
  }, [loadMyProposals]);

  // Handle return URL activation if browser redirected back after Stripe payment
  useEffect(() => {
    if (sponsorCheckoutStatus !== 'success' || !checkoutProposalParam || !user?.id) return;
    (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (!token) return;
        const res = await fetch('/api/partner-proposals/activate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            proposalId: checkoutProposalParam,
            sessionId: checkoutSessionParam || undefined,
          }),
        });
        if (res.ok) {
          toast.success('Sponsorship is LIVE! 🎉', 'Your business now appears on the club page and feed.');
          await Promise.all([loadMyProposals(), refreshData?.(), refreshPartnerProposals?.()]);
        }
      } catch {}
    })();
  }, [sponsorCheckoutStatus, checkoutProposalParam, checkoutSessionParam, user?.id, loadMyProposals, refreshData, refreshPartnerProposals, toast]);

  const startSponsorCheckout = useCallback(
    async (proposal) => {
      if (!proposal?.id) return;
      setActivatingId(proposal.id);
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (!token) {
          router.push(`/login?redirect=${encodeURIComponent(`/partner?mode=tracking&payProposal=${proposal.id}`)}`);
          return;
        }

        const res = await fetch('/api/stripe/checkout', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            type: 'sponsor_subscription',
            proposalId: proposal.id,
            communityId: proposal.communityId,
            embedded: true,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Could not start Stripe checkout');

        if (data.simulated) {
          const actRes = await fetch('/api/partner-proposals/activate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ proposalId: proposal.id, sessionId: data.sessionId }),
          });
          if (actRes.ok) {
            toast.success('Sponsorship is LIVE! 🎉', 'Your business is now active across the community.');
            await Promise.all([loadMyProposals(), refreshData?.(), refreshPartnerProposals?.()]);
          }
          return;
        }

        if (data.embedded && data.clientSecret) {
          setEmbeddedCheckout({
            proposalId: proposal.id,
            clientSecret: data.clientSecret,
            stripeAccount: data.stripeAccount || null,
            sessionId: data.sessionId || null,
            returnUrl: data.returnUrl || null,
            title: `Activate ${proposal.title}`,
            subtitle: `£${Number(proposal.monthlyAmount || 15)}/mo monthly sponsorship · Cancel anytime`,
          });
        } else if (data.url) {
          window.location.href = data.url;
        } else {
          throw new Error('Checkout could not be opened. Please try again.');
        }
      } catch (err) {
        toast.error('Checkout failed', err?.message || 'Could not start sponsorship payment');
      } finally {
        setActivatingId(null);
      }
    },
    [router, toast, loadMyProposals, refreshData, refreshPartnerProposals]
  );

  // Auto-open in-app Stripe checkout when arriving from leader approval notification/email (?payProposal=<id>)
  useEffect(() => {
    if (!payProposalParam || autoOpenedPayRef.current || myProposals.length === 0) return;
    const match = myProposals.find((p) => p.id === payProposalParam && p.status === 'approved_awaiting_payment');
    if (match) {
      autoOpenedPayRef.current = true;
      startSponsorCheckout(match);
    }
  }, [payProposalParam, myProposals, startSponsorCheckout]);

  const handleCheckoutComplete = async ({ sessionId }) => {
    const activeProposalId = embeddedCheckout?.proposalId;
    const activeStripeAccount = embeddedCheckout?.stripeAccount;
    setEmbeddedCheckout(null);
    if (!activeProposalId) return;

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (token) {
        const res = await fetch('/api/partner-proposals/activate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            proposalId: activeProposalId,
            sessionId: sessionId || embeddedCheckout?.sessionId,
            stripeAccount: activeStripeAccount || undefined,
          }),
        });
        if (res.ok) {
          toast.success('Sponsorship is LIVE! 🎉', 'Your business now appears on club pages, feed & opt-in roundups.');
        } else {
          toast.success('Payment received!', 'Your sponsorship is activating now.');
        }
      }
      await Promise.all([loadMyProposals(), refreshData?.(), refreshPartnerProposals?.()]);
    } catch {
      await loadMyProposals();
    }
  };

  // Filter welcoming public hosted communities (exclude private, draft, and unclaimed directory listings from 80/20 club sponsorships)
  const availableCommunities = useMemo(() => {
    return (communities || []).filter(
      (c) =>
        c.id !== 'more-leaders-network' &&
        c.accepts_pitches !== false &&
        !c.is_private &&
        isCommunityPubliclyListed(c) &&
        !isCommunityDirectory(c)
    );
  }, [communities]);

  // Group multi-chapter networks (>= 2 active hosted chapters) for 1-click National Network Sponsorship
  const multiChapterNetworks = useMemo(() => {
    const byRoot = new Map();
    availableCommunities.forEach((c) => {
      const rootId = c.parent_community_id || c.id;
      if (!byRoot.has(rootId)) byRoot.set(rootId, []);
      byRoot.get(rootId).push(c);
    });
    const list = [];
    byRoot.forEach((chapters, rootId) => {
      if (chapters.length < 2) return;
      const root = chapters.find((c) => c.id === rootId) || chapters[0];
      const sorted = [root, ...chapters.filter((c) => c.id !== root.id)];
      const rawName = String(root.name || '').trim();
      const brandParts = rawName.split(/\s*[—–-]\s*/);
      const brandName = brandParts.length >= 2 && brandParts[0].trim().length >= 3 ? brandParts[0].trim() : rawName;
      const totalMembers = sorted.reduce((sum, c) => sum + Number(c.members || 1), 0);
      list.push({
        rootId: root.id,
        rootSlug: getCommunitySlug(root, communities),
        brandName,
        root,
        chapters: sorted,
        totalMembers,
      });
    });
    return list.sort((a, b) => b.chapters.length - a.chapters.length);
  }, [availableCommunities, communities]);

  const liveUkReach = useMemo(() => {
    const publicComms = (communities || []).filter(
      (c) => c.id !== 'more-leaders-network' && isCommunityPubliclyListed(c)
    );
    const totalMembers = publicComms.reduce((sum, c) => sum + Number(c.members || 1), 0);
    const liveEventsCount = (events || []).filter((e) => e.status !== 'cancelled' && e.status !== 'proposed').length;
    return {
      clubsCount: publicComms.length,
      networksCount: multiChapterNetworks.length,
      totalMembers,
      liveEventsCount,
    };
  }, [communities, events, multiChapterNetworks.length]);

  // Auto-select & open Sponsor modal when arriving from /network/[id] (?network=<rootId>) or ?club=<id>
  useEffect(() => {
    if (autoOpenedNetworkRef.current || availableCommunities.length === 0) return;
    if (networkParam) {
      const matchNet = multiChapterNetworks.find((n) => n.rootId === networkParam || n.rootSlug === networkParam);
      if (matchNet) {
        autoOpenedNetworkRef.current = true;
        setActivePortalTab('sponsors');
        setSelectedClubIds(matchNet.chapters.map((c) => c.id));
        if (user?.id) {
          setSponsorModalClubs(matchNet.chapters);
          setShowSponsorModal(true);
        }
      }
    } else if (clubParam) {
      const matchClub = availableCommunities.find((c) => c.id === clubParam);
      if (matchClub) {
        autoOpenedNetworkRef.current = true;
        setActivePortalTab('sponsors');
        setSelectedClubIds([matchClub.id]);
        if (user?.id) {
          setSponsorModalClubs([matchClub]);
          setShowSponsorModal(true);
        }
      }
    }
  }, [networkParam, clubParam, availableCommunities, multiChapterNetworks, user?.id]);

  const partnerRegionPills = useMemo(() => {
    const counts = new Map();
    let networkCount = 0;
    const parentIds = new Set(
      availableCommunities.map((c) => c.parent_community_id).filter(Boolean)
    );

    availableCommunities.forEach((c) => {
      const reg = getUkRegionForEntity(c);
      if (reg && reg !== 'United Kingdom') {
        counts.set(reg, (counts.get(reg) || 0) + 1);
      }
      if (c.parent_community_id || parentIds.has(c.id)) {
        networkCount += 1;
      }
    });

    const pills = [{ id: 'All Regions', label: 'All UK', count: availableCommunities.length }];
    if (networkCount > 1) {
      pills.push({ id: 'Multi-Town Networks', label: '🏛️ Multi-Town Networks', count: networkCount });
    }
    UK_NATIONS_AND_REGIONS.forEach((r) => {
      if (counts.has(r.id)) {
        pills.push({ id: r.id, label: r.label, count: counts.get(r.id) });
      }
    });
    return pills;
  }, [availableCommunities]);

  const filteredCommunities = useMemo(() => {
    const parentIds = new Set(
      availableCommunities.map((c) => c.parent_community_id).filter(Boolean)
    );
    return availableCommunities.filter((comm) => {
      if (selectedNiche !== 'All') {
        const nicheDef = NICHE_CATEGORIES.find((n) => n.id === selectedNiche);
        if (nicheDef?.match) {
          const categoryStr = `${comm.category || ''} ${comm.name || ''} ${comm.description || ''}`;
          if (!nicheDef.match.some((m) => categoryStr.toLowerCase().includes(m.toLowerCase()))) {
            return false;
          }
        }
      }
      if (selectedRegion === 'Multi-Town Networks') {
        if (!comm.parent_community_id && !parentIds.has(comm.id)) return false;
      } else if (selectedRegion !== 'All Regions') {
        const commRegion = getUkRegionForEntity(comm);
        if (commRegion !== selectedRegion && !matchCommunityLocation(comm, selectedRegion)) {
          return false;
        }
      }
      if (locationSearch.trim() && !matchCommunityLocation(comm, locationSearch.trim())) {
        return false;
      }
      return true;
    });
  }, [availableCommunities, selectedNiche, selectedRegion, locationSearch]);

  const toggleClubSelection = (clubId) => {
    setSelectedClubIds((prev) =>
      prev.includes(clubId) ? prev.filter((id) => id !== clubId) : [...prev, clubId]
    );
  };

  const selectedClubs = useMemo(
    () => (communities || []).filter((c) => selectedClubIds.includes(c.id)),
    [communities, selectedClubIds]
  );

  const combinedAudience = useMemo(
    () => selectedClubs.reduce((acc, c) => acc + (c.members ?? c.member_count ?? c.members_count ?? 1), 0),
    [selectedClubs]
  );

  const openSponsorFlow = (clubs) => {
    if (!user?.id) {
      router.push(`/login?redirect=${encodeURIComponent('/partner?mode=sponsors')}`);
      return;
    }
    setSponsorModalClubs(clubs);
    setShowSponsorModal(true);
  };

  const openWorkshopFlow = (club) => {
    if (!user?.id) {
      router.push(`/login?redirect=${encodeURIComponent('/partner?mode=partners')}`);
      return;
    }
    setWorkshopModalClub(club);
  };

  const actionNeededCount = myProposals.filter((p) => p.status === 'approved_awaiting_payment').length;
  const isSponsorTab = activePortalTab === 'sponsors';
  const isTrackingTab = activePortalTab === 'tracking';

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--surface-canvas)',
        color: 'var(--ink-primary)',
        paddingBottom: '100px',
      }}
    >
      <AppHeader title="Work With Local Communities" showBack />

      {/* Top Ecosystem Hero & Clear 2-Door Selector */}
      <div
        style={{
          padding: '22px 20px 20px',
          background: isSponsorTab
            ? 'linear-gradient(180deg, rgba(245, 158, 11, 0.10) 0%, transparent 100%)'
            : 'linear-gradient(180deg, rgba(235, 87, 56, 0.10) 0%, transparent 100%)',
          borderBottom: '1px solid var(--hairline-border)',
        }}
      >
        <div style={{ maxWidth: '860px', margin: '0 auto' }}>
          {/* Editorial Photographic Ecosystem Banner */}
          <div
            style={{
              position: 'relative',
              borderRadius: '20px',
              overflow: 'hidden',
              padding: '22px 22px 20px',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '16px',
              background:
                'linear-gradient(115deg, rgba(18, 18, 18, 0.88) 0%, rgba(18, 18, 18, 0.68) 60%, rgba(18, 18, 18, 0.42) 100%), url(/images/leaders-opt.jpg) center/cover no-repeat',
              border: '1px solid var(--hairline-border-strong)',
            }}
          >
            <div style={{ maxWidth: '520px' }}>
              <div style={{ fontSize: '0.73rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.09em', color: '#E5B263' }}>
                Local Partners
              </div>
              <h1 style={{ fontSize: 'clamp(1.45rem, 3.5vw, 1.85rem)', fontWeight: 700, margin: '4px 0 6px', fontFamily: 'var(--font-heading)', lineHeight: 1.18, color: '#F4F1EA' }}>
                Meet your town <em style={{ color: '#F27257', fontStyle: 'italic' }}>in person.</em>
              </h1>
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'rgba(244, 241, 234, 0.85)', lineHeight: 1.5 }}>
                Real neighbours beat another ad in a feed. Sponsor a club from £15/mo (80% funds the club), take a £49/mo Town Spotlight, or host a workshop for £0 upfront.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              {[
                { src: '/images/walking-opt.jpg', alt: 'Walking groups' },
                { src: '/images/wellness-opt.jpg', alt: 'Wellness workshops' },
                { src: '/images/entrepreneurs-opt.jpg', alt: 'Local business community' },
              ].map((img) => (
                <img
                  key={img.src}
                  src={img.src}
                  alt={img.alt}
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '12px',
                    objectFit: 'cover',
                    border: '2px solid rgba(244, 241, 234, 0.35)',
                  }}
                />
              ))}
            </div>
          </div>

          {/* 2 Clear Doors + My Portal Tab */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '10px',
              marginBottom: '16px',
            }}
          >
            <button
              type="button"
              onClick={() => setActivePortalTab('sponsors')}
              className="interactive-press"
              style={{
                textAlign: 'left',
                padding: '14px 16px',
                borderRadius: '16px',
                background: activePortalTab === 'sponsors' ? 'var(--amber-soft)' : 'var(--surface-card)',
                border: activePortalTab === 'sponsors' ? '2px solid var(--amber-500)' : '1px solid var(--hairline-border)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>
                  <MoreBadgeIcon name="store" size={16} boxSize={30} tone="amber" style={{ borderRadius: '9px' }} /> Back a Local Club
                </span>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--amber-400)', whiteSpace: 'nowrap', flexShrink: 0 }}>From £15/mo</span>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                For cafés, pubs, clinics &amp; shops. Sponsor a club (80% to club) or reach the whole town with a Town Spotlight.
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActivePortalTab('partners')}
              className="interactive-press"
              style={{
                textAlign: 'left',
                padding: '14px 16px',
                borderRadius: '16px',
                background: activePortalTab === 'partners' ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
                border: activePortalTab === 'partners' ? '2px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>
                  <MoreBadgeIcon name="workshop" size={16} boxSize={30} tone="accent" style={{ borderRadius: '9px' }} /> Lead a Guest Workshop
                </span>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--brand-secondary)', whiteSpace: 'nowrap', flexShrink: 0 }}>£0 Upfront</span>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                For coaches, instructors &amp; guides. Earn per ticket booked while supporting the club fund.
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActivePortalTab('tracking')}
              className="interactive-press"
              style={{
                textAlign: 'left',
                padding: '14px 16px',
                borderRadius: '16px',
                background: activePortalTab === 'tracking' ? 'var(--brand-secondary-soft)' : 'var(--surface-card)',
                border: activePortalTab === 'tracking' ? '2px solid var(--brand-secondary)' : '1px solid var(--hairline-border)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>
                  <MoreBadgeIcon name="chart" size={16} boxSize={30} tone="spruce" style={{ borderRadius: '9px' }} /> My Portal
                </span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '99px',
                    background: actionNeededCount > 0 ? '#EB5738' : 'var(--surface-elevated)',
                    color: actionNeededCount > 0 ? '#FFFFFF' : 'var(--ink-secondary)',
                  }}
                >
                  {actionNeededCount > 0 ? `${actionNeededCount} Ready to Pay` : `${myProposals.length} Active`}
                </span>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                Track leader approvals, activate live sponsorships in-app, and view your club placements.
              </div>
            </button>
          </div>

          {/* Compact "How it works" 3-step bar for the selected flow */}
          {!isTrackingTab && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '8px',
              }}
            >
              {(isSponsorTab
                ? [
                    { n: '1', title: 'Pick a club, network, or town', desc: 'Back a specific club (80% to club) or take a £49/mo Town Spotlight.' },
                    { n: '2', title: 'Leader or team approves', desc: '100% leader veto keeps every club trusted and authentic.' },
                    { n: '3', title: 'Pay in-app & go live', desc: 'Seen on club pages, feed, opt-in roundups & monthly summary.' },
                  ]
                : [
                    { n: '1', title: 'Pitch your session', desc: 'Set your ticket price, group size & club fund share.' },
                    { n: '2', title: 'Leader picks a date', desc: 'Published directly to the club calendar & Discover feed.' },
                    { n: '3', title: 'Members book in-app', desc: 'Stripe tickets & QR check-in handled automatically.' },
                  ]
              ).map((step) => (
                <div
                  key={step.n}
                  style={{
                    background: 'var(--surface-card)',
                    border: '1px solid var(--hairline-border)',
                    borderRadius: '12px',
                    padding: '10px 12px',
                    display: 'flex',
                    gap: '10px',
                    alignItems: 'flex-start',
                  }}
                >
                  <div
                    style={{
                      width: '22px',
                      height: '22px',
                      borderRadius: '50%',
                      background: isSponsorTab ? 'rgba(245, 158, 11, 0.18)' : 'var(--brand-accent-soft)',
                      color: isSponsorTab ? '#d97706' : 'var(--brand-accent)',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      marginTop: '1px',
                    }}
                  >
                    {step.n}
                  </div>
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--ink-primary)' }}>{step.title}</div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)', lineHeight: 1.35, marginTop: '2px' }}>
                      {step.desc}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div style={{ maxWidth: '860px', margin: '0 auto', padding: '20px 20px 0' }}>
        {isTrackingTab ? (
          /* ===== LIVE MY PORTAL TRACKER ===== */
          <div>
            {!user?.id ? (
              <div
                style={{
                  padding: '36px 20px',
                  textAlign: 'center',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border)',
                  borderRadius: '18px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
                  <MoreBadgeIcon name="shield" size={24} boxSize={48} tone="spruce" />
                </div>
                <h3 style={{ margin: '0 0 6px 0', color: 'var(--ink-primary)' }}>Sign in to view your Portal</h3>
                <p style={{ margin: '0 0 16px 0', fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                  Track leader approvals, activate approved sponsorships in-app, and view live workshops.
                </p>
                <Link
                  href="/login?redirect=%2Fpartner%3Fmode%3Dtracking"
                  className="btn btn-primary"
                  style={{ padding: '10px 20px', borderRadius: '10px', textDecoration: 'none', fontWeight: 700 }}
                >
                  Sign In to Partner Portal
                </Link>
              </div>
            ) : loadingProposals ? (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--ink-muted)' }}>
                <Loader2 size={24} className="spin" style={{ margin: '0 auto 10px' }} />
                <div>Loading your proposals...</div>
              </div>
            ) : myProposals.length === 0 ? (
              <div
                style={{
                  padding: '40px 20px',
                  textAlign: 'center',
                  background: 'var(--surface-card)',
                  border: '1px dashed var(--hairline-border-strong)',
                  borderRadius: '18px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
                  <MoreBadgeIcon name="store" size={24} boxSize={48} tone="amber" />
                </div>
                <h3 style={{ margin: '0 0 6px 0', color: 'var(--ink-primary)' }}>No sponsorships or workshop pitches yet</h3>
                <p style={{ margin: '0 0 18px 0', fontSize: '0.86rem', color: 'var(--ink-secondary)', maxWidth: '420px', marginInline: 'auto' }}>
                  Choose a local club to back as a sponsor or pitch a guest workshop — £0 upfront to get started.
                </p>
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setActivePortalTab('sponsors')}
                    className="btn btn-primary interactive-press"
                    style={{ padding: '10px 18px', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <MoreIcon name="store" size={16} tone="amber" color="#FFFFFF" /> Back a Local Club
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePortalTab('partners')}
                    className="btn btn-outline interactive-press"
                    style={{ padding: '10px 18px', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <MoreIcon name="workshop" size={16} tone="accent" /> Pitch a Workshop
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: '4px' }}>
                  <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '14px', padding: '14px', textAlign: 'center' }}>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#10b981' }}>
                      {myProposals.filter((s) => s.status === 'active').length}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Live</div>
                  </div>
                  <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '14px', padding: '14px', textAlign: 'center' }}>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#EB5738' }}>
                      {actionNeededCount}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Ready to Pay</div>
                  </div>
                  <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '14px', padding: '14px', textAlign: 'center' }}>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#d97706' }}>
                      {myProposals.filter((s) => s.status === 'pending').length}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Pending Review</div>
                  </div>
                </div>

                {myProposals.map((item) => {
                  const targetComm = (communities || []).find((c) => c.id === item.communityId);
                  const isSponsorItem = item.type === 'business_sponsor';
                  const statusCfg =
                    item.status === 'active'
                      ? { label: 'Live & Active', color: '#10b981', bg: 'rgba(16, 185, 129, 0.14)', Icon: CheckCircle2 }
                      : item.status === 'approved_awaiting_payment'
                        ? { label: 'Approved · Complete Payment', color: '#EB5738', bg: 'rgba(235, 87, 56, 0.14)', Icon: CreditCard }
                        : item.status === 'declined'
                          ? { label: 'Declined', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.14)', Icon: XCircle }
                          : { label: 'Pending Leader Review', color: '#d97706', bg: 'rgba(245, 158, 11, 0.14)', Icon: Clock };
                  const StatusIcon = statusCfg.Icon;

                  return (
                    <div
                      key={item.id}
                      style={{
                        background: 'var(--surface-card)',
                        border:
                          item.status === 'approved_awaiting_payment'
                            ? '1.5px solid var(--brand-accent)'
                            : '1px solid var(--hairline-border)',
                        borderRadius: '16px',
                        padding: '16px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', flex: 1, minWidth: '220px' }}>
                          {item.bannerUrl && (
                            <img
                              src={item.bannerUrl}
                              alt={item.title}
                              style={{ width: '50px', height: '50px', borderRadius: '12px', objectFit: 'cover', flexShrink: 0, border: '1px solid var(--hairline-border)' }}
                            />
                          )}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 800,
                                  padding: '2px 8px',
                                  borderRadius: '99px',
                                  background: isSponsorItem ? 'rgba(245, 158, 11, 0.14)' : 'var(--brand-accent-soft)',
                                  color: isSponsorItem ? '#d97706' : 'var(--brand-accent)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                }}
                              >
                                <MoreIcon name={isSponsorItem ? 'store' : 'workshop'} size={13} tone={isSponsorItem ? 'amber' : 'accent'} />
                                {isSponsorItem
                                  ? item.tier === 'town_supporter'
                                    ? 'Town Spotlight (£49/mo)'
                                    : item.tier === 'club_headline'
                                      ? 'Club Headline Partner (£49/mo · £39.20/mo to club)'
                                      : 'Club Supporter (£15/mo · £12/mo to club)'
                                  : 'Guest Workshop'}
                              </span>
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 800,
                                  padding: '2px 8px',
                                  borderRadius: '99px',
                                  background: statusCfg.bg,
                                  color: statusCfg.color,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                              >
                                <StatusIcon size={12} /> {statusCfg.label}
                              </span>
                            </div>
                            <div style={{ fontWeight: 800, fontSize: '1.02rem', color: 'var(--ink-primary)' }}>
                              {item.title}
                            </div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                              {targetComm ? (
                                <>
                                  Club: <strong>{targetComm.name}</strong> ({targetComm.members ?? targetComm.member_count ?? 1} members)
                                </>
                              ) : (
                                <>Target: <strong>Town-Wide Communities</strong></>
                              )}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          {item.status === 'approved_awaiting_payment' && isSponsorItem && (
                            <button
                              type="button"
                              disabled={activatingId === item.id}
                              onClick={() => startSponsorCheckout(item)}
                              className="btn btn-primary interactive-press"
                              style={{
                                padding: '9px 15px',
                                borderRadius: '10px',
                                fontSize: '0.82rem',
                                fontWeight: 800,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                              }}
                            >
                              {activatingId === item.id ? <Loader2 size={14} className="spin" /> : <CreditCard size={14} />}
                              Pay £{Number(item.monthlyAmount || 15)}/mo &amp; Go Live
                            </button>
                          )}

                          {item.status === 'active' && item.sponsorId && (() => {
                            const metrics = sponsorStatsById?.[item.sponsorId];
                            return (
                              <>
                                {metrics && (
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '8px',
                                      padding: '6px 11px',
                                      borderRadius: '10px',
                                      background: 'rgba(16, 185, 129, 0.1)',
                                      border: '1px solid rgba(16, 185, 129, 0.28)',
                                      fontSize: '0.75rem',
                                      fontWeight: 700,
                                      color: '#10b981',
                                    }}
                                  >
                                    <BarChart3 size={13} /> 30d: {metrics.views} views · {metrics.clicks} clicks
                                  </span>
                                )}
                                <Link
                                  href={`/sponsors/${item.sponsorId}`}
                                  className="btn btn-outline interactive-press"
                                  style={{
                                    padding: '8px 12px',
                                    borderRadius: '10px',
                                    fontSize: '0.78rem',
                                    fontWeight: 700,
                                    textDecoration: 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                  }}
                                >
                                  Live Sponsor Page <ExternalLink size={13} />
                                </Link>
                                <button
                                  type="button"
                                  disabled={openingBillingPortal}
                                  onClick={async () => {
                                    setOpeningBillingPortal(true);
                                    try {
                                      const { data: sData } = await supabase.auth.getSession();
                                      const tok = sData?.session?.access_token;
                                      if (!tok) return;
                                      const pRes = await fetch('/api/stripe/portal', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
                                        body: JSON.stringify({
                                          returnUrl: window.location.href,
                                          proposalId: item.id,
                                          communityId: item.communityId,
                                        }),
                                      });
                                      const pJson = await pRes.json();
                                      if (pJson?.url) window.location.href = pJson.url;
                                      else toast.info('Billing Portal', pJson?.error || 'Contact hello@morecommunity.app to adjust billing.');
                                    } catch {
                                      toast.error('Could not open billing portal', 'Please try again.');
                                    } finally {
                                      setOpeningBillingPortal(false);
                                    }
                                  }}
                                  className="btn btn-outline interactive-press"
                                  style={{
                                    padding: '8px 12px',
                                    borderRadius: '10px',
                                    fontSize: '0.78rem',
                                    fontWeight: 700,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                  }}
                                >
                                  <CreditCard size={13} /> {openingBillingPortal ? 'Opening…' : 'Manage Billing'}
                                </button>
                              </>
                            );
                          })()}

                          {item.status === 'active' && item.scheduledEventId && (
                            <Link
                              href={`/events/${item.scheduledEventId}`}
                              className="btn btn-outline interactive-press"
                              style={{
                                padding: '8px 12px',
                                borderRadius: '10px',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                              }}
                            >
                              Live Event Page <ExternalLink size={13} />
                            </Link>
                          )}

                          {targetComm && (
                            <Link
                              href={getCommunityPath(targetComm, communities)}
                              style={{
                                padding: '8px 12px',
                                borderRadius: '10px',
                                background: 'var(--surface-elevated)',
                                border: '1px solid var(--hairline-border)',
                                color: 'var(--ink-primary)',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                            >
                              View Club <ChevronRight size={14} />
                            </Link>
                          )}
                        </div>
                      </div>

                      {item.perk && (
                        <div style={{ fontSize: '0.82rem', padding: '8px 12px', borderRadius: '10px', background: 'var(--amber-soft)', color: 'var(--amber-400)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '7px' }}>
                          <MoreIcon name="sparkles" size={14} tone="amber" />
                          <span>Member Offer: {item.perk}</span>
                        </div>
                      )}
                      {!isSponsorItem && (
                        <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                          Ticket: <strong>{item.ticketPrice > 0 ? `£${item.ticketPrice}` : 'Free'}</strong> · Club Fund Share:{' '}
                          <strong>£{item.clubCut || 0}/ticket</strong> · Capacity: {item.minCapacity}–{item.maxCapacity}
                          {item.sessionDetails?.scheduledDate ? ` · Scheduled: ${item.sessionDetails.scheduledDate} at ${item.sessionDetails.scheduledTime || '10:00'}` : ''}
                        </div>
                      )}
                      {item.leaderNote && (
                        <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', padding: '8px 12px', borderRadius: '10px', background: 'var(--surface-elevated)', display: 'flex', alignItems: 'center', gap: '7px' }}>
                          <MoreIcon name="chat" size={14} tone="spruce" />
                          <span>Leader note: {item.leaderNote}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* ===== SEPARATED DIRECTORY FOR SPONSORS OR WORKSHOPS ===== */
          <>
            {/* Self-Serve Partner Media Kit & Live UK Reach Snapshot */}
            {isSponsorTab && (
              <div style={{ marginBottom: '18px', borderRadius: '16px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => setShowMediaKit((v) => !v)}
                  style={{ width: '100%', padding: '13px 16px', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', textAlign: 'left' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <BarChart3 size={18} color="var(--brand-accent)" />
                    <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: '0.92rem', color: 'var(--ink-primary)' }}>
                      Partner Media Kit &amp; Transparent Pricing
                    </span>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: '99px', background: 'var(--surface-elevated)', color: 'var(--ink-secondary)' }}>
                      {liveUkReach.clubsCount} UK clubs · {liveUkReach.totalMembers}+ members · {liveUkReach.liveEventsCount} events
                    </span>
                  </div>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--brand-accent)', whiteSpace: 'nowrap' }}>
                    {showMediaKit ? 'Hide ↑' : 'View Rates ↓'}
                  </span>
                </button>
                {showMediaKit && (
                  <div style={{ padding: '0 16px 16px', borderTop: '1px solid var(--hairline-border)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', paddingTop: '14px' }}>
                    {[
                      { name: 'Club Supporter', price: '£15/mo', split: '80% (£12) to Club · 20% More', desc: 'Logo, link & member perk on 1 local club page, events & weekly roundups.' },
                      { name: 'Club Headline Partner', price: '£49/mo', split: '80% (£39.20) to Club · 20% More', desc: '1 exclusive headline spot per club + Official Post-Meetup Hub badge.' },
                      { name: 'Multi-Chapter Network', price: '£99/mo', split: '80% (£79.20) to Network · 20% More', desc: 'Headline brand placement across an entire multi-town chapter network (1 HQ approval).' },
                      { name: 'Town Spotlight (Platform Ad)', price: '£49/mo', split: '100% funds keeping More free', desc: 'Town-wide placement across Discover, Home Feed (Partner · Ad) & roundups.' },
                    ].map((card) => (
                      <div key={card.name} style={{ padding: '12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '6px', marginBottom: '4px' }}>
                          <span style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--ink-primary)' }}>{card.name}</span>
                          <span style={{ fontWeight: 800, fontSize: '0.86rem', color: 'var(--brand-accent)' }}>{card.price}</span>
                        </div>
                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#10b981', marginBottom: '5px' }}>{card.split}</div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>{card.desc}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Featured Multi-Chapter National Networks (1-Click Network Sponsorship) */}
            {isSponsorTab && multiChapterNetworks.length > 0 && (
              <div style={{ marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#38bdf8' }}>
                  🏛️ Sponsor a Multi-Town UK Network (1 Approval · All Chapters)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '10px' }}>
                  {multiChapterNetworks.map((net) => (
                    <div
                      key={net.rootId}
                      style={{
                        padding: '15px 16px',
                        borderRadius: '16px',
                        background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.08) 0%, rgba(235, 87, 56, 0.05) 100%)',
                        border: '1.5px solid rgba(56, 189, 248, 0.35)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                        <div>
                          <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: '1.02rem', color: 'var(--ink-primary)' }}>
                            {net.brandName} UK Network
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                            {net.chapters.length} UK chapters · {net.totalMembers >= 25 ? `${net.totalMembers}+ members · ` : 'Weekly sessions · '}From £99/mo
                          </div>
                        </div>
                        <span style={{ fontSize: '0.7rem', fontWeight: 800, padding: '3px 8px', borderRadius: '99px', background: 'rgba(56, 189, 248, 0.16)', color: '#38bdf8', whiteSpace: 'nowrap' }}>
                          {net.chapters.length} Chapters
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => openSponsorFlow(net.chapters)}
                          className="btn btn-primary interactive-press"
                          style={{ padding: '8px 14px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 800, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        >
                          <Store size={14} /> Sponsor All {net.chapters.length} Chapters
                        </button>
                        <Link
                          href={`/network/${net.rootSlug}`}
                          className="btn btn-outline interactive-press"
                          style={{ padding: '8px 12px', borderRadius: '10px', fontSize: '0.78rem', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                        >
                          View UK Map <ExternalLink size={13} />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Multi-Club Collab Events — Sponsor All Co-Hosting Clubs in One Pitch */}
            {isSponsorTab && (() => {
              const collabShowcases = (events || [])
                .filter((ev) => {
                  if (!ev || ev.status === 'cancelled' || ev.status === 'proposed') return false;
                  if (!isEventUpcoming(ev)) return false;
                  const partners = Array.isArray(ev.collabCommunityIds) ? ev.collabCommunityIds.filter(Boolean) : [];
                  return partners.length > 0;
                })
                .map((ev) => {
                  const clubIds = Array.from(new Set([ev.communityId, ...(ev.collabCommunityIds || [])].filter(Boolean)));
                  const clubs = clubIds.map((cid) => (communities || []).find((c) => c.id === cid)).filter(Boolean);
                  const totalReach = clubs.reduce((sum, c) => sum + Number(c.members ?? c.member_count ?? 0), 0);
                  return { event: ev, clubs, totalReach };
                })
                .filter((item) => item.clubs.length >= 2)
                .slice(0, 3);

              if (collabShowcases.length === 0) return null;

              return (
                <div style={{ marginBottom: '22px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        🤝 Multi-Club Collab Activations
                      </div>
                      <h2 style={{ margin: '2px 0 0', fontFamily: 'var(--font-heading)', fontSize: '1.08rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
                        Sponsor Joint Events Across Multiple Clubs
                      </h2>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
                    {collabShowcases.map(({ event: ev, clubs, totalReach }) => (
                      <div
                        key={ev.id}
                        style={{
                          padding: '15px 16px',
                          borderRadius: '16px',
                          background: 'var(--surface-card)',
                          border: '1.5px solid rgba(245, 158, 11, 0.38)',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '10px',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                            <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '2px 8px', borderRadius: '99px', background: 'rgba(245, 158, 11, 0.14)', color: '#d97706' }}>
                              {clubs.length} Collaborating Clubs
                            </span>
                            <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                              📅 {ev.date}
                            </span>
                          </div>
                          <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--ink-primary)', lineHeight: 1.3 }}>
                            {ev.title}
                          </div>
                          <div style={{ fontSize: '0.77rem', color: 'var(--ink-secondary)', marginTop: '4px', lineHeight: 1.4 }}>
                            {clubs.map((c) => c.name).join(' × ')}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', marginTop: '4px' }}>
                            Combined reach: <strong style={{ color: 'var(--ink-primary)' }}>{totalReach > 0 ? `${totalReach}+ members` : `${clubs.length} active clubs`}</strong> · {cleanLocationName(ev.location) || 'UK'}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => openSponsorFlow(clubs)}
                            className="btn btn-primary interactive-press"
                            style={{ flex: 1, padding: '8px 12px', borderRadius: '10px', fontSize: '0.78rem', fontWeight: 800, color: '#FFFFFF' }}
                          >
                            Sponsor All {clubs.length} Clubs →
                          </button>
                          <Link
                            href={getEventPath(ev, events)}
                            className="btn btn-outline interactive-press"
                            style={{ padding: '8px 11px', borderRadius: '10px', fontSize: '0.76rem', fontWeight: 700, textDecoration: 'none' }}
                          >
                            View Event
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Search & Filters */}
            <div style={{ display: 'flex', gap: '10px', marginBottom: '12px', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '220px', position: 'relative' }}>
                <Search size={16} color="var(--ink-muted)" style={{ position: 'absolute', left: '12px', top: '13px' }} />
                <input
                  id="partner-location-search"
                  name="partnerLocationSearch"
                  type="text"
                  aria-label="Search clubs by town or county"
                  placeholder="Search by UK town, county, or network (e.g. Bath, Brighton, Bristol, Scotland)..."
                  value={locationSearch}
                  onChange={(e) => setLocationSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px 12px 11px 36px',
                    borderRadius: '12px',
                    background: 'var(--surface-card)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.88rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>

            {/* Dynamic UK Regional Filter Chips */}
            <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '8px', marginBottom: '10px' }} className="no-scrollbar">
              {partnerRegionPills.map((reg) => {
                const isSelected = selectedRegion === reg.id;
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => setSelectedRegion(reg.id)}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '99px',
                      background: isSelected ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
                      border: isSelected ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                      color: isSelected ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                      fontSize: '0.78rem',
                      fontWeight: isSelected ? 700 : 500,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <span>{reg.label}</span>
                    <span style={{ fontSize: '0.7rem', opacity: 0.85, background: 'var(--surface-elevated)', padding: '1px 6px', borderRadius: '10px' }}>
                      {reg.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Niche Pills */}
            <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '12px', marginBottom: '16px' }} className="no-scrollbar">
              {NICHE_CATEGORIES.map((niche) => {
                const isSelected = selectedNiche === niche.id;
                return (
                  <button
                    key={niche.id}
                    type="button"
                    onClick={() => setSelectedNiche(niche.id)}
                    className="interactive-press"
                    style={{
                      padding: '7px 14px',
                      borderRadius: '99px',
                      border: isSelected ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                      background: isSelected ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
                      color: isSelected ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                      fontSize: '0.8rem',
                      fontWeight: isSelected ? 700 : 500,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <MoreIcon
                      name={niche.iconName || 'grid'}
                      size={15}
                      active={isSelected}
                      tone={niche.tone || 'accent'}
                    />
                    <span>{niche.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Multi-Club Sponsor Floating Bundle Bar */}
            {isSponsorTab && selectedClubIds.length > 0 && (
              <div
                style={{
                  background: 'var(--surface-card)',
                  border: '1.5px solid rgba(245, 158, 11, 0.55)',
                  borderRadius: '16px',
                  padding: '14px 18px',
                  marginBottom: '18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap',
                  boxShadow: '0 8px 24px rgba(245, 158, 11, 0.12)',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
                    {selectedClubIds.length} Local {selectedClubIds.length === 1 ? 'Club' : 'Clubs'} Selected
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                    Combined reach: <strong>{combinedAudience} local members</strong> ·{' '}
                    {selectedClubIds.length >= 4 ? (
                      <strong>Save with Town Spotlight (£49/mo)</strong>
                    ) : (
                      <>
                        <strong>£{selectedClubIds.length * 15}/mo</strong> (£{selectedClubIds.length * 12}/mo direct to club funds)
                      </>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setSelectedClubIds([])}
                    className="btn btn-outline interactive-press"
                    style={{ padding: '8px 12px', borderRadius: '10px', fontSize: '0.8rem' }}
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => openSponsorFlow(selectedClubs)}
                    className="btn btn-primary interactive-press"
                    style={{ padding: '8px 16px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 800 }}
                  >
                    Sponsor Selected ({selectedClubs.length}) →
                  </button>
                </div>
              </div>
            )}

            {/* Directory Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', fontWeight: 600 }}>
                {filteredCommunities.length} {filteredCommunities.length === 1 ? 'Club' : 'Clubs'} Open to{' '}
                {isSponsorTab ? 'Local Sponsors' : 'Guest Workshops'}
              </div>
              {isSponsorTab && filteredCommunities.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const allIds = filteredCommunities.map((c) => c.id);
                    const allSelected = allIds.every((id) => selectedClubIds.includes(id));
                    setSelectedClubIds(
                      allSelected
                        ? selectedClubIds.filter((id) => !allIds.includes(id))
                        : Array.from(new Set([...selectedClubIds, ...allIds]))
                    );
                  }}
                  style={{
                    background: 'rgba(245, 158, 11, 0.14)',
                    border: '1px solid rgba(245, 158, 11, 0.4)',
                    borderRadius: '8px',
                    padding: '5px 12px',
                    color: '#d97706',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {filteredCommunities.every((c) => selectedClubIds.includes(c.id))
                    ? 'Deselect All'
                    : `+ Select All ${filteredCommunities.length} for Town Bundle`}
                </button>
              )}
            </div>

            {/* Community Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {filteredCommunities.length === 0 ? (
                <div
                  style={{
                    padding: '40px 20px',
                    textAlign: 'center',
                    background: 'var(--surface-card)',
                    borderRadius: '16px',
                    border: '1px dashed var(--hairline-border-strong)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
                    <MoreBadgeIcon name="discover" size={24} boxSize={48} tone="accent" />
                  </div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--ink-primary)' }}>No communities found</div>
                  <p style={{ color: 'var(--ink-muted)', fontSize: '0.85rem', margin: '4px 0 0' }}>
                    Try selecting &ldquo;All Niches&rdquo; or clearing your town filter.
                  </p>
                </div>
              ) : (
                filteredCommunities.map((comm) => {
                  const isSelected = isSponsorTab && selectedClubIds.includes(comm.id);
                  const memberCount = comm.members ?? comm.member_count ?? comm.members_count ?? 1;

                  return (
                    <div
                      key={comm.id}
                      style={{
                        background: 'var(--surface-card)',
                        border: isSelected ? '1.5px solid rgba(245, 158, 11, 0.55)' : '1px solid var(--hairline-border)',
                        borderRadius: '16px',
                        padding: '16px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
                        <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', flex: 1, minWidth: 0 }}>
                          <img
                            src={
                              comm.image ||
                              comm.cover_image ||
                              'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=120&q=80'
                            }
                            alt={comm.name}
                            style={{ width: '54px', height: '54px', borderRadius: '14px', objectFit: 'cover', flexShrink: 0 }}
                          />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <h3 style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--ink-primary)', margin: 0 }}>
                                {comm.name}
                              </h3>
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  background: 'var(--brand-accent-soft)',
                                  color: 'var(--brand-accent)',
                                  padding: '2px 8px',
                                  borderRadius: '99px',
                                  fontWeight: 700,
                                }}
                              >
                                {comm.category || 'Community'}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: '4px', flexWrap: 'wrap' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <MapPin size={12} color="var(--brand-accent)" />
                                {cleanLocationName(comm.location_name || comm.city) || 'Local Area'}
                              </span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <Users size={12} />
                                {memberCount >= 25 ? `${memberCount} members` : (comm.activity_level === 'Very Active' ? 'Weekly sessions' : 'Active local club')}
                              </span>
                            </div>

                            {isSponsorTab && comm.support_pitch && (
                              <div style={{ marginTop: '6px', fontSize: '0.77rem', fontWeight: 600, color: '#d97706', lineHeight: 1.4 }}>
                                💛 {comm.support_pitch}
                              </div>
                            )}

                            {comm.description && (
                              <p
                                style={{
                                  margin: '6px 0 0',
                                  fontSize: '0.8rem',
                                  color: 'var(--ink-secondary)',
                                  lineHeight: 1.4,
                                  display: '-webkit-box',
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden',
                                }}
                              >
                                {comm.description}
                              </p>
                            )}
                          </div>
                        </div>

                        {isSponsorTab && (
                          <label
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              cursor: 'pointer',
                              flexShrink: 0,
                              padding: '5px 9px',
                              borderRadius: '8px',
                              background: 'var(--surface-elevated)',
                              border: '1px solid var(--hairline-border)',
                            }}
                          >
                            <input
                              id={`bundle-club-${comm.id}`}
                              name="bundleClubIds"
                              type="checkbox"
                              aria-label={`Include ${comm.name} in sponsorship bundle`}
                              checked={isSelected}
                              onChange={() => toggleClubSelection(comm.id)}
                              style={{ accentColor: '#d97706', width: '16px', height: '16px' }}
                            />
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>Bundle</span>
                          </label>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--hairline-border)', paddingTop: '10px', flexWrap: 'wrap' }}>
                        {isSponsorTab ? (
                          <button
                            type="button"
                            onClick={() => openSponsorFlow([comm])}
                            className="interactive-press"
                            style={{
                              flex: 1,
                              minWidth: '170px',
                              padding: '10px 14px',
                              borderRadius: '10px',
                              background: 'rgba(245, 158, 11, 0.14)',
                              border: '1px solid rgba(245, 158, 11, 0.45)',
                              color: '#d97706',
                              fontSize: '0.83rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                            }}
                          >
                            <Store size={15} />
                            Sponsor This Club (£15/mo)
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openWorkshopFlow(comm)}
                            className="btn btn-primary interactive-press"
                            style={{
                              flex: 1,
                              minWidth: '170px',
                              padding: '10px 14px',
                              borderRadius: '10px',
                              fontSize: '0.83rem',
                              fontWeight: 800,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                            }}
                          >
                            <Calendar size={15} />
                            Pitch a Workshop (£0 Upfront)
                          </button>
                        )}

                        <Link
                          href={getCommunityPath(comm, communities)}
                          style={{
                            padding: '10px 14px',
                            borderRadius: '10px',
                            background: 'var(--surface-elevated)',
                            border: '1px solid var(--hairline-border)',
                            color: 'var(--ink-secondary)',
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            textDecoration: 'none',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          View Club <ChevronRight size={14} />
                        </Link>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Subtle Town-Wide & Corporate Backing Card (Sponsors tab footer) */}
            {isSponsorTab && filteredCommunities.length > 0 && (
              <div
                style={{
                  marginTop: '24px',
                  padding: '18px 20px',
                  borderRadius: '18px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '14px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', maxWidth: '520px' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '12px',
                      background: 'rgba(245, 158, 11, 0.14)',
                      color: '#d97706',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Building2 size={20} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--ink-primary)' }}>
                      Want Town-Wide or Corporate Backing?
                    </div>
                    <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                      Feature across Discover, Home Feed, Events &amp; opt-in Weekly Local Roundups for £49/mo Founding Rate (100% funds keeping More Community free) with a monthly local summary.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openSponsorFlow(filteredCommunities.slice(0, 5))}
                  className="btn btn-outline interactive-press"
                  style={{
                    padding: '9px 16px',
                    borderRadius: '10px',
                    fontSize: '0.82rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Sparkles size={14} /> Explore Town Spotlight (£49/mo)
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Separate Dedicated Modals */}
      <SponsorCommunityModal
        isOpen={showSponsorModal}
        onClose={() => {
          setShowSponsorModal(false);
          setSponsorModalClubs([]);
        }}
        community={sponsorModalClubs[0] || availableCommunities[0]}
        selectedCommunities={sponsorModalClubs}
        onSubmitted={() => {
          setSelectedClubIds([]);
          loadMyProposals();
        }}
      />

      <WorkshopPitchModal
        isOpen={Boolean(workshopModalClub)}
        onClose={() => setWorkshopModalClub(null)}
        community={workshopModalClub}
        onSubmitted={() => {
          loadMyProposals();
        }}
      />

      {/* In-App Stripe Embedded Checkout for Approved Sponsorship Activation */}
      <StripeEmbeddedCheckoutModal
        isOpen={Boolean(embeddedCheckout)}
        clientSecret={embeddedCheckout?.clientSecret || null}
        stripeAccount={embeddedCheckout?.stripeAccount || null}
        sessionId={embeddedCheckout?.sessionId || null}
        returnUrl={embeddedCheckout?.returnUrl || null}
        title={embeddedCheckout?.title || 'Activate Sponsorship'}
        subtitle={embeddedCheckout?.subtitle || 'Complete your monthly sponsorship safely inside More Community'}
        onClose={() => setEmbeddedCheckout(null)}
        onComplete={handleCheckoutComplete}
      />
    </div>
  );
}
