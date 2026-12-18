"use client";
import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Users,
  MapPin,
  MagnifyingGlass as Search,
  CalendarBlank as Calendar,
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
  X,
  List,
  MapTrifold as MapIcon,
  Sparkle as Sparkles,
  SealCheck as BadgeCheck,
  Heart,
  Plus,
  Compass,
} from '@phosphor-icons/react';
import Link from 'next/link';
import { useRouter as useNavigate } from 'next/navigation';
import { useAppContext } from '../../src/context/AppContext';
import { useChat } from '../../src/context/ChatContext';
import { FALLBACK_IMAGES } from '../../src/lib/constants';
import { SkeletonList, SkeletonCard } from '../../src/components/SkeletonCard';
import { useToast } from '../../src/components/Toast';
import dynamic from 'next/dynamic';
import AppHeader from '../../src/components/AppHeader';
import AreaFilterBar from '../../src/components/AreaFilterBar';
import MoreIcon from '../../src/components/ui/MoreIcon';
import TownAlertCard from '../../src/components/TownAlertCard';
import SwipeDiscovery from '../../src/components/SwipeDiscovery';
import GaugeInterestSection from '../../src/components/GaugeInterestSection';
import InfoExplainer from '../../src/components/InfoExplainer';
import { isEventUpcoming, parseEventDateTime } from '../../src/lib/calendar';
import {
  getCommunityLocation,
  getCommunitySearchText,
  getLocationSearchRank,
  stripUkPostcode,
  resolveEntityCoords,
  haversineMiles,
  formatDistanceMiles,
  getUkRegionForEntity,
} from '../../src/lib/location';
import { getCommunitySlug } from '../../src/lib/communityLinks';
import { scoreCommunitySearch } from '../../src/lib/smartSearch';
import {
  isCommunityEligibleForUser,
  getSoftAudienceBoost,
  getDismissedFeaturedIds,
  saveDismissedFeaturedId,
} from '../../src/lib/audienceFilter';
import { isCommunityPubliclyListed } from '../../src/lib/communityVisibility';
import { getEventPath } from '../../src/lib/eventLinks';
import { ACTIVITY_CATEGORIES, matchesActivityCategory } from '../../src/lib/categories';

const MapView = dynamic(() => import('../../src/components/MapView'), { ssr: false });

const VIEW_SCOPE_TABS = [
  { id: 'All', label: 'All Groups', iconName: 'grid', tone: 'accent' },
  { id: 'For You', label: 'For You', iconName: 'sparkles', tone: 'amber' },
  { id: 'Saved', label: 'Saved', iconName: 'heart', tone: 'accent' },
];

const CATEGORY_PILLS = [
  { id: 'All', label: 'All Activities', iconName: 'grid', tone: 'accent' },
  ...ACTIVITY_CATEGORIES,
];

const EXCLUDED_TOWN_PATTERNS = [
  'bewl',
  'various',
  'my local area',
  'local area',
  'global',
  'online',
  'tbc',
  'check events',
  'multiple',
];

const COUNTY_OR_COUNTRY_SUFFIXES = new Set([
  'uk',
  'united kingdom',
  'england',
  'east sussex',
  'west sussex',
  'sussex',
  'kent',
  'surrey',
]);

function normalizeTownLabel(raw) {
  const cleaned = stripUkPostcode(
    String(raw || '')
      .replace(/\s*&\s*other locations.*$/i, '')
      .replace(/\s*\(.*?\)\s*/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';
  if (/^st\.?\s+leonards[\s-]+on[\s-]+sea$/i.test(cleaned)) {
    return 'St Leonards-on-Sea';
  }
  return cleaned;
}

function extractTownFromCommunity(comm) {
  const loc = getCommunityLocation(comm);
  if (!loc) return '';
  const lowerFull = loc.toLowerCase();
  if (EXCLUDED_TOWN_PATTERNS.some((pat) => lowerFull.includes(pat))) return '';

  const parts = loc
    .split(',')
    .map((p) => normalizeTownLabel(p))
    .filter(Boolean);

  // Drop trailing county/country segments (e.g. "East Sussex", "Kent", "UK")
  while (parts.length > 1 && COUNTY_OR_COUNTRY_SUFFIXES.has(parts[parts.length - 1].toLowerCase())) {
    parts.pop();
  }

  const candidate = parts[parts.length - 1] || '';
  if (!candidate) return '';
  const candLower = candidate.toLowerCase();
  if (
    EXCLUDED_TOWN_PATTERNS.some((pat) => candLower.includes(pat)) ||
    COUNTY_OR_COUNTRY_SUFFIXES.has(candLower) ||
    candidate.length > 32
  ) {
    return '';
  }
  return candidate;
}

function stripEmojiAndNormalize(str) {
  return String(str || '')
    .replace(/\uFE0F/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function formatEventDateShort(dateStr, timeStr) {
  const dt = parseEventDateTime(dateStr, timeStr);
  if (dt && !isNaN(dt.getTime())) {
    return dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  return dateStr || 'Upcoming';
}

export default function Discover() {
  const [viewScope, setViewScope] = useState('All'); // 'All' | 'For You' | 'Saved'
  const [activePill, setActivePill] = useState('All'); // Activity category pill (combinable with Area & ViewScope!)
  const [selectedTown, setSelectedTown] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('list'); // 'list' or 'map'
  const [sortBy, setSortBy] = useState('trending');

  const {
    communities,
    user,
    users,
    communityMemberships,
    joinCommunity,
    isLoading,
    events,
    theme,
    saveItem,
    savedItems,
    unsaveItem,
    sponsors,
    sponsorshipAssignments,
    areaFilter,
    setAreaFilter,
    clearAreaFilter,
  } = useAppContext();
  const { messages } = useChat();
  const { toast } = useToast();
  const navigate = useNavigate();

  const isLight =
    theme === 'light' ||
    (theme === 'system' &&
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-theme') === 'light');
  const isLeader = (user?.ledCommunities?.length || 0) > 0;
  const isAdmin = Boolean(user?.isAdmin);
  const [vectorRanks, setVectorRanks] = useState({});
  const [dismissedFeaturedIds, setDismissedFeaturedIds] = useState(() => getDismissedFeaturedIds('community'));
  const filtersHydratedRef = useRef(false);

  // Restore Discover filters from URL on mount so browser Back preserves the user's filtered list
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const q = params.get('q');
      const cat = params.get('category');
      const town = params.get('town');
      const view = params.get('view');
      const sort = params.get('sort');
      if (q) setSearchQuery(q);
      if (cat) setActivePill(cat);
      if (town) setSelectedTown(town);
      if (view === 'map' || view === 'list') setViewMode(view);
      if (sort === 'trending' || sort === 'active' || sort === 'newest') setSortBy(sort);
    } catch {}
    filtersHydratedRef.current = true;
  }, []);

  // Persist active filters into the URL without adding extra history entries
  useEffect(() => {
    if (!filtersHydratedRef.current || typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      const setOrDelete = (key, val, defaultVal) => {
        if (val && val !== defaultVal) url.searchParams.set(key, val);
        else url.searchParams.delete(key);
      };
      setOrDelete('q', searchQuery.trim(), '');
      setOrDelete('category', activePill, 'All');
      setOrDelete('town', selectedTown, 'All');
      setOrDelete('view', viewMode, 'list');
      setOrDelete('sort', sortBy, 'trending');
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      const curUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextUrl !== curUrl) {
        window.history.replaceState(window.history.state, '', nextUrl);
      }
    } catch {}
  }, [searchQuery, activePill, selectedTown, viewMode, sortBy]);

  // Tier 2: debounced AI vector search (pgvector + Gemini embeddings) for natural-language queries
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 4) {
      setVectorRanks({});
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/search/semantic', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: q, target: 'communities', limit: 12 }),
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data?.matches)) {
          const map = {};
          for (const m of data.matches) {
            if (m?.id) map[m.id] = Math.round((m.similarity || 0) * 60);
          }
          setVectorRanks(map);
        }
      } catch {
        // Tier 1 local search still handles everything seamlessly
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  // Publicly listed communities enriched with member, event, distance & chapter network stats
  const enrichedCommunities = useMemo(() => {
    const publicList = (communities || []).filter(
      (c) =>
        isCommunityPubliclyListed(c) &&
        (c.id !== 'more-leaders-network' || isAdmin || isLeader)
    );

    // Count chapters per network root so cards can display "8 UK Chapters"
    const networkCounts = new Map();
    publicList.forEach((c) => {
      const rootId = c.parent_community_id || c.id;
      networkCounts.set(rootId, (networkCounts.get(rootId) || 0) + 1);
    });

    return publicList.map((c) => {
      const fromMap = (communityMemberships?.[c.id] || []).length;
      const members =
        fromMap > 0
          ? fromMap
          : typeof c.members === 'number' && c.members > 0
            ? c.members
            : typeof c.memberCount === 'number' && c.memberCount > 0
              ? c.memberCount
              : 1;
      const cEvents = (events || []).filter(
        (e) => e.communityId === c.id && e.status !== 'cancelled'
      ).length;
      const upcomingEvents = (events || []).filter(
        (e) => e.communityId === c.id && e.status !== 'cancelled' && isEventUpcoming(e)
      ).length;
      const cMessages = (messages || []).filter((m) => m.communityId === c.id).length;
      const activityScore = members * 2 + Math.min(cEvents, 12) * 10 + cMessages;
      const activityLevel = activityScore >= 30 ? 'active' : activityScore >= 10 ? 'growing' : 'new';
      const town = extractTownFromCommunity(c);
      const coords = resolveEntityCoords(c);
      const distanceMiles =
        coords && areaFilter?.lat != null && areaFilter?.lng != null
          ? haversineMiles(areaFilter.lat, areaFilter.lng, coords.lat, coords.lng)
          : null;
      const rootId = c.parent_community_id || c.id;
      const networkChapterCount = networkCounts.get(rootId) || 1;

      return {
        ...c,
        memberCount: members,
        cEvents,
        upcomingEvents,
        activityScore,
        activityLevel,
        extractedTown: town,
        distanceMiles,
        ukRegion: getUkRegionForEntity(c),
        networkChapterCount,
      };
    });
  }, [communities, communityMemberships, events, messages, isAdmin, isLeader, areaFilter?.lat, areaFilter?.lng]);

  // Publicly listed upcoming events (never leak pending/declined chapter events into Map or Swipe)
  const publicCommunityIdSet = useMemo(
    () => new Set(enrichedCommunities.map((c) => c.id)),
    [enrichedCommunities]
  );

  const publicEvents = useMemo(
    () =>
      (events || []).filter(
        (e) => e.status !== 'cancelled' && (!e.communityId || publicCommunityIdSet.has(e.communityId))
      ),
    [events, publicCommunityIdSet]
  );

  // Recommendation Engine (operates on enrichedCommunities so stats & activity badges stay intact)
  const recommendedCommunities = useMemo(() => {
    const eligible = enrichedCommunities.filter((c) =>
      isCommunityEligibleForUser(c, user, { strictForUnknownGender: false })
    );
    const baseList = eligible.length > 0 ? eligible : enrichedCommunities;
    if (!user) return baseList;

    const userInterests = (user.interests || []).map(stripEmojiAndNormalize).filter(Boolean);
    const similarUsers = (users || []).filter(
      (u) =>
        u.id !== user.id &&
        (u.interests || []).some((interest) =>
          userInterests.includes(stripEmojiAndNormalize(interest))
        )
    );

    const scored = baseList.map((c) => {
      let score = getSoftAudienceBoost(c, user) / 10;

      const commTags = (c.tags || []).map(stripEmojiAndNormalize);
      const matchesInterest = commTags.some((t) =>
        userInterests.some((ui) => t.includes(ui) || ui.includes(t))
      );
      if (matchesInterest) score += 3;

      const membershipsForCommunity = communityMemberships?.[c.id] || [];
      const similarUsersJoined = membershipsForCommunity.filter((m) =>
        similarUsers.some((su) => su.id === m.userId)
      ).length;
      score += similarUsersJoined;

      if (typeof c.distanceMiles === 'number' && c.distanceMiles <= 20) {
        score += c.distanceMiles <= 10 ? 5 : 3;
      }

      if (user.bio) {
        const firstWord = user.bio.toLowerCase().trim().split(/\s+/)[0];
        if (firstWord && firstWord.length > 3 && c.description?.toLowerCase().includes(firstWord)) {
          score += 1;
        }
      }

      return { ...c, score };
    });

    const positive = scored.filter((c) => c.score > 0).sort((a, b) => b.score - a.score);
    return positive.length > 0 ? positive : [...enrichedCommunities].sort((a, b) => b.activityScore - a.activityScore);
  }, [enrichedCommunities, user, users, communityMemberships]);

  const isAreaScoped = Boolean(
    (areaFilter?.lat != null && areaFilter?.lng != null && areaFilter?.radiusMiles !== 'all') ||
      areaFilter?.region
  );

  const filteredCommunities = useMemo(() => {
    let list;
    // 1. View Scope ('All' | 'For You' | 'Saved')
    if (viewScope === 'For You') {
      list = [...recommendedCommunities];
    } else if (viewScope === 'Saved') {
      list = enrichedCommunities.filter(
        (c) =>
          (savedItems || []).includes(c.id) ||
          (savedItems || []).some(
            (id) => (events || []).find((e) => e.id === id)?.communityId === c.id
          )
      );
    } else {
      list = [...enrichedCommunities];
    }

    // 2. Global UK Area / 20-mile Haversine Radius or UK Region filter (never hides Saved items)
    if (viewScope !== 'Saved') {
      if (areaFilter?.lat != null && areaFilter?.lng != null && areaFilter?.radiusMiles !== 'all') {
        const maxMiles = Number(areaFilter.radiusMiles) || 20;
        list = list.filter((c) => typeof c.distanceMiles === 'number' && c.distanceMiles <= maxMiles);
      } else if (areaFilter?.region) {
        list = list.filter((c) => c.ukRegion === areaFilter.region);
      }
    }

    // 3. Activity Category Pill filter (combinable with Area & View Scope!)
    if (activePill !== 'All') {
      list = list.filter((c) =>
        matchesActivityCategory(activePill, {
          tags: c.tags || [],
          category: c.category || '',
          name: c.name || '',
          description: c.description || '',
        })
      );
    }

    // Optional URL ?town= deep-link compatibility
    if (selectedTown !== 'All') {
      const targetTown = selectedTown.toLowerCase();
      list = list.filter((c) => {
        const commLoc = getCommunityLocation(c).toLowerCase();
        const commTown = (c.extractedTown || '').toLowerCase();
        if (commTown === targetTown || commLoc.includes(targetTown)) return true;
        const corpus = `${getCommunityLocation(c)} ${getCommunitySearchText(c)}`;
        return getLocationSearchRank(corpus, targetTown) > 0;
      });
    }

    // 4. Semantic smart search (Tier 1 instant fuzzy/synonym/regional + Tier 2 pgvector AI fallback)
    const searchRankById = new Map();
    if (searchQuery.trim()) {
      const q = searchQuery.trim();
      list = list.filter((c) => {
        const commEventTitles = (events || [])
          .filter((e) => e.communityId === c.id && e.status !== 'cancelled')
          .map((e) => `${e.title || ''} ${e.location || ''}`);
        const localRank = scoreCommunitySearch(c, q, {
          locationText: `${getCommunityLocation(c)} ${getCommunitySearchText(c)}`,
          eventTexts: commEventTitles,
        });
        const vecRank = vectorRanks[c.id] || 0;
        const combinedRank = Math.max(localRank, vecRank);
        if (combinedRank > 0) {
          searchRankById.set(c.id, combinedRank);
          return true;
        }
        return false;
      });
    }

    const compareWithSearchRank = (baseCompare) => (a, b) => {
      if (searchRankById.size > 0) {
        const rankDiff = (searchRankById.get(b.id) || 0) - (searchRankById.get(a.id) || 0);
        if (rankDiff !== 0) return rankDiff;
      }
      return baseCompare(a, b);
    };

    if (viewScope === 'For You' && sortBy === 'trending') {
      return searchRankById.size > 0
        ? [...list].sort(compareWithSearchRank(() => 0))
        : list;
    }

    if (sortBy === 'nearest' && areaFilter?.lat != null && areaFilter?.lng != null) {
      list = [...list].sort(
        compareWithSearchRank((a, b) => (a.distanceMiles ?? 9999) - (b.distanceMiles ?? 9999))
      );
    } else if (sortBy === 'trending') {
      list = [...list].sort(compareWithSearchRank((a, b) => b.activityScore - a.activityScore));
    } else if (sortBy === 'newest') {
      list = [...list].sort(
        compareWithSearchRank((a, b) => {
          const tA = new Date(a.createdAt || a.created_at || 0).getTime() || 0;
          const tB = new Date(b.createdAt || b.created_at || 0).getTime() || 0;
          return tB - tA;
        })
      );
    } else if (sortBy === 'active') {
      list = [...list].sort(compareWithSearchRank((a, b) => b.memberCount - a.memberCount));
    }

    return list;
  }, [
    viewScope,
    activePill,
    selectedTown,
    areaFilter,
    enrichedCommunities,
    recommendedCommunities,
    searchQuery,
    user,
    sortBy,
    savedItems,
    events,
    vectorRanks,
  ]);

  // Saved events for the Saved tab
  const savedEventsList = useMemo(
    () => publicEvents.filter((e) => (savedItems || []).includes(e.id)),
    [publicEvents, savedItems]
  );

  // Featured communities carousel: prioritizes Admin "Featured" picks first (filtered by audience eligibility & dismissals),
  // then fills remaining slots with top unjoined personalized matches (location, interests & live activity)
  const featuredCommunities = useMemo(() => {
    const scopedBase = isAreaScoped ? filteredCommunities : enrichedCommunities;
    if (scopedBase.length === 0) return [];
    const joinedSet = new Set(user?.joinedCommunities || []);
    const dismissedSet = new Set(dismissedFeaturedIds || []);
    const eligible = scopedBase.filter(
      (c) => !dismissedSet.has(c.id) && isCommunityEligibleForUser(c, user, { strictForUnknownGender: true })
    );
    const fallbackPool = eligible.length > 0 ? eligible : scopedBase.filter((c) => !dismissedSet.has(c.id));
    if (fallbackPool.length === 0) return [];

    const unjoined = fallbackPool.filter((c) => !joinedSet.has(c.id));
    const pool = unjoined.length >= 2 ? unjoined : fallbackPool;

    const userLoc = (user?.location || '').toLowerCase().trim();
    const userTown = userLoc.split(',')[0]?.trim();
    const userInterests = (user?.interests || []).map((i) => String(i).toLowerCase().trim()).filter(Boolean);

    const scored = pool.map((c) => {
      let score = (c.activityScore || 0) + getSoftAudienceBoost(c, user);
      if (c.featured) score += 80;
      if (!joinedSet.has(c.id)) score += 20;

      let personalizedReason = null;

      // 1. Proximity / Town match
      const commLoc = getCommunityLocation(c).toLowerCase();
      if (typeof c.distanceMiles === 'number' && c.distanceMiles <= 15) {
        score += 45;
        personalizedReason = `Near you (${Math.round(c.distanceMiles)} mi)`;
      } else if (userTown && (commLoc.includes(userTown) || userLoc.includes(commLoc))) {
        score += 40;
        personalizedReason = `Near ${userTown.charAt(0).toUpperCase() + userTown.slice(1)}`;
      }

      // 2. User interests / tags match
      if (userInterests.length > 0) {
        const commTerms = [
          c.category || '',
          ...(Array.isArray(c.tags) ? c.tags : []),
          c.name || '',
        ]
          .join(' ')
          .toLowerCase();
        const matchedInterests = userInterests.filter((interest) => commTerms.includes(interest));
        if (matchedInterests.length > 0) {
          score += matchedInterests.length * 25;
          if (!personalizedReason) {
            personalizedReason = `Matches ${matchedInterests[0]}`;
          }
        }
      }

      // 3. Upcoming event momentum
      if ((c.upcomingEvents || 0) > 0) {
        score += 15;
      }

      return { ...c, _featuredScore: score, _personalizedReason: personalizedReason };
    });

    return scored.sort((a, b) => b._featuredScore - a._featuredScore).slice(0, 6);
  }, [enrichedCommunities, filteredCommunities, isAreaScoped, user, dismissedFeaturedIds]);

  const featuredCommunity = featuredCommunities[0] || null;
  const featuredCarouselRef = useRef(null);
  const [activeFeaturedIdx, setActiveFeaturedIdx] = useState(0);

  useEffect(() => {
    if (activeFeaturedIdx >= featuredCommunities.length && featuredCommunities.length > 0) {
      setActiveFeaturedIdx(0);
      if (featuredCarouselRef.current) {
        featuredCarouselRef.current.scrollTo({ left: 0, behavior: 'smooth' });
      }
    }
  }, [featuredCommunities.length, activeFeaturedIdx]);

  const scrollFeaturedTo = (idx) => {
    const el = featuredCarouselRef.current;
    if (!el || featuredCommunities.length === 0) return;
    const clamped = Math.max(0, Math.min(featuredCommunities.length - 1, idx));
    const slideWidth = el.clientWidth;
    el.scrollTo({ left: clamped * slideWidth, behavior: 'smooth' });
    setActiveFeaturedIdx(clamped);
  };

  // Platform-wide Advertisers / Town Spotlight placements (Discover grid only — never on individual clubs)
  const platformAdverts = useMemo(() => {
    const seen = new Set();
    return (sponsorshipAssignments || [])
      .filter((a) => a.target_type === 'global' || a.target_type === 'region')
      .map((a) => (sponsors || []).find((s) => s.id === a.sponsor_id))
      .filter((s) => {
        if (!s || s.status === 'cancelled' || seen.has(s.id)) return false;
        seen.add(s.id);
        return true;
      });
  }, [sponsors, sponsorshipAssignments]);

  const trackedDiscoverAdIdsRef = useRef(new Set());
  useEffect(() => {
    if (activePill !== 'All' || platformAdverts.length === 0) return;
    platformAdverts.forEach((ad) => {
      if (!ad?.id || trackedDiscoverAdIdsRef.current.has(ad.id)) return;
      trackedDiscoverAdIdsRef.current.add(ad.id);
      fetch('/api/public/sponsor-track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          sponsorId: ad.id,
          eventType: 'badge_impression',
          sourcePath: '/discover',
        }),
      }).catch(() => {});
    });
  }, [platformAdverts, activePill]);

  const openPlatformAdvert = (ad) => {
    if (!ad) return;
    const externalUrl = ad.ctaUrl || ad.cta_url || ad.url || '';
    const isDirectAdvertiser = ad.tier === 'Advertiser' && /^https?:\/\//i.test(externalUrl);
    fetch('/api/public/sponsor-track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        sponsorId: ad.id,
        eventType: isDirectAdvertiser ? 'website_click' : 'profile_view',
        sourcePath: '/discover',
      }),
    }).catch(() => {});
    if (isDirectAdvertiser) {
      window.open(externalUrl, '_blank', 'noopener,noreferrer');
    } else {
      navigate.push('/sponsors/' + ad.id);
    }
  };

  const ActivityBadge = ({ level }) => {
    const conf = isLight
      ? {
          active: {
            bg: 'rgba(21, 128, 61, 0.11)',
            color: '#15803D',
            border: '1px solid rgba(21, 128, 61, 0.28)',
            label: '● Active',
          },
          growing: {
            bg: 'rgba(180, 83, 9, 0.11)',
            color: '#B45309',
            border: '1px solid rgba(180, 83, 9, 0.28)',
            label: '↑ Growing',
          },
          new: {
            bg: 'rgba(29, 78, 216, 0.10)',
            color: '#1D4ED8',
            border: '1px solid rgba(29, 78, 216, 0.24)',
            label: '✦ New',
          },
        }
      : {
          active: {
            bg: 'rgba(58, 142, 118, 0.20)',
            color: '#4ADE80',
            border: '1px solid rgba(74, 222, 128, 0.28)',
            label: '● Active',
          },
          growing: {
            bg: 'rgba(245, 158, 11, 0.16)',
            color: '#FBBF24',
            border: '1px solid rgba(251, 191, 36, 0.28)',
            label: '↑ Growing',
          },
          new: {
            bg: 'rgba(96, 165, 250, 0.16)',
            color: '#93C5FD',
            border: '1px solid rgba(147, 197, 253, 0.28)',
            label: '✦ New',
          },
        };
    const c = conf[level] || conf.new;
    return (
      <span
        style={{
          fontSize: '0.68rem',
          fontWeight: 700,
          padding: '3px 9px',
          borderRadius: '99px',
          background: c.bg,
          color: c.color,
          border: c.border,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '3px',
          lineHeight: 1.2,
        }}
      >
        {c.label}
      </span>
    );
  };

  const handleJoin = async (communityId, communityName) => {
    if (!user?.id) {
      navigate.push('/login?redirect=/discover');
      return;
    }
    await joinCommunity(communityId);
    toast.success('Joined!', `You're now a member of ${communityName}`);
  };

  const showFeatured =
    Boolean(featuredCommunity) &&
    viewScope === 'All' &&
    activePill === 'All' &&
    selectedTown === 'All' &&
    !searchQuery.trim();

  return (
    <div
      className="view-discover"
      style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100dvh',
        background: 'var(--surface-canvas)',
        paddingBottom: viewMode === 'map' ? 0 : '96px',
      }}
    >
      <AppHeader title="Discover" />

      <div
        style={{
          width: '100%',
          maxWidth: '1180px',
          margin: '0 auto',
          padding: '18px 20px 0',
          boxSizing: 'border-box',
        }}
      >
        {/* Guest Welcome Banner */}
        {!user?.id && (
          <div
            style={{
              marginBottom: '18px',
              padding: '14px 18px',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: '0.96rem',
                  fontFamily: 'var(--font-heading)',
                  color: 'var(--ink-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Compass size={16} color="var(--brand-accent)" /> Real-Life Local Communities
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                Free to browse. Open any group to see upcoming meetups, member reviews, and host bios.
              </div>
            </div>
            <button
              onClick={() => navigate.push('/login?redirect=/discover')}
              className="btn btn-primary interactive-press"
              style={{
                padding: '8px 16px',
                borderRadius: '10px',
                fontSize: '0.82rem',
                fontWeight: 700,
                color: '#FFFFFF',
              }}
            >
              Sign In / Join
            </button>
          </div>
        )}

        {/* Editorial Photographic National UK Hero */}
        <div
          style={{
            position: 'relative',
            borderRadius: '22px',
            overflow: 'hidden',
            padding: '22px 22px 20px',
            marginBottom: '18px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: '14px',
            minHeight: '148px',
            background:
              'linear-gradient(110deg, rgba(18, 18, 18, 0.86) 0%, rgba(18, 18, 18, 0.62) 55%, rgba(18, 18, 18, 0.36) 100%), url(/images/hero-opt.jpg) center/cover no-repeat',
            border: '1px solid var(--hairline-border-strong)',
            boxShadow: '0 12px 30px rgba(0, 0, 0, 0.18)',
          }}
        >
          <div>
            <p
              style={{
                margin: 0,
                fontSize: '0.73rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.09em',
                color: '#E5B263',
              }}
            >
              Real-life local communities
            </p>
            <h1
              style={{
                margin: '4px 0 0',
                fontFamily: 'var(--font-heading)',
                fontSize: 'clamp(1.5rem, 3.6vw, 2rem)',
                fontWeight: 700,
                color: '#F4F1EA',
                letterSpacing: '-0.02em',
                lineHeight: 1.15,
              }}
            >
              {areaFilter?.lat != null && areaFilter?.radiusMiles !== 'all'
                ? `Within ${areaFilter.radiusMiles} miles of ${areaFilter.label}`
                : areaFilter?.region
                  ? `Across ${areaFilter.region}`
                  : selectedTown !== 'All'
                    ? selectedTown
                    : 'Across the UK'}
            </h1>
            <p
              style={{
                margin: '6px 0 0',
                fontSize: '0.84rem',
                color: 'rgba(244, 241, 234, 0.84)',
                maxWidth: '480px',
                lineHeight: 1.45,
              }}
            >
              Show up solo or with a friend — cold water dips, walks, coffee clubs, runs &amp; peer-led groups near you.
            </p>
          </div>

          <button
            onClick={() => navigate.push('/create-community')}
            className="interactive-press"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 15px',
              borderRadius: '999px',
              background: '#EB5738',
              border: '1px solid rgba(244, 241, 234, 0.22)',
              color: '#FFFFFF',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: '0 6px 18px rgba(235, 87, 56, 0.35)',
            }}
          >
            <Plus size={14} /> Start a Community
          </button>
        </div>

        {/* Search + List/Map Toggle + Sort Toolbar */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            alignItems: 'center',
            marginBottom: '14px',
          }}
        >
          {/* Search Input */}
          <div
            style={{
              flex: '1 1 260px',
              background: 'var(--surface-card)',
              borderRadius: '12px',
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              color: 'var(--ink-muted)',
              border: '1px solid var(--hairline-border-strong)',
            }}
          >
            <Search size={17} style={{ flexShrink: 0 }} />
            <input
              id="discover-search"
              name="discoverSearch"
              type="text"
              aria-label="Search groups, interests, or towns"
              className="bare-input"
              placeholder="Search groups, interests, or towns..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--ink-primary)',
                outline: 'none',
                flex: 1,
                fontSize: '0.9rem',
                minWidth: 0,
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--ink-muted)',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>

          {/* List / Map Segmented Toggle */}
          <div
            role="group"
            aria-label="View mode"
            style={{
              display: 'inline-flex',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '12px',
              padding: '3px',
              gap: '2px',
            }}
          >
            <button
              onClick={() => setViewMode('list')}
              className="interactive-press"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '9px',
                border: 'none',
                background: viewMode === 'list' ? 'var(--brand-accent)' : 'transparent',
                color: viewMode === 'list' ? '#FFFFFF' : 'var(--ink-secondary)',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <List size={15} /> List
            </button>
            <button
              onClick={() => setViewMode('map')}
              className="interactive-press"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '9px',
                border: 'none',
                background: viewMode === 'map' ? 'var(--brand-accent)' : 'transparent',
                color: viewMode === 'map' ? '#FFFFFF' : 'var(--ink-secondary)',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <MapIcon size={15} /> Map
            </button>
          </div>
          <InfoExplainer explainerKey="member_discover" size={14} />

          {/* Sort Select */}
          {viewMode === 'list' && (
            <select
              id="discover-sort"
              name="discoverSort"
              aria-label="Sort communities"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              style={{
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border-strong)',
                borderRadius: '12px',
                padding: '9px 12px',
                color: 'var(--ink-primary)',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              <option value="trending">Sort: Most Active</option>
              {areaFilter?.lat != null && <option value="nearest">Sort: Nearest First</option>}
              <option value="active">Sort: Most Members</option>
              <option value="newest">Sort: Newest</option>
            </select>
          )}
        </div>

        {/* Row 1: Unified UK Location & 20-Mile Radius Bar + View Scope Tabs (separated cleanly from Activity Pills!) */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            marginBottom: '12px',
          }}
        >
          <AreaFilterBar communities={enrichedCommunities} />

          <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap' }}>
            {VIEW_SCOPE_TABS.map((tab) => {
              const isActive = viewScope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewScope(tab.id)}
                  className="interactive-press"
                  style={{
                    whiteSpace: 'nowrap',
                    padding: '6px 13px',
                    borderRadius: '999px',
                    border: isActive
                      ? '1px solid var(--brand-accent)'
                      : '1px solid var(--hairline-border-strong)',
                    background: isActive ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
                    color: isActive ? 'var(--teal-300)' : 'var(--ink-secondary)',
                    fontWeight: 700,
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <MoreIcon name={tab.iconName} size={14} active={isActive} tone={tab.tone} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 2: Unified Activity Category Pills (combinable with 20-mile Area & View Scope) */}
        <div
          className="hide-scrollbar"
          style={{
            display: 'flex',
            gap: '8px',
            overflowX: 'auto',
            paddingBottom: '14px',
            scrollSnapType: 'x mandatory',
          }}
        >
          {CATEGORY_PILLS.map((pill) => {
            const isActive = activePill === pill.id;
            return (
              <button
                key={pill.id}
                onClick={() => setActivePill(pill.id)}
                className="interactive-press"
                style={{
                  whiteSpace: 'nowrap',
                  padding: '7px 14px',
                  borderRadius: '999px',
                  border: isActive
                    ? '1px solid var(--ink-primary)'
                    : '1px solid var(--hairline-border-strong)',
                  background: isActive ? 'var(--ink-primary)' : 'var(--surface-card)',
                  color: isActive ? 'var(--surface-canvas)' : 'var(--ink-secondary)',
                  fontWeight: isActive ? 700 : 600,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  scrollSnapAlign: 'start',
                }}
              >
                {pill.iconName && (
                  <MoreIcon
                    name={pill.iconName}
                    size={15}
                    active={isActive}
                    tone={pill.tone || 'accent'}
                    color={
                      isActive
                        ? 'currentColor'
                        : pill.tone === 'spruce'
                          ? 'var(--brand-secondary)'
                          : pill.tone === 'amber'
                            ? 'var(--amber-400)'
                            : 'var(--brand-accent)'
                    }
                  />
                )}
                <span>{pill.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= MAP VIEW (Zoom-Searchable UK Map) ================= */}
      {viewMode === 'map' ? (
        <div
          style={{
            width: '100%',
            maxWidth: '1180px',
            margin: '0 auto',
            padding: '0 20px 32px',
            boxSizing: 'border-box',
          }}
        >
          <MapView
            communities={filteredCommunities}
            events={publicEvents.filter((e) => isEventUpcoming(e))}
            initialFilterType="all"
          />
        </div>
      ) : (
        /* ================= LIST VIEW ================= */
        <div
          style={{
            width: '100%',
            maxWidth: '1180px',
            margin: '0 auto',
            padding: '4px 20px 0',
            boxSizing: 'border-box',
          }}
        >
          {/* Featured Communities Swipeable Carousel */}
          {showFeatured && featuredCommunities.length > 0 && (
            <section style={{ marginBottom: '26px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  marginBottom: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                  <span
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: 'var(--brand-accent)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <Sparkles size={13} /> Picked for You
                  </span>
                  {featuredCommunities.length > 1 && (
                    <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                      · Swipe for more ({activeFeaturedIdx + 1}/{featuredCommunities.length})
                    </span>
                  )}
                </div>

                {featuredCommunities.length > 1 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => scrollFeaturedTo(activeFeaturedIdx - 1)}
                      disabled={activeFeaturedIdx === 0}
                      aria-label="Previous featured community"
                      className="interactive-press"
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '50%',
                        background: 'var(--surface-card)',
                        border: '1px solid var(--hairline-border-strong)',
                        color: 'var(--ink-primary)',
                        opacity: activeFeaturedIdx === 0 ? 0.35 : 1,
                        cursor: activeFeaturedIdx === 0 ? 'default' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollFeaturedTo(activeFeaturedIdx + 1)}
                      disabled={activeFeaturedIdx >= featuredCommunities.length - 1}
                      aria-label="Next featured community"
                      className="interactive-press"
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '50%',
                        background: 'var(--surface-card)',
                        border: '1px solid var(--hairline-border-strong)',
                        color: 'var(--ink-primary)',
                        opacity: activeFeaturedIdx >= featuredCommunities.length - 1 ? 0.35 : 1,
                        cursor: activeFeaturedIdx >= featuredCommunities.length - 1 ? 'default' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </div>

              <div
                ref={featuredCarouselRef}
                className="no-scrollbar"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (!el.clientWidth) return;
                  const idx = Math.round(el.scrollLeft / el.clientWidth);
                  if (idx !== activeFeaturedIdx && idx >= 0 && idx < featuredCommunities.length) {
                    setActiveFeaturedIdx(idx);
                  }
                }}
                style={{
                  display: 'flex',
                  overflowX: 'auto',
                  scrollSnapType: 'x mandatory',
                  WebkitOverflowScrolling: 'touch',
                  gap: '14px',
                  scrollBehavior: 'smooth',
                }}
              >
                {featuredCommunities.map((feat) => {
                  const badgeLabel = feat._personalizedReason
                    ? feat._personalizedReason
                    : feat.featured
                      ? 'Featured'
                      : 'Recommended';

                  return (
                    <article
                      key={feat.id}
                      onClick={() =>
                        navigate.push('/community/' + getCommunitySlug(feat, communities))
                      }
                      className="featured-community-hero stagger-item"
                      style={{
                        flex: '0 0 100%',
                        width: '100%',
                        scrollSnapAlign: 'start',
                        marginBottom: 0,
                      }}
                    >
                      {/* Clean Photo Panel with Non-Overlapping Overlay Row */}
                      <div className="featured-hero-media">
                        <img
                          src={feat.image || feat.cover_image || FALLBACK_IMAGES.general}
                          alt={feat.name}
                          loading="lazy"
                          className="featured-hero-img"
                        />
                        <div
                          style={{
                            position: 'absolute',
                            inset: 0,
                            background:
                              'linear-gradient(to bottom, rgba(18,18,18,0.28) 0%, transparent 42%, rgba(18,18,18,0.12) 100%)',
                            pointerEvents: 'none',
                          }}
                        />
                        <div
                          style={{
                            position: 'absolute',
                            top: '12px',
                            left: '12px',
                            right: '12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                          }}
                        >
                          <span
                            style={{
                              background: 'var(--brand-accent)',
                              color: '#FFFFFF',
                              padding: '5px 11px',
                              borderRadius: '999px',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              letterSpacing: '0.02em',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              boxShadow: '0 4px 14px rgba(0,0,0,0.22)',
                              minWidth: 0,
                              maxWidth: 'calc(100% - 98px)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Sparkles size={12} style={{ flexShrink: 0 }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {badgeLabel}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDismissedFeaturedIds(saveDismissedFeaturedId('community', feat.id));
                            }}
                            title="Hide this suggestion"
                            className="interactive-press"
                            style={{
                              background: 'rgba(18, 18, 18, 0.72)',
                              backdropFilter: 'blur(8px)',
                              color: 'rgba(255, 255, 255, 0.92)',
                              border: '1px solid rgba(255, 255, 255, 0.2)',
                              borderRadius: '999px',
                              padding: '5px 10px',
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              flexShrink: 0,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            Not for me <X size={11} />
                          </button>
                        </div>
                      </div>

                      {/* Editorial Content Panel */}
                      <div className="featured-hero-body">
                        <div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              flexWrap: 'wrap',
                              marginBottom: '10px',
                            }}
                          >
                            {feat.category && (
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.06em',
                                  padding: '3px 9px',
                                  borderRadius: '999px',
                                  background: 'var(--surface-elevated)',
                                  color: 'var(--ink-secondary)',
                                  border: '1px solid var(--hairline-border)',
                                }}
                              >
                                {feat.category}
                              </span>
                            )}
                            {feat.activityLevel && (
                              <ActivityBadge level={feat.activityLevel} />
                            )}
                          </div>

                          <h2
                            style={{
                              margin: '0 0 8px 0',
                              fontSize: 'clamp(1.32rem, 2.4vw, 1.72rem)',
                              fontFamily: 'var(--font-heading)',
                              fontWeight: 700,
                              color: 'var(--ink-primary)',
                              lineHeight: 1.18,
                              letterSpacing: '-0.02em',
                            }}
                          >
                            <Link
                              href={`/community/${getCommunitySlug(feat, communities)}`}
                              onClick={(e) => e.stopPropagation()}
                              style={{ color: 'inherit', textDecoration: 'none' }}
                            >
                              {feat.name}
                            </Link>
                          </h2>

                          <p
                            style={{
                              margin: '0 0 14px 0',
                              fontSize: '0.88rem',
                              color: 'var(--ink-secondary)',
                              display: '-webkit-box',
                              WebkitLineClamp: 3,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                              lineHeight: 1.55,
                            }}
                          >
                            {feat.description}
                          </p>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '14px',
                              flexWrap: 'wrap',
                              fontSize: '0.8rem',
                              color: 'var(--ink-secondary)',
                              fontWeight: 600,
                            }}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                              <Users size={14} color="var(--brand-accent)" /> {feat.memberCount} member
                              {feat.memberCount === 1 ? '' : 's'}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                              <MapPin size={14} color="var(--brand-accent)" /> {getCommunityLocation(feat)}
                            </span>
                            {feat.upcomingEvents > 0 && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                <Calendar size={14} color="var(--brand-accent)" /> {feat.upcomingEvents} upcoming
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Editorial Footer CTA */}
                        <div
                          style={{
                            paddingTop: '14px',
                            borderTop: '1px solid var(--hairline-border)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '12px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <span
                            style={{
                              fontSize: '0.78rem',
                              color: 'var(--ink-muted)',
                              fontWeight: 600,
                            }}
                          >
                            {feat.cost && feat.cost !== 'Free'
                              ? feat.cost
                              : 'Free to join'}
                          </span>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '8px 16px',
                              borderRadius: '999px',
                              background: 'var(--brand-accent)',
                              color: '#FFFFFF',
                              fontSize: '0.82rem',
                              fontWeight: 700,
                            }}
                          >
                            Explore group <ChevronRight size={15} />
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Carousel Dots */}
              {featuredCommunities.length > 1 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    marginTop: '12px',
                  }}
                >
                  {featuredCommunities.map((feat, idx) => {
                    const active = idx === activeFeaturedIdx;
                    return (
                      <button
                        key={feat.id}
                        type="button"
                        onClick={() => scrollFeaturedTo(idx)}
                        aria-label={`View featured group ${idx + 1}: ${feat.name}`}
                        style={{
                          width: active ? '22px' : '7px',
                          height: '7px',
                          borderRadius: '999px',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          background: active ? 'var(--brand-accent)' : 'var(--hairline-border-strong)',
                          transition: 'all 0.2s ease',
                        }}
                      />
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Section Heading */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '14px',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-heading)',
                fontSize: '1.2rem',
                fontWeight: 700,
                color: 'var(--ink-primary)',
              }}
            >
              {activePill === 'For You'
                ? 'Recommended for You'
                : activePill === 'Saved'
                  ? 'Your Saved Groups & Events'
                  : activePill === 'Nearby'
                    ? 'Communities Near You'
                    : selectedTown !== 'All'
                      ? `Groups in ${selectedTown}`
                      : activePill !== 'All'
                        ? `${activePill} Communities`
                        : 'Explore Communities'}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {(viewScope !== 'All' || activePill !== 'All' || selectedTown !== 'All' || searchQuery.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setViewScope('All');
                    setActivePill('All');
                    setSelectedTown('All');
                    setSearchQuery('');
                  }}
                  className="interactive-press"
                  style={{
                    background: 'var(--brand-accent-soft)',
                    border: '1px solid rgba(235, 87, 56, 0.3)',
                    color: 'var(--brand-accent)',
                    borderRadius: '999px',
                    padding: '3px 10px',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Clear filters ×
                </button>
              )}
              <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                {filteredCommunities.length} group{filteredCommunities.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          {/* For You Context & Swipe Deck */}
          {viewScope === 'For You' && (
            <div style={{ marginBottom: '20px' }}>
              <div
                style={{
                  marginBottom: '14px',
                  fontSize: '0.83rem',
                  color: 'var(--teal-300)',
                  background: 'var(--brand-accent-soft)',
                  padding: '9px 14px',
                  borderRadius: '10px',
                  border: '1px solid rgba(235, 87, 56, 0.25)',
                  fontWeight: 500,
                }}
              >
                Tailored to your interests, location, and active groups nearby.
              </div>
              <SwipeDiscovery
                inline={true}
                events={publicEvents.filter(
                  (e) => isEventUpcoming(e) && !(savedItems || []).includes(e.id)
                )}
                communities={enrichedCommunities}
                onClose={() => {}}
                onSave={(item) => {
                  saveItem(item.id);
                  toast.success('Saved!', 'Added to your Saved list.');
                }}
              />
            </div>
          )}

          {/* Saved Events Sub-section (only rendered when there are saved events, or empty state when nothing is saved at all) */}
          {viewScope === 'Saved' && savedEventsList.length > 0 && (
            <div style={{ marginBottom: '24px' }}>
              <div
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  color: 'var(--ink-muted)',
                  marginBottom: '10px',
                }}
              >
                Saved Meetups ({savedEventsList.length})
              </div>
              <div className="desktop-grid-layout" style={{ gap: '14px' }}>
                {savedEventsList.map((event) => {
                  const community = enrichedCommunities.find((c) => c.id === event.communityId);
                  return (
                    <div
                      key={event.id}
                      className="interactive-press"
                      onClick={() => navigate.push(getEventPath(event, events))}
                      style={{
                        background: 'var(--surface-card)',
                        border: '1px solid var(--hairline-border)',
                        borderRadius: '16px',
                        overflow: 'hidden',
                        display: 'flex',
                        gap: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      <img
                        src={event.image || community?.image || FALLBACK_IMAGES.event}
                        alt={event.title}
                        style={{ width: '104px', minHeight: '96px', objectFit: 'cover', objectPosition: 'center center', flexShrink: 0 }}
                      />
                      <div style={{ padding: '12px 4px 12px 0', flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            color: 'var(--teal-300)',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            marginBottom: '3px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {community?.name || 'Community Event'}
                        </div>
                        <div
                          style={{
                            fontFamily: 'var(--font-heading)',
                            fontWeight: 700,
                            color: 'var(--ink-primary)',
                            fontSize: '0.95rem',
                            lineHeight: 1.25,
                            marginBottom: '6px',
                          }}
                        >
                          {event.title}
                        </div>
                        <div
                          style={{
                            fontSize: '0.78rem',
                            color: 'var(--ink-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <Calendar size={12} /> {formatEventDateShort(event.date, event.time)}
                        </div>
                      </div>
                      <div style={{ padding: '10px' }}>
                        <button
                          aria-label="Remove saved event"
                          onClick={(e) => {
                            e.stopPropagation();
                            unsaveItem(event.id);
                          }}
                          style={{
                            background: 'var(--surface-elevated)',
                            border: '1px solid var(--hairline-border)',
                            width: '32px',
                            height: '32px',
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#DC2626',
                            cursor: 'pointer',
                          }}
                        >
                          <Heart size={15} color="#DC2626" weight="fill" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Community Listings Grid */}
          {isLoading ? (
            <SkeletonList count={5} Component={SkeletonCard} />
          ) : (
            <>
              <div
                className="desktop-grid-layout"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(min(300px, 100%), 1fr))',
                  gap: '18px',
                }}
              >
                {(showFeatured && featuredCommunities.length === 1 && featuredCommunity
                  ? filteredCommunities.filter((c) => c.id !== featuredCommunity.id)
                  : filteredCommunities
                ).map((community, index, list) => {
                  const isMember = Boolean(user?.joinedCommunities?.includes(community.id));
                  const isSaved = (savedItems || []).includes(community.id);
                  const primaryTag = community.category || community.tags?.[0] || null;
                  const firstAdIndex = list.length > 1 ? 1 : 0;
                  const secondAdIndex = list.length >= 4 ? 3 : list.length === 3 ? 2 : -1;
                  const injectedAd =
                    activePill === 'All'
                      ? index === firstAdIndex
                        ? platformAdverts[0] || null
                        : index === secondAdIndex
                          ? platformAdverts[1] || null
                          : null
                      : null;

                  return (
                    <React.Fragment key={community.id}>
                      {injectedAd && (() => {
                        const adHero = injectedAd.heroImage || injectedAd.hero_image || '';
                        const adCta = injectedAd.ctaText || injectedAd.cta_text || 'Explore';
                        const isAdvertiser = injectedAd.tier === 'Advertiser';
                        return (
                        <article
                          onClick={() => openPlatformAdvert(injectedAd)}
                          className="stagger-item interactive-press"
                          style={{
                            borderRadius: '16px',
                            overflow: 'hidden',
                            background: 'var(--surface-card)',
                            border: '1px solid rgba(217, 119, 6, 0.35)',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                          }}
                        >
                          <div
                            style={{
                              width: '100%',
                              aspectRatio: '16 / 9',
                              background: 'var(--surface-elevated)',
                              position: 'relative',
                              overflow: 'visible',
                            }}
                          >
                            <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
                              {adHero && (
                                <img
                                  src={adHero}
                                  alt={injectedAd.name}
                                  loading="lazy"
                                  style={{
                                    width: '100%',
                                    height: '100%',
                                    objectFit: 'cover',
                                    display: 'block',
                                  }}
                                />
                              )}
                              <div
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  background:
                                    'linear-gradient(to top, rgba(18,18,18,0.48) 0%, transparent 55%)',
                                }}
                              />
                            </div>
                            <div
                              style={{
                                position: 'absolute',
                                top: '12px',
                                right: '12px',
                                background: 'rgba(20, 20, 20, 0.78)',
                                backdropFilter: 'blur(8px)',
                                border: '1px solid rgba(255,255,255,0.18)',
                                padding: '4px 10px',
                                borderRadius: '99px',
                                fontSize: '0.66rem',
                                fontWeight: 700,
                                color: '#FFFFFF',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                letterSpacing: '0.04em',
                                textTransform: 'uppercase',
                              }}
                            >
                              {isAdvertiser ? 'Partner · Ad' : <><BadgeCheck size={12} /> Partner</>}
                            </div>
                            <div
                              style={{
                                position: 'absolute',
                                bottom: '-18px',
                                left: '16px',
                                width: '48px',
                                height: '48px',
                                borderRadius: '12px',
                                background: '#FFFFFF',
                                border: '2px solid var(--surface-card)',
                                overflow: 'hidden',
                                boxShadow: '0 4px 12px rgba(0,0,0,0.18)',
                                padding: String(injectedAd.logo || '').endsWith('.svg') ? '0' : '3px',
                              }}
                            >
                              <img
                                src={injectedAd.logo}
                                alt={injectedAd.name}
                                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                              />
                            </div>
                          </div>

                          <div
                            style={{
                              padding: '24px 16px 16px',
                              flex: 1,
                              display: 'flex',
                              flexDirection: 'column',
                            }}
                          >
                            <h3
                              style={{
                                margin: '0 0 3px 0',
                                fontFamily: 'var(--font-heading)',
                                fontSize: '1.08rem',
                                color: 'var(--ink-primary)',
                              }}
                            >
                              {injectedAd.name}
                            </h3>
                            {injectedAd.tagline && (
                              <div
                                style={{
                                  fontSize: '0.77rem',
                                  fontWeight: 700,
                                  color: '#d97706',
                                  marginBottom: '6px',
                                  lineHeight: 1.3,
                                }}
                              >
                                {injectedAd.tagline}
                              </div>
                            )}
                            <p
                              style={{
                                margin: '0 0 14px 0',
                                fontSize: '0.84rem',
                                color: 'var(--ink-secondary)',
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                                lineHeight: 1.45,
                              }}
                            >
                              {injectedAd.bio}
                            </p>
                            <div
                              style={{
                                marginTop: 'auto',
                                paddingTop: '12px',
                                borderTop: '1px solid var(--hairline-border)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                              }}
                            >
                              <span style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                                {isAdvertiser ? 'Featured Advertiser' : 'Supporting local communities'}
                              </span>
                              <span
                                style={{
                                  fontSize: '0.8rem',
                                  fontWeight: 700,
                                  color: 'var(--brand-accent)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px',
                                }}
                              >
                                {adCta.replace(/\s*→$/, '')} <ChevronRight size={14} />
                              </span>
                            </div>
                          </div>
                        </article>
                        );
                      })()}

                      {/* Organic Community Listing Card */}
                      <article
                        onClick={() =>
                          navigate.push('/community/' + getCommunitySlug(community, communities))
                        }
                        className="stagger-item interactive-press"
                        style={{
                          borderRadius: '16px',
                          overflow: 'hidden',
                          background: 'var(--surface-card)',
                          border: '1px solid var(--hairline-border)',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        {/* Cover Photo */}
                        <div
                          style={{
                            width: '100%',
                            aspectRatio: '16 / 9',
                            background: community.image || community.cover_image
                              ? `var(--surface-elevated) url("${community.cover_image || community.image}") center center/cover no-repeat`
                              : 'linear-gradient(135deg, var(--brand-accent), var(--surface-elevated))',
                            position: 'relative',
                          }}
                        >
                          {primaryTag && (
                            <span
                              style={{
                                position: 'absolute',
                                top: '12px',
                                left: '12px',
                                background: 'rgba(20, 18, 15, 0.78)',
                                backdropFilter: 'blur(8px)',
                                border: '1px solid rgba(255, 255, 255, 0.16)',
                                padding: '4px 10px',
                                borderRadius: '99px',
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                color: '#FFFFFF',
                                lineHeight: 1.25,
                              }}
                            >
                              {primaryTag}
                            </span>
                          )}

                          {/* Quick Save Heart Overlay */}
                          <button
                            className="interactive-press"
                            aria-label={isSaved ? 'Remove from saved' : 'Save community'}
                            title={isSaved ? 'Remove from saved' : 'Save community'}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isSaved) {
                                unsaveItem(community.id);
                                toast.info('Removed', 'Removed from saved communities');
                              } else {
                                saveItem(community.id);
                                toast.success('Saved!', 'Added to your Saved list');
                              }
                            }}
                            style={{
                              position: 'absolute',
                              top: '10px',
                              right: '10px',
                              background: 'rgba(20, 18, 15, 0.72)',
                              backdropFilter: 'blur(8px)',
                              border: '1px solid rgba(255, 255, 255, 0.18)',
                              width: '34px',
                              height: '34px',
                              borderRadius: '50%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              color: isSaved ? '#F87171' : '#FFFFFF',
                            }}
                          >
                            <Heart
                              size={15}
                              weight={isSaved ? 'fill' : 'duotone'}
                              color={isSaved ? '#EF4444' : '#FFFFFF'}
                            />
                          </button>

                          {/* Optional Club Logo Corner Badge (keeps real photo front & centre) */}
                          {community.logo_url && (
                            <div
                              style={{
                                position: 'absolute',
                                bottom: '10px',
                                left: '10px',
                                width: '36px',
                                height: '36px',
                                borderRadius: '10px',
                                background: '#FFFFFF',
                                border: '1.5px solid rgba(255, 255, 255, 0.92)',
                                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
                                padding: '3px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                overflow: 'hidden',
                              }}
                            >
                              <img
                                src={community.logo_url}
                                alt={`${community.name} logo`}
                                loading="lazy"
                                style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                              />
                            </div>
                          )}
                        </div>

                        {/* Card Body */}
                        <div
                          style={{
                            padding: '16px',
                            flex: 1,
                            display: 'flex',
                            flexDirection: 'column',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              marginBottom: '6px',
                            }}
                          >
                            <h3
                              style={{
                                margin: 0,
                                fontFamily: 'var(--font-heading)',
                                fontSize: '1.08rem',
                                fontWeight: 700,
                                color: 'var(--ink-primary)',
                                lineHeight: 1.25,
                              }}
                            >
                              <Link
                                href={`/community/${getCommunitySlug(community, communities)}`}
                                onClick={(e) => e.stopPropagation()}
                                style={{ color: 'inherit', textDecoration: 'none' }}
                              >
                                {community.name}
                              </Link>
                            </h3>
                            {community.verified && (
                              <BadgeCheck size={15} color="var(--brand-secondary)" style={{ flexShrink: 0 }} />
                            )}
                          </div>

                          <p
                            style={{
                              margin: '0 0 12px 0',
                              fontSize: '0.84rem',
                              color: 'var(--ink-secondary)',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                              lineHeight: 1.45,
                            }}
                          >
                            {community.description}
                          </p>

                          {/* Listing Meta & High-Contrast Pills */}
                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: '8px',
                              alignItems: 'center',
                              marginBottom: '14px',
                            }}
                          >
                            <ActivityBadge level={community.activityLevel} />

                            {typeof community.distanceMiles === 'number' && (
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  padding: '3px 9px',
                                  borderRadius: '99px',
                                  background: 'var(--surface-elevated)',
                                  color: 'var(--ink-secondary)',
                                  border: '1px solid var(--hairline-border)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px',
                                  lineHeight: 1.2,
                                }}
                              >
                                <MapPin size={10} /> {formatDistanceMiles(community.distanceMiles)}
                              </span>
                            )}

                            {community.networkChapterCount > 1 && (
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  padding: '3px 9px',
                                  borderRadius: '99px',
                                  background: 'var(--brand-accent-soft)',
                                  color: 'var(--teal-300)',
                                  border: '1px solid rgba(235, 87, 56, 0.3)',
                                  lineHeight: 1.2,
                                }}
                              >
                                🏛️ {community.networkChapterCount} UK Chapters
                              </span>
                            )}

                            {community.upcomingEvents > 0 && (
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  padding: '3px 9px',
                                  borderRadius: '99px',
                                  background: isLight
                                    ? 'rgba(180, 83, 9, 0.11)'
                                    : 'rgba(245, 158, 11, 0.16)',
                                  color: isLight ? '#B45309' : '#FBBF24',
                                  border: isLight
                                    ? '1px solid rgba(180, 83, 9, 0.28)'
                                    : '1px solid rgba(251, 191, 36, 0.28)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  lineHeight: 1.2,
                                }}
                              >
                                <Calendar size={11} /> {community.upcomingEvents} upcoming
                              </span>
                            )}
                          </div>

                          {/* Card Footer */}
                          <div
                            style={{
                              marginTop: 'auto',
                              paddingTop: '12px',
                              borderTop: '1px solid var(--hairline-border)',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '10px',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '3px',
                                minWidth: 0,
                              }}
                            >
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  fontSize: '0.78rem',
                                  color: 'var(--ink-secondary)',
                                  fontWeight: 600,
                                }}
                              >
                                <Users size={13} color="var(--brand-accent)" />
                                {community.memberCount} member
                                {community.memberCount === 1 ? '' : 's'}
                              </span>
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  fontSize: '0.75rem',
                                  color: 'var(--ink-muted)',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                <MapPin
                                  size={12}
                                  color="var(--ink-muted)"
                                  style={{ flexShrink: 0 }}
                                />
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {getCommunityLocation(community)}
                                </span>
                              </span>
                            </div>

                            <button
                              className="interactive-press"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!isMember) handleJoin(community.id, community.name);
                              }}
                              disabled={isMember}
                              style={{
                                padding: '7px 16px',
                                borderRadius: '999px',
                                fontSize: '0.8rem',
                                fontWeight: 700,
                                cursor: isMember ? 'default' : 'pointer',
                                flexShrink: 0,
                                background: isMember
                                  ? 'var(--surface-elevated)'
                                  : 'var(--brand-accent)',
                                color: isMember ? 'var(--ink-secondary)' : '#FFFFFF',
                                border: isMember
                                  ? '1px solid var(--hairline-border-strong)'
                                  : '1px solid transparent',
                              }}
                            >
                              {isMember ? 'Joined' : 'Join'}
                            </button>
                          </div>
                        </div>
                      </article>
                    </React.Fragment>
                  );
                })}

                {filteredCommunities.length === 0 && (activePill !== 'Saved' || savedEventsList.length === 0) && (
                  <div
                    style={{
                      gridColumn: '1 / -1',
                      padding: '24px 0',
                      maxWidth: '520px',
                      margin: '0 auto',
                      width: '100%',
                    }}
                  >
                    <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                      {activePill === 'Saved' ? (
                        <>
                          <Heart
                            size={36}
                            color="var(--ink-muted)"
                            style={{ marginBottom: '10px' }}
                          />
                          <h3
                            style={{
                              fontFamily: 'var(--font-heading)',
                              color: 'var(--ink-primary)',
                              margin: '0 0 6px',
                              fontSize: '1.2rem',
                            }}
                          >
                            No saved communities or events yet
                          </h3>
                          <p
                            style={{
                              margin: 0,
                              fontSize: '0.86rem',
                              color: 'var(--ink-secondary)',
                            }}
                          >
                            Tap the heart icon on any community or event to shortlist it here.
                          </p>
                        </>
                      ) : (
                        <>
                          <Search
                            size={32}
                            color="var(--ink-muted)"
                            style={{ marginBottom: '10px' }}
                          />
                          <h3
                            style={{
                              fontFamily: 'var(--font-heading)',
                              color: 'var(--ink-primary)',
                              margin: '0 0 6px',
                              fontSize: '1.2rem',
                            }}
                          >
                            {isAreaScoped
                              ? `No groups within ${areaFilter.radiusMiles === 'all' ? areaFilter.region : `${areaFilter.radiusMiles} miles of ${areaFilter.label}`} yet`
                              : 'No groups found'}
                          </h3>
                          <p
                            style={{
                              margin: '0 0 14px',
                              fontSize: '0.86rem',
                              color: 'var(--ink-secondary)',
                              maxWidth: '440px',
                              marginLeft: 'auto',
                              marginRight: 'auto',
                              lineHeight: 1.5,
                            }}
                          >
                            {isAreaScoped
                              ? 'Expand your radius to explore nearby UK regions, or launch the first group in your town for free.'
                              : 'No communities currently match your filters.'}
                          </p>
                          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                            {areaFilter?.lat != null && areaFilter?.radiusMiles !== 'all' && Number(areaFilter.radiusMiles) < 50 && (
                              <button
                                onClick={() => setAreaFilter({ radiusMiles: 50, isUserSet: true })}
                                className="interactive-press"
                                style={{
                                  padding: '8px 15px',
                                  borderRadius: '999px',
                                  background: 'var(--surface-elevated)',
                                  border: '1px solid var(--hairline-border-strong)',
                                  color: 'var(--ink-primary)',
                                  fontSize: '0.82rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                Expand to 50 miles
                              </button>
                            )}
                            {isAreaScoped && (
                              <button
                                onClick={clearAreaFilter}
                                className="interactive-press"
                                style={{
                                  padding: '8px 15px',
                                  borderRadius: '999px',
                                  background: 'var(--surface-elevated)',
                                  border: '1px solid var(--hairline-border-strong)',
                                  color: 'var(--ink-primary)',
                                  fontSize: '0.82rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                Browse All UK
                              </button>
                            )}
                            {(viewScope !== 'All' || activePill !== 'All' || selectedTown !== 'All' || searchQuery) && (
                              <button
                                onClick={() => {
                                  setViewScope('All');
                                  setActivePill('All');
                                  setSelectedTown('All');
                                  setSearchQuery('');
                                }}
                                className="interactive-press"
                                style={{
                                  padding: '8px 15px',
                                  borderRadius: '999px',
                                  background: 'var(--surface-card)',
                                  border: '1px solid var(--hairline-border-strong)',
                                  color: 'var(--ink-primary)',
                                  fontSize: '0.82rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                Reset filters
                              </button>
                            )}
                            <button
                              onClick={() => navigate.push('/create-community')}
                              className="btn btn-primary interactive-press"
                              style={{
                                padding: '8px 16px',
                                borderRadius: '999px',
                                color: '#FFFFFF',
                                fontSize: '0.82rem',
                                fontWeight: 700,
                              }}
                            >
                              Start a Community Here →
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                    {viewScope !== 'Saved' && (
                      <TownAlertCard
                        town={
                          searchQuery ||
                          (areaFilter?.label && areaFilter.label !== 'All UK' && areaFilter.label !== 'Near You'
                            ? areaFilter.label
                            : selectedTown !== 'All'
                              ? selectedTown
                              : 'your area')
                        }
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Showstopper Gauge Interest / Minimum-to-Run Local Ideas */}
              {viewScope !== 'Saved' && (
                <GaugeInterestSection selectedTown={selectedTown} />
              )}

              {/* Calm Editorial Create Community CTA */}
              <div
                onClick={() => navigate.push('/create-community')}
                className="interactive-press"
                style={{
                  marginTop: '12px',
                  padding: '24px 20px',
                  border: '1px solid var(--hairline-border-strong)',
                  background: 'var(--surface-card)',
                  borderRadius: '18px',
                  textAlign: 'center',
                  cursor: 'pointer',
                }}
              >
                <div
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '1.15rem',
                    color: 'var(--ink-primary)',
                    fontWeight: 700,
                    marginBottom: '6px',
                  }}
                >
                  Ready to launch your own community?
                </div>
                <div
                  style={{
                    fontSize: '0.86rem',
                    color: 'var(--ink-secondary)',
                    maxWidth: '400px',
                    margin: '0 auto 16px',
                    lineHeight: 1.5,
                  }}
                >
                  Start your own club, walking group, or local network — or share an idea above to see who’s keen first. Free forever for community leaders.
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate.push('/create-community');
                  }}
                  className="btn btn-primary interactive-press"
                  style={{
                    padding: '10px 22px',
                    borderRadius: '10px',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    color: '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Plus size={16} /> Start a Community
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
