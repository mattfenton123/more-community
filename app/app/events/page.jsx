"use client";
import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarBlank as CalIcon,
  Microphone as Mic,
  Lightbulb,
  MapPin,
  MagnifyingGlass as Search,
  X,
  Check,
  Users,
  Sparkle as Sparkles,
  CaretRight as ChevronRight,
  Archive,
  Funnel as Filter,
  ArrowCounterClockwise as RotateCcw,
  Clock,
  Stack as Layers,
  Copy,
  ArrowSquareOut as ExternalLink,
  List,
  MapTrifold as MapIcon,
  Repeat,
  Trash as Trash2,
  Heart,
} from '@phosphor-icons/react';
import dynamic from 'next/dynamic';
import { useAppContext } from '../../src/context/AppContext';
import { SkeletonList, SkeletonEvent } from '../../src/components/SkeletonCard';
import { useToast } from '../../src/components/Toast';
import DigitalTicket from '../../src/components/DigitalTicket';
import AppHeader from '../../src/components/AppHeader';
import AreaFilterBar from '../../src/components/AreaFilterBar';
import TownAlertCard from '../../src/components/TownAlertCard';
import SwipeDiscovery from '../../src/components/SwipeDiscovery';
import VoiceMicButton from '../../src/components/VoiceMicButton';
import ConfirmDialog, { useConfirmDialog } from '../../src/components/ui/ConfirmDialog';
import {
  isEventUpcoming,
  isEventPast,
  isEventToday,
  parseEventDateTime,
  getUserCalendarFeedUrls,
} from '../../src/lib/calendar';
import {
  cleanLocationName,
  getCommunityLocation,
  getCommunitySearchText,
  getLocationSearchRank,
  resolveEntityCoords,
  haversineMiles,
  formatDistanceMiles,
  getUkRegionForEntity,
} from '../../src/lib/location';
import { getEventPath } from '../../src/lib/eventLinks';
import { isCommunityPubliclyListed, isCommunityEventsPubliclyListed } from '../../src/lib/communityVisibility';
import { scoreEventSearch } from '../../src/lib/smartSearch';
import {
  isEventEligibleForUser,
  getSoftAudienceBoost,
  getDismissedFeaturedIds,
  saveDismissedFeaturedId,
} from '../../src/lib/audienceFilter';
import { getMetInPersonMap, getFamiliarFacesGoing } from '../../src/lib/inPersonGraph';
import { ACTIVITY_CATEGORIES, matchesActivityCategory } from '../../src/lib/categories';
import { collapseRecurringEvents, groupNetworkEventsForNationalView } from '../../src/lib/eventSeries';

const MapView = dynamic(() => import('../../src/components/MapView'), { ssr: false });

function stripEmojiAndNormalize(str) {
  return String(str || '')
    .replace(/\uFE0F/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function formatCalendarLeaf(dateStr, timeStr) {
  const dt = parseEventDateTime(dateStr, timeStr);
  if (dt && !isNaN(dt.getTime())) {
    return {
      month: dt.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase(),
      day: String(dt.getDate()),
    };
  }
  const iso = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    return {
      month: months[parseInt(iso[2], 10) - 1] || 'TBA',
      day: String(parseInt(iso[3], 10)),
    };
  }
  return { month: 'TBA', day: '•' };
}

function formatReadableDate(dateStr, timeStr) {
  const dt = parseEventDateTime(dateStr, timeStr);
  if (dt && !isNaN(dt.getTime())) {
    return dt.toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }
  return dateStr || 'Date TBC';
}

export default function EventsHub() {
  const router = useRouter();
  const {
    events,
    communities,
    user,
    users = [],
    eventRsvps,
    proposeEvent,
    deleteProposedEvent,
    isLoading,
    savedItems = [],
    saveItem,
    unsaveItem,
    getAffinityScore,
    sponsors,
    sponsorshipAssignments,
    theme,
    areaFilter,
    setAreaFilter,
    clearAreaFilter,
  } = useAppContext();
  const { toast } = useToast();

  const isLight =
    theme === 'light' ||
    (theme === 'system' &&
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-theme') === 'light');
  const isLeader = (user?.ledCommunities?.length || 0) > 0;
  const isAdmin = Boolean(user?.isAdmin);

  const [activeTab, setActiveTab] = useState('All Upcoming');
  const [showCalendarSyncModal, setShowCalendarSyncModal] = useState(false);
  const [showTicket, setShowTicket] = useState(null);
  const [showSwipe, setShowSwipe] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [dismissedFeaturedEventIds, setDismissedFeaturedEventIds] = useState(() => getDismissedFeaturedIds('event'));
  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | 'this_week' | 'this_weekend' | 'YYYY-MM-DD'
  const [priceFilter, setPriceFilter] = useState('all'); // 'all' | 'free' | 'paid'
  const [timeOfDayFilter, setTimeOfDayFilter] = useState('all'); // 'all' | 'morning' | 'afternoon' | 'evening'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [showPastEvents, setShowPastEvents] = useState(false);
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'map'
  const [collapseSeries, setCollapseSeries] = useState(true);
  const [expandedNetworkIds, setExpandedNetworkIds] = useState({});
  const [deletingProposalId, setDeletingProposalId] = useState(null);
  const { confirm, confirmDialogProps } = useConfirmDialog();
  const filtersHydratedRef = useRef(false);

  // Restore Events filters & tab from URL on mount so browser Back preserves the user's state
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      const q = params.get('q');
      const date = params.get('date');
      const price = params.get('price');
      const tod = params.get('time');
      const cat = params.get('cat');
      if (tab === 'All Upcoming' || tab === 'My Schedule' || tab === 'Recommended' || tab === 'Saved') setActiveTab(tab);
      if (q) setSearchQuery(q);
      if (date) setDateFilter(date);
      if (price === 'free' || price === 'paid') setPriceFilter(price);
      if (tod === 'morning' || tod === 'afternoon' || tod === 'evening') {
        setTimeOfDayFilter(tod);
        setShowAdvancedFilters(true);
      }
      if (cat) {
        setCategoryFilter(cat);
        setShowAdvancedFilters(true);
      }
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
      setOrDelete('tab', activeTab, 'All Upcoming');
      setOrDelete('q', searchQuery.trim(), '');
      setOrDelete('date', dateFilter, 'all');
      setOrDelete('price', priceFilter, 'all');
      setOrDelete('time', timeOfDayFilter, 'all');
      setOrDelete('cat', categoryFilter, 'all');
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      const curUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextUrl !== curUrl) {
        window.history.replaceState(window.history.state, '', nextUrl);
      }
    } catch {}
  }, [activeTab, searchQuery, dateFilter, priceFilter, timeOfDayFilter, categoryFilter]);

  // AI Matchmaker (collapsible drawer so events sit right above the fold)
  const [showAiDrawer, setShowAiDrawer] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [isSearchingAi, setIsSearchingAi] = useState(false);
  const [aiMatches, setAiMatches] = useState(null);
  const [vectorRanks, setVectorRanks] = useState({});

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
          body: JSON.stringify({ query: q, target: 'events', limit: 15 }),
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

  // Propose Event Modal
  const [showProposeModal, setShowProposeModal] = useState(false);
  const [proposeCommunityId, setProposeCommunityId] = useState('');
  const [proposeTitle, setProposeTitle] = useState('');
  const [proposeDate, setProposeDate] = useState('');
  const [proposeTime, setProposeTime] = useState('10:00');
  const [proposeLocation, setProposeLocation] = useState('');
  const [proposeNotes, setProposeNotes] = useState('');
  const [isSubmittingProposal, setIsSubmittingProposal] = useState(false);

  const dateInputRef = useRef(null);

  useEffect(() => {
    if (!user?.id && (activeTab === 'My Schedule' || activeTab === 'Recommended')) {
      setActiveTab('All Upcoming');
    }
  }, [user?.id, activeTab]);

  // Communities whose events are visible to the current viewer on /events
  const publicCommunities = useMemo(
    () =>
      (communities || []).filter((c) => {
        if (c.id === 'more-leaders-network' && !isAdmin && !isLeader) return false;
        if (isCommunityEventsPubliclyListed(c)) return true;
        // Members, leaders & admins can still see events from their own private/invite-only groups
        return Boolean(
          user?.id &&
            (isAdmin ||
              user?.joinedCommunities?.includes(c.id) ||
              user?.ledCommunities?.includes(c.id) ||
              c.leader_id === user.id)
        );
      }),
    [communities, isAdmin, isLeader, user]
  );

  const publicCommunityIds = useMemo(
    () => new Set(publicCommunities.map((c) => c.id)),
    [publicCommunities]
  );

  // Members may only propose events to communities they have joined
  const joinedPublicCommunities = useMemo(
    () => publicCommunities.filter((c) => user?.joinedCommunities?.includes(c.id)),
    [publicCommunities, user?.joinedCommunities]
  );

  const getUpcomingDayDate = (targetDay) => {
    const now = new Date();
    const current = now.getDay();
    let diff = (targetDay - current + 7) % 7;
    if (diff === 0) diff = 7;
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const quickSatDate = getUpcomingDayDate(6);
  const quickSunDate = getUpcomingDayDate(0);
  const nextSatDate = (() => {
    const d = parseEventDateTime(quickSatDate) || new Date();
    d.setDate(d.getDate() + 7);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const nextSunDate = (() => {
    const d = parseEventDateTime(quickSunDate) || new Date();
    d.setDate(d.getDate() + 7);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const hasVerifiedInPersonMeetup = useMemo(() => {
    if (!user?.id) return false;
    if (user?.isAdmin || (user?.ledCommunities?.length || 0) > 0) return true;
    return Object.values(eventRsvps || {}).some((rList) =>
      (rList || []).some(
        (r) =>
          (r.userId || r.user_id) === user.id &&
          (r.status === 'going' || r.status === 'checked_in' || r.checkedIn || r.checked_in)
      )
    );
  }, [user, eventRsvps]);

  const openProposeModal = () => {
    if (!user?.id) {
      router.push('/login?redirect=/events');
      return;
    }
    if (!hasVerifiedInPersonMeetup) {
      toast.info(
        'Verified Local Unlock 🛡️',
        'Attend your first in-person meetup to unlock proposing new events to your community calendar.'
      );
      return;
    }
    if (!proposeCommunityId || !joinedPublicCommunities.some((c) => c.id === proposeCommunityId)) {
      setProposeCommunityId(joinedPublicCommunities[0]?.id || '');
    }
    setShowProposeModal(true);
  };

  const handleProposeWalk = async (e) => {
    e?.preventDefault();
    if (!user?.id) {
      router.push('/login?redirect=/events');
      return;
    }
    if (!proposeTitle.trim() || !proposeDate) {
      toast.error('Missing Details', 'Please provide an event title and preferred date.');
      return;
    }

    const targetCommunityId = proposeCommunityId || joinedPublicCommunities[0]?.id;
    if (!targetCommunityId) {
      toast.error('Join a Community First', 'You can only propose events for communities you have joined.');
      return;
    }

    setIsSubmittingProposal(true);
    try {
      await proposeEvent(targetCommunityId, {
        title: proposeTitle.trim(),
        description: proposeNotes.trim(),
        date: proposeDate,
        time: proposeTime || '10:00',
        location: proposeLocation.trim() || 'Local Area',
      });
      toast.success(
        'Proposal Sent to Leader!',
        'Your community leader has been notified and can approve or edit it before publishing.'
      );
      setShowProposeModal(false);
      setProposeTitle('');
      setProposeNotes('');
      setProposeLocation('');
    } catch (err) {
      console.error(err);
      toast.error('Could not submit', err?.message || 'Please try again later.');
    } finally {
      setIsSubmittingProposal(false);
    }
  };

  // Base set of real, non-cancelled, non-proposed events from publicly listed communities
  const validPublicEvents = useMemo(() => {
    return (events || []).filter((e) => {
      if (e.status === 'cancelled' || e.status === 'proposed') return false;
      if (e.communityId && !publicCommunityIds.has(e.communityId)) return false;
      return true;
    });
  }, [events, publicCommunityIds]);

  // AI Event Matchmaker
  const handleAiSearch = async (overridePrompt) => {
    const queryToUse = (typeof overridePrompt === 'string' ? overridePrompt : aiPrompt).trim();
    if (!queryToUse) return;

    setIsSearchingAi(true);
    try {
      const commMap = new Map((communities || []).map((c) => [c.id, c]));
      const upcoming = validPublicEvents.filter((e) => isEventUpcoming(e)).map((e) => {
        const comm = commMap.get(e.communityId);
        return {
          ...e,
          communityName: e.communityName || comm?.name || '',
          category: comm?.category || '',
        };
      });
      const res = await fetch('/api/ai/generate-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'match-events',
          prompt: queryToUse,
          events: upcoming,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data?.recommendations)) {
        setAiMatches(data);
        setShowAiDrawer(true);
        if (data.recommendations.length > 0) {
          toast.success(
            'Event Matches Ready!',
            `Found ${data.recommendations.length} event${data.recommendations.length === 1 ? '' : 's'} tailored to your search.`
          );
        } else {
          toast.info('No Exact Matches Yet', data.summary || 'Try broadening your search or browse upcoming events below.');
        }
      } else {
        toast.info('No Matches Found', data?.reason || 'Try searching with different terms.');
      }
    } catch (err) {
      console.error('AI match error:', err);
      toast.error('Search Failed', 'Could not run AI event finder.');
    } finally {
      setIsSearchingAi(false);
    }
  };

  // Multi-attribute filters (including true 20-mile UK Haversine radius & UK region filtering)
  const applyAllFilters = (list, { respectArea = true } = {}) => {
    let result = list;

    // 1. Area / 20-mile radius or UK Region filter
    const hasCoordRadius =
      respectArea &&
      areaFilter?.lat != null &&
      areaFilter?.lng != null &&
      areaFilter?.radiusMiles !== 'all';
    const hasRegionFilter = respectArea && !hasCoordRadius && Boolean(areaFilter?.region);

    if (hasCoordRadius) {
      const maxMiles = Number(areaFilter.radiusMiles) || 20;
      const withDist = [];
      for (const e of result) {
        const comm = (communities || []).find((c) => c.id === e.communityId);
        const coords = resolveEntityCoords(e, comm);
        if (!coords) continue;
        const miles = haversineMiles(areaFilter.lat, areaFilter.lng, coords.lat, coords.lng);
        if (miles != null && miles <= maxMiles) {
          withDist.push({ ...e, _distanceMiles: miles });
        }
      }
      result = withDist;
    } else if (hasRegionFilter) {
      result = result.filter((e) => {
        const comm = (communities || []).find((c) => c.id === e.communityId);
        return getUkRegionForEntity(e, comm) === areaFilter.region;
      });
    } else if (areaFilter?.lat != null && areaFilter?.lng != null) {
      result = result.map((e) => {
        const comm = (communities || []).find((c) => c.id === e.communityId);
        const coords = resolveEntityCoords(e, comm);
        const miles = coords ? haversineMiles(areaFilter.lat, areaFilter.lng, coords.lat, coords.lng) : null;
        return miles != null ? { ...e, _distanceMiles: miles } : e;
      });
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim();
      const ranked = [];
      for (const e of result) {
        const community = (communities || []).find((c) => c.id === e.communityId);
        const locationText = [
          cleanLocationName(e.location),
          e.location,
          community ? getCommunityLocation(community) : '',
          community ? getCommunitySearchText(community) : '',
        ]
          .filter(Boolean)
          .join(' ');
        const rank = scoreEventSearch(e, community, q, { locationText });
        const vecBoost = vectorRanks[e.id] || 0;
        const combinedRank = rank + vecBoost;
        if (combinedRank > 0) {
          ranked.push({ item: e, rank: combinedRank });
        }
      }
      ranked.sort((a, b) => b.rank - a.rank);
      result = ranked.map((r) => r.item);
    }

    if (dateFilter !== 'all') {
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
        result = result.filter((e) => {
          if (e.date === dateFilter) return true;
          const dt = parseEventDateTime(e.date);
          if (!dt) return false;
          const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
          return iso === dateFilter;
        });
      } else {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        result = result.filter((e) => {
          if (dateFilter === 'today') return isEventToday(e);
          const dt = parseEventDateTime(e.date);
          if (!dt) return false;
          const eventDay = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());

          if (dateFilter === 'this_week') {
            const endOfWeek = new Date(startOfToday);
            endOfWeek.setDate(startOfToday.getDate() + 7);
            return eventDay >= startOfToday && eventDay <= endOfWeek;
          }

          if (dateFilter === 'this_weekend') {
            const todayDow = startOfToday.getDay();
            const daysUntilSat = todayDow === 6 ? 0 : todayDow === 0 ? -1 : 6 - todayDow;
            const satStart = new Date(startOfToday);
            satStart.setDate(startOfToday.getDate() + daysUntilSat);
            const sunEnd = new Date(satStart);
            sunEnd.setDate(satStart.getDate() + 1);
            return eventDay >= startOfToday && eventDay >= satStart && eventDay <= sunEnd;
          }

          return true;
        });
      }
    }

    if (priceFilter === 'free') {
      result = result.filter((e) => !e.ticketPrice || Number(e.ticketPrice) === 0);
    } else if (priceFilter === 'paid') {
      result = result.filter((e) => Number(e.ticketPrice) > 0);
    }

    if (timeOfDayFilter !== 'all') {
      result = result.filter((e) => {
        const dt = parseEventDateTime(e.date, e.time);
        if (!dt) return true;
        const hours = dt.getHours();
        if (timeOfDayFilter === 'morning') return hours < 12;
        if (timeOfDayFilter === 'afternoon') return hours >= 12 && hours < 17;
        if (timeOfDayFilter === 'evening') return hours >= 17;
        return true;
      });
    }

    if (categoryFilter !== 'all') {
      result = result.filter((e) => {
        const comm = (communities || []).find((c) => c.id === e.communityId);
        return matchesActivityCategory(categoryFilter, {
          tags: comm?.tags || [],
          category: comm?.category || '',
          title: e.title,
          name: comm?.name || '',
          description: `${e.description || ''} ${comm?.description || ''}`,
        });
      });
    }

    return result;
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    dateFilter !== 'all' ||
    priceFilter !== 'all' ||
    timeOfDayFilter !== 'all' ||
    categoryFilter !== 'all';

  const resetAllFilters = () => {
    setSearchQuery('');
    setDateFilter('all');
    setPriceFilter('all');
    setTimeOfDayFilter('all');
    setCategoryFilter('all');
  };

  const myRsvpEventIds = useMemo(
    () =>
      Object.keys(eventRsvps || {}).filter((eventId) =>
        eventRsvps[eventId]?.some((r) => r.userId === user?.id)
      ),
    [eventRsvps, user?.id]
  );

  // Pending event proposals submitted by the signed-in user (so proposers can view & withdraw/delete them!)
  const myPendingProposals = useMemo(() => {
    if (!user?.id) return [];
    const marker = `[ProposedByUid:${user.id}]`;
    return (events || [])
      .filter((e) => e.status === 'proposed' && String(e.description || '').includes(marker))
      .sort(
        (a, b) =>
          (parseEventDateTime(a.date, a.time)?.getTime() || 0) -
          (parseEventDateTime(b.date, b.time)?.getTime() || 0)
      );
  }, [events, user?.id]);

  const handleDeleteOwnProposal = async (proposal) => {
    if (!proposal?.id || typeof deleteProposedEvent !== 'function') return;
    const confirmed = await confirm({
      title: `Delete "${proposal.title}"?`,
      description: "This withdraws your proposed event and removes it from the leader's pending review list.",
      confirmLabel: 'Delete Proposal',
      tone: 'danger',
    });
    if (!confirmed) return;
    setDeletingProposalId(proposal.id);
    try {
      await deleteProposedEvent(proposal.id);
      toast.success('Proposal Deleted', `"${proposal.title}" has been withdrawn and removed.`);
    } catch (err) {
      toast.error('Could not delete proposal', err?.message || 'Please try again.');
    } finally {
      setDeletingProposalId(null);
    }
  };

  // My Schedule: events the user RSVPed to OR hosted by communities they joined (always shown regardless of radius)
  const myScheduleEvents = useMemo(() => {
    const raw = (events || []).filter((e) => {
      if (e.status === 'cancelled' || e.status === 'proposed') return false;
      const inRsvp = myRsvpEventIds.includes(e.id);
      const inJoined = user?.joinedCommunities?.includes(e.communityId);
      const inCollab = e.collabCommunityIds?.some((id) => user?.joinedCommunities?.includes(id));
      return inRsvp || inJoined || inCollab;
    });
    return applyAllFilters(raw, { respectArea: false });
  }, [events, myRsvpEventIds, user?.joinedCommunities, searchQuery, dateFilter, priceFilter, timeOfDayFilter, categoryFilter, communities, areaFilter]);

  const upcomingUserEvents = useMemo(() => {
    const sorted = myScheduleEvents
      .filter((e) => isEventUpcoming(e))
      .sort(
        (a, b) =>
          (parseEventDateTime(a.date, a.time)?.getTime() || 0) -
          (parseEventDateTime(b.date, b.time)?.getTime() || 0)
      );
    return collapseSeries ? collapseRecurringEvents(sorted) : sorted;
  }, [myScheduleEvents, collapseSeries]);

  const pastUserEvents = useMemo(
    () =>
      myScheduleEvents
        .filter((e) => isEventPast(e))
        .sort(
          (a, b) =>
            (parseEventDateTime(b.date, b.time)?.getTime() || 0) -
            (parseEventDateTime(a.date, a.time)?.getTime() || 0)
        ),
    [myScheduleEvents]
  );

  // All Upcoming: public events scoped by user's Area / 20-mile filter (or All UK)
  const filteredPublicEvents = useMemo(
    () => applyAllFilters(validPublicEvents, { respectArea: true }),
    [validPublicEvents, searchQuery, dateFilter, priceFilter, timeOfDayFilter, categoryFilter, communities, areaFilter]
  );

  const isAreaScoped = Boolean(
    (areaFilter?.lat != null && areaFilter?.lng != null && areaFilter?.radiusMiles !== 'all') ||
      areaFilter?.region
  );

  const upcomingAllEvents = useMemo(() => {
    const sorted = filteredPublicEvents
      .filter((e) => isEventUpcoming(e))
      .sort(
        (a, b) =>
          (parseEventDateTime(a.date, a.time)?.getTime() || 0) -
          (parseEventDateTime(b.date, b.time)?.getTime() || 0)
      );
    if (!collapseSeries) return sorted;
    const collapsed = collapseRecurringEvents(sorted);
    // In broad "All UK" browsing (no area radius & no search), collapse multi-chapter sister networks
    // (e.g. 8 Ice Breakers UK chapters) into one expandable network card so one brand never saturates the list.
    if (!isAreaScoped && !searchQuery.trim()) {
      return groupNetworkEventsForNationalView(collapsed, communities);
    }
    return collapsed;
  }, [filteredPublicEvents, collapseSeries, isAreaScoped, searchQuery, communities]);

  const pastAllEvents = useMemo(
    () =>
      filteredPublicEvents
        .filter((e) => isEventPast(e))
        .sort(
          (a, b) =>
            (parseEventDateTime(b.date, b.time)?.getTime() || 0) -
            (parseEventDateTime(a.date, a.time)?.getTime() || 0)
        ),
    [filteredPublicEvents]
  );

  // Recommended: score ALL public upcoming events (emoji-normalized interest match + location + affinity + un-RSVPed bonus)
  // Always falls back cleanly to soonest upcoming public events so Recommended is never blank!
  const recommendedEvents = useMemo(() => {
    if (upcomingAllEvents.length === 0) return [];
    const userInterests = (user?.interests || []).map(stripEmojiAndNormalize).filter(Boolean);
    const userTown = (user?.location || '').toLowerCase().split(',')[0]?.trim() || '';

    const scored = upcomingAllEvents.map((e) => {
      const comm = (communities || []).find((c) => c.id === e.communityId);
      let score = 0;

      // Prefer events the user hasn't already RSVPed to
      const alreadyGoing = myRsvpEventIds.includes(e.id);
      if (!alreadyGoing) score += 2;

      // Interest match (emoji-stripped, substring-tolerant)
      const searchable = [
        ...(comm?.tags || []).map(stripEmojiAndNormalize),
        (e.title || '').toLowerCase(),
        (e.description || '').toLowerCase(),
      ].join(' ');
      userInterests.forEach((interest) => {
        if (searchable.includes(interest)) score += 3;
      });

      // Affinity score from AppContext
      if (comm && typeof getAffinityScore === 'function') {
        score += getAffinityScore(comm) || 0;
      }

      // Location proximity match
      if (userTown) {
        const loc = `${cleanLocationName(e.location)} ${getCommunityLocation(comm || {})}`.toLowerCase();
        if (loc.includes(userTown)) score += 3;
      }

      // Bonus for groups the user hasn't joined yet (discovery)
      if (comm && !user?.joinedCommunities?.includes(comm.id)) {
        score += 1;
      }

      return { event: e, score };
    });

    return scored
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return (
          (parseEventDateTime(a.event.date, a.event.time)?.getTime() || 0) -
          (parseEventDateTime(b.event.date, b.event.time)?.getTime() || 0)
        );
      })
      .map((item) => item.event);
  }, [upcomingAllEvents, user, communities, myRsvpEventIds, getAffinityScore]);

  const savedUpcomingEvents = useMemo(() => {
    const savedSet = new Set(savedItems || []);
    if (savedSet.size === 0) return [];
    return validPublicEvents
      .filter((e) => isEventUpcoming(e) && (savedSet.has(e.id) || savedSet.has(e.communityId)))
      .sort((a, b) => (parseEventDateTime(a.date, a.time) || 0) - (parseEventDateTime(b.date, b.time) || 0));
  }, [validPublicEvents, savedItems]);

  const isCustomDateActive = !['all', 'today', 'this_week', 'this_weekend'].includes(dateFilter);

  const metInPersonMap = useMemo(
    () => getMetInPersonMap(user?.id, events, eventRsvps),
    [user?.id, events, eventRsvps]
  );

  const renderEventCard = (event, isPast = false) => {
    const community = (communities || []).find((c) => c.id === event.communityId);
    const eventImage = event.image || community?.cover_image || community?.image;
    const price = event.ticketPrice && Number(event.ticketPrice) > 0 ? Number(event.ticketPrice) : 0;
    const rsvpList = eventRsvps?.[event.id] || [];
    const hasRsvp = Boolean(user && rsvpList.some((r) => r.userId === user.id));
    const isArchived = isPast || isEventPast(event);
    const leaf = formatCalendarLeaf(event.date, event.time);
    const displayDate = formatReadableDate(event.date, event.time);
    const displayLoc = cleanLocationName(event.location) || getCommunityLocation(community || {}) || 'Local Venue';
    const familiarFaces = !isArchived
      ? getFamiliarFacesGoing(user?.id, event.id, events, eventRsvps, users, metInPersonMap)
      : [];

    const partnerCommunities = (event.collabCommunityIds || [])
      .map((cid) => (communities || []).find((c) => c.id === cid))
      .filter(Boolean);
    const userCommunityIds = new Set([
      ...(user?.joinedCommunities || []),
      ...(user?.ledCommunities || []),
    ]);
    const myPartnerCommunity = partnerCommunities.find((c) => userCommunityIds.has(c.id));

    const sponsorAssignment = (sponsorshipAssignments || []).find(
      (a) => a.target_id === event.communityId && a.target_type === 'community'
    );
    const sponsor = sponsorAssignment
      ? (sponsors || []).find((s) => s.id === sponsorAssignment.sponsor_id)
      : null;

    return (
      <article
        key={event.id}
        onClick={() => router.push(getEventPath(event, events))}
        className="interactive-press stagger-item"
        style={{
          cursor: 'pointer',
          borderRadius: '16px',
          overflow: 'hidden',
          background: 'var(--surface-card)',
          border: '1px solid var(--hairline-border)',
          opacity: isArchived ? 0.84 : 1,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {eventImage && (
          <div
            style={{
              width: '100%',
              aspectRatio: '16 / 9',
              background: `var(--surface-elevated) url("${eventImage}") center center/cover no-repeat`,
              position: 'relative',
              filter: isArchived ? 'saturate(0.75)' : 'none',
            }}
          >
            {/* Calendar Leaf */}
            <div
              style={{
                position: 'absolute',
                top: '12px',
                left: '12px',
                background: 'rgba(20, 18, 15, 0.88)',
                backdropFilter: 'blur(8px)',
                borderRadius: '10px',
                overflow: 'hidden',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                minWidth: '44px',
              }}
            >
              <div
                style={{
                  background: isArchived ? '#52525B' : 'var(--brand-accent)',
                  color: '#FFFFFF',
                  width: '100%',
                  textAlign: 'center',
                  fontSize: '0.6rem',
                  fontWeight: 800,
                  padding: '2px 4px',
                  letterSpacing: '0.05em',
                }}
              >
                {leaf.month}
              </div>
              <div
                style={{
                  padding: '3px 8px 4px',
                  color: '#FFFFFF',
                  fontSize: '1.02rem',
                  fontWeight: 800,
                  lineHeight: 1.1,
                }}
              >
                {leaf.day}
              </div>
            </div>

            {/* Top-right Price / Archived Pills */}
            <div
              style={{
                position: 'absolute',
                top: '12px',
                right: '12px',
                display: 'flex',
                gap: '6px',
                alignItems: 'center',
              }}
            >
              {isArchived && (
                <span
                  style={{
                    fontSize: '0.65rem',
                    fontWeight: 700,
                    color: '#FFFFFF',
                    background: 'rgba(28, 25, 21, 0.86)',
                    backdropFilter: 'blur(6px)',
                    padding: '4px 9px',
                    borderRadius: '99px',
                    border: '1px solid rgba(255, 255, 255, 0.18)',
                    letterSpacing: '0.03em',
                  }}
                >
                  ARCHIVED
                </span>
              )}
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: '#FFFFFF',
                  background: price > 0 ? '#B45309' : 'rgba(20, 18, 15, 0.82)',
                  backdropFilter: 'blur(6px)',
                  padding: '4px 10px',
                  borderRadius: '99px',
                  border: '1px solid rgba(255, 255, 255, 0.18)',
                }}
              >
                {price > 0 ? `£${price}` : 'FREE'}
              </span>
              {!isArchived && (() => {
                const isEvSaved = (savedItems || []).includes(event.id);
                return (
                  <button
                    type="button"
                    aria-label={isEvSaved ? 'Remove from saved' : 'Save event'}
                    title={isEvSaved ? 'Saved — tap to remove' : 'Save for later'}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isEvSaved) {
                        unsaveItem?.(event.id);
                        toast.info('Removed from Saved', `"${event.title}" removed from your shortlist.`);
                      } else {
                        saveItem?.(event.id);
                        toast.success('Saved to Shortlist ♥', `We'll surface "${event.title}" on your Home tab when it's coming up.`);
                      }
                    }}
                    className="interactive-press"
                    style={{
                      width: '30px',
                      height: '30px',
                      borderRadius: '50%',
                      background: isEvSaved ? 'rgba(220, 38, 38, 0.92)' : 'rgba(20, 18, 15, 0.78)',
                      backdropFilter: 'blur(6px)',
                      border: '1px solid rgba(255, 255, 255, 0.24)',
                      color: '#FFFFFF',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <Heart size={14} weight={isEvSaved ? 'fill' : 'regular'} />
                  </button>
                );
              })()}
            </div>

            {hasRsvp && (
              <div
                style={{
                  position: 'absolute',
                  bottom: '10px',
                  right: '12px',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  color: '#FFFFFF',
                  background: isArchived ? 'rgba(28, 25, 21, 0.86)' : 'var(--brand-accent)',
                  padding: '4px 10px',
                  borderRadius: '99px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
                }}
              >
                <Check size={12} strokeWidth={2.75} /> {isArchived ? 'Attended' : 'Going'}
              </div>
            )}
          </div>
        )}

        <div style={{ padding: '16px', flex: 1, display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '6px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', minWidth: 0 }}>
              <span
                style={{
                  fontSize: '0.72rem',
                  color: isArchived ? 'var(--ink-muted)' : 'var(--teal-300)',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                {community?.name || 'Community Event'}
              </span>
              {partnerCommunities.length > 0 && (
                <span
                  style={{
                    fontSize: '0.66rem',
                    background: myPartnerCommunity
                      ? 'var(--brand-accent-soft)'
                      : isLight
                        ? 'rgba(29, 78, 216, 0.10)'
                        : 'rgba(96, 165, 250, 0.16)',
                    color: myPartnerCommunity
                      ? 'var(--brand-accent)'
                      : isLight
                        ? '#1D4ED8'
                        : '#93C5FD',
                    border: myPartnerCommunity
                      ? '1px solid rgba(235, 87, 56, 0.34)'
                      : isLight
                        ? '1px solid rgba(29, 78, 216, 0.24)'
                        : '1px solid rgba(147, 197, 253, 0.28)',
                    padding: '2px 8px',
                    borderRadius: '99px',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Users size={12} /> {myPartnerCommunity
                    ? `Co-hosting with ${myPartnerCommunity.name}`
                    : `Co-hosted with ${partnerCommunities.map((p) => p.name).join(' & ')}`}
                </span>
              )}
            </div>

            {sponsor && (
              <span
                style={{
                  fontSize: '0.66rem',
                  color: 'var(--ink-muted)',
                  background: 'var(--surface-elevated)',
                  padding: '2px 7px',
                  borderRadius: '6px',
                  border: '1px solid var(--hairline-border)',
                  fontWeight: 600,
                }}
              >
                Supported by {sponsor.name}
              </span>
            )}
          </div>

          <h3
            style={{
              margin: '0 0 10px 0',
              fontFamily: 'var(--font-heading)',
              fontSize: '1.08rem',
              fontWeight: 700,
              color: 'var(--ink-primary)',
              lineHeight: 1.25,
            }}
          >
            {event.title}
          </h3>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '5px',
              fontSize: '0.82rem',
              color: 'var(--ink-secondary)',
              marginTop: 'auto',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, flexWrap: 'wrap' }}>
              <CalIcon size={13} color="var(--brand-accent)" style={{ flexShrink: 0 }} />
              <span>{displayDate}</span>
              {event.time && (
                <>
                  <span style={{ color: 'var(--ink-muted)' }}>•</span>
                  <Clock size={13} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                  <span>{event.time}</span>
                </>
              )}
              {event._moreDatesCount > 0 && (
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: '999px',
                    background: 'var(--brand-accent-soft)',
                    border: '1px solid rgba(235, 87, 56, 0.35)',
                    color: 'var(--teal-300)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                  }}
                >
                  <Repeat size={11} /> {event._cadenceLabel || 'Recurring'} · +{event._moreDatesCount} dates
                </span>
              )}
              {event._distanceMiles != null && (
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: '999px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  {formatDistanceMiles(event._distanceMiles)} away
                </span>
              )}
            </div>

            {Array.isArray(event._networkChapters) && event._networkChapters.length > 1 && (
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  marginTop: '6px',
                  padding: '8px 10px',
                  borderRadius: '10px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedNetworkIds((prev) => ({
                      ...prev,
                      [event._networkRootId]: !prev[event._networkRootId],
                    }))
                  }
                  style={{
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    color: 'var(--ink-primary)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                  }}
                >
                  <span>🏛️ Running across {event._networkChapters.length} UK chapters</span>
                  <span style={{ color: 'var(--brand-accent)', fontSize: '0.72rem' }}>
                    {expandedNetworkIds[event._networkRootId] ? 'Hide' : 'Pick town ▾'}
                  </span>
                </button>
                {expandedNetworkIds[event._networkRootId] && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '8px' }}>
                    {event._networkChapters.map((ch) => (
                      <button
                        key={ch.eventId}
                        type="button"
                        onClick={() => {
                          const targetEv = (events || []).find((x) => x.id === ch.eventId);
                          router.push(targetEv ? getEventPath(targetEv, events) : `/events/${ch.eventId}`);
                        }}
                        style={{
                          padding: '4px 9px',
                          borderRadius: '999px',
                          background: 'var(--surface-card)',
                          border: '1px solid var(--hairline-border-strong)',
                          color: 'var(--ink-primary)',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {ch.communityName.replace(/^Ice Breakers\s*-\s*/i, '').replace(/\s*Chapter$/i, '')}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {familiarFaces.length > 0 && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  marginTop: '4px',
                  padding: '4px 9px 4px 5px',
                  borderRadius: '999px',
                  background: 'rgba(16, 185, 129, 0.11)',
                  border: '1px solid rgba(16, 185, 129, 0.28)',
                  width: 'fit-content',
                  maxWidth: '100%',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  {familiarFaces.slice(0, 3).map((f, idx) => (
                    <img
                      key={f.id}
                      src={f.avatar}
                      alt={f.name}
                      style={{
                        width: '18px',
                        height: '18px',
                        borderRadius: '50%',
                        objectFit: 'cover',
                        border: '1.5px solid var(--surface-card)',
                        marginLeft: idx === 0 ? 0 : '-6px',
                      }}
                    />
                  ))}
                </div>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    color: '#15803D',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {familiarFaces.length === 1
                    ? `${familiarFaces[0].name.split(' ')[0]} (met in person) is going`
                    : `${familiarFaces[0].name.split(' ')[0]} & ${familiarFaces.length - 1} other${familiarFaces.length - 1 === 1 ? '' : 's'} you've met are going`}
                </span>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                color: 'var(--ink-muted)',
                fontSize: '0.78rem',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  minWidth: 0,
                }}
              >
                <MapPin size={13} style={{ flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{displayLoc}</span>
              </span>

              {rsvpList.length > 0 && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    flexShrink: 0,
                    fontWeight: 600,
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <Users size={12} color="var(--brand-accent)" /> {rsvpList.length} going
                </span>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div
      className="view-events"
      style={{
        paddingBottom: '96px',
        background: 'var(--surface-canvas)',
        minHeight: '100dvh',
      }}
    >
      <AppHeader title="Events" />

      <div
        style={{
          width: '100%',
          maxWidth: '1180px',
          margin: '0 auto',
          padding: '18px 20px 0',
          boxSizing: 'border-box',
        }}
      >
        {/* Guest Banner */}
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
                <CalIcon size={16} color="var(--brand-accent)" /> Upcoming Events &amp; Meetups
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                Free to browse. Select any event to view meeting points, schedules, and carpool offers.
              </div>
            </div>
            <button
              onClick={() => router.push('/login?redirect=/events')}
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

        {/* Editorial Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '16px',
          }}
        >
          <div>
            <h1
              style={{
                margin: 0,
                fontFamily: 'var(--font-heading)',
                fontSize: 'clamp(1.5rem, 3.5vw, 1.95rem)',
                fontWeight: 700,
                color: 'var(--ink-primary)',
                letterSpacing: '-0.02em',
                lineHeight: 1.15,
              }}
            >
              Events &amp; Meetups
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
              Walks, workshops, and real-life gatherings happening near you.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              onClick={openProposeModal}
              className="interactive-press"
              style={{
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border-strong)',
                borderRadius: '999px',
                padding: '8px 14px',
                fontSize: '0.8rem',
                color: 'var(--ink-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
                fontWeight: 700,
              }}
            >
              <Lightbulb size={14} color="var(--brand-accent)" /> Propose an Event
            </button>

            <button
              onClick={() => setShowSwipe(true)}
              className="btn btn-primary interactive-press"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '999px',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: '#FFFFFF',
              }}
            >
              <Layers size={14} /> Swipe Events
            </button>
          </div>
        </div>

        {/* Global UK Area / 20-Mile Radius Bar + List / Map Toggle */}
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
          <AreaFilterBar communities={publicCommunities} />

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setCollapseSeries((v) => !v)}
              title="Collapse repeating weekly sessions to next upcoming date"
              className="interactive-press"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '7px 11px',
                borderRadius: '999px',
                background: collapseSeries ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
                border: collapseSeries
                  ? '1px solid var(--brand-accent)'
                  : '1px solid var(--hairline-border-strong)',
                color: collapseSeries ? 'var(--teal-300)' : 'var(--ink-secondary)',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <Repeat size={13} />
              <span>{collapseSeries ? 'Next date only' : 'All repeating dates'}</span>
            </button>

            <div
              role="group"
              aria-label="Events view mode"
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
                type="button"
                onClick={() => setViewMode('list')}
                className="interactive-press"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 11px',
                  borderRadius: '9px',
                  border: 'none',
                  background: viewMode === 'list' ? 'var(--brand-accent)' : 'transparent',
                  color: viewMode === 'list' ? '#FFFFFF' : 'var(--ink-secondary)',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <List size={14} /> List
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className="interactive-press"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 11px',
                  borderRadius: '9px',
                  border: 'none',
                  background: viewMode === 'map' ? 'var(--brand-accent)' : 'transparent',
                  color: viewMode === 'map' ? '#FFFFFF' : 'var(--ink-secondary)',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <MapIcon size={14} /> Map
              </button>
            </div>
          </div>
        </div>

        {/* Search Bar + Ask AI Toggle */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            alignItems: 'center',
            marginBottom: '12px',
          }}
        >
          <div
            style={{
              flex: '1 1 260px',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '12px',
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              color: 'var(--ink-muted)',
            }}
          >
            <Search size={17} style={{ flexShrink: 0 }} />
            <input
              type="text"
              placeholder="Search events, locations, or communities..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                color: 'var(--ink-primary)',
                fontSize: '0.9rem',
                outline: 'none',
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

          <button
            onClick={() => setShowAiDrawer((prev) => !prev)}
            className="interactive-press"
            style={{
              padding: '10px 15px',
              borderRadius: '12px',
              background: showAiDrawer || aiMatches ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
              border: showAiDrawer || aiMatches
                ? '1px solid var(--brand-accent)'
                : '1px solid var(--hairline-border-strong)',
              color: showAiDrawer || aiMatches ? 'var(--teal-300)' : 'var(--ink-primary)',
              fontSize: '0.84rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <Sparkles size={15} color="var(--brand-accent)" />
            <span>Ask AI Concierge</span>
          </button>
        </div>

        {/* Collapsible AI Concierge Matchmaker */}
        {showAiDrawer && (
          <div
            style={{
              marginBottom: '14px',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '16px',
              padding: '14px 16px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '10px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: 'var(--teal-300)',
                }}
              >
                <Sparkles size={14} color="var(--brand-accent)" />
                <span>Ask More AI: Match Your Vibe</span>
              </div>
              {aiMatches && (
                <button
                  onClick={() => {
                    setAiMatches(null);
                    setAiPrompt('');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--ink-muted)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  Clear ×
                </button>
              )}
            </div>

            <div style={{ position: 'relative', display: 'flex', gap: '8px', alignItems: 'center' }}>
              <input
                type="text"
                placeholder="e.g. 'Free creative workshop this weekend', 'Saturday coffee social'..."
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAiSearch();
                }}
                style={{
                  flex: 1,
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.86rem',
                  outline: 'none',
                  minWidth: 0,
                }}
              />
              {user?.id && (
                <VoiceMicButton
                  size="sm"
                  contextHint="Finding upcoming local community events"
                  onTranscript={(spoken) => {
                    setAiPrompt(spoken);
                    handleAiSearch(spoken);
                  }}
                />
              )}

              <button
                onClick={() => handleAiSearch()}
                disabled={isSearchingAi || !aiPrompt.trim()}
                className="btn btn-primary interactive-press"
                style={{
                  padding: '9px 16px',
                  borderRadius: '10px',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: isSearchingAi ? 'wait' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  opacity: !aiPrompt.trim() ? 0.6 : 1,
                }}
              >
                {isSearchingAi ? <Sparkles size={14} /> : 'Find'}
              </button>
            </div>

            {/* Quick Prompt Suggestions */}
            <div
              className="hide-scrollbar"
              style={{
                display: 'flex',
                gap: '6px',
                overflowX: 'auto',
                marginTop: '10px',
              }}
            >
              {[
                'This weekend',
                'Free & beginner-friendly',
                'Coffee & social',
                'Outdoors & active',
                'Creative & workshops',
              ].map((chip) => (
                <button
                  key={chip}
                  onClick={() => {
                    setAiPrompt(chip);
                    handleAiSearch(chip);
                  }}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '99px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border)',
                    color: 'var(--ink-secondary)',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                  }}
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* AI Concierge Results */}
            {aiMatches && (
              <div
                style={{
                  marginTop: '12px',
                  padding: '12px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: 'var(--teal-300)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <Sparkles size={14} /> {aiMatches.summary || 'Top matches for you:'}
                  </div>
                  <button
                    onClick={() => {
                      setAiMatches(null);
                      setAiPrompt('');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--ink-muted)',
                      fontSize: '0.75rem',
                      cursor: 'pointer',
                    }}
                  >
                    Dismiss ×
                  </button>
                </div>
                {Array.isArray(aiMatches.recommendations) && aiMatches.recommendations.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {aiMatches.recommendations.map((rec) => {
                      const matchedEvt = validPublicEvents.find((e) => e.id === rec.eventId);
                      if (!matchedEvt) return null;
                      return (
                        <div
                          key={rec.eventId}
                          onClick={() => router.push(getEventPath(matchedEvt, events))}
                          className="interactive-press"
                          style={{
                            padding: '10px 12px',
                            borderRadius: '10px',
                            background: 'var(--surface-card)',
                            border: '1px solid var(--hairline-border)',
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                flexWrap: 'wrap',
                              }}
                            >
                              <span
                                style={{
                                  fontFamily: 'var(--font-heading)',
                                  fontSize: '0.9rem',
                                  fontWeight: 700,
                                  color: 'var(--ink-primary)',
                                }}
                              >
                                {matchedEvt.title}
                              </span>
                              {rec.highlightTag && (
                                <span
                                  style={{
                                    fontSize: '0.68rem',
                                    padding: '2px 7px',
                                    borderRadius: '6px',
                                    background: 'var(--brand-accent-soft)',
                                    color: 'var(--teal-300)',
                                    fontWeight: 700,
                                  }}
                                >
                                  {rec.highlightTag}
                                </span>
                              )}
                            </div>
                            <div
                              style={{
                                fontSize: '0.76rem',
                                color: 'var(--ink-secondary)',
                                marginTop: '2px',
                              }}
                            >
                              {rec.matchReason}
                            </div>
                            <div
                              style={{
                                fontSize: '0.72rem',
                                color: 'var(--ink-muted)',
                                marginTop: '3px',
                              }}
                            >
                              {formatReadableDate(matchedEvt.date, matchedEvt.time)}
                              {matchedEvt.time ? ` • ${matchedEvt.time}` : ''} •{' '}
                              {cleanLocationName(matchedEvt.location)}
                            </div>
                          </div>
                          <ChevronRight size={16} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Multi-Attribute Filter Pills + Working Date Picker */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
          <div
            className="hide-scrollbar"
            style={{
              display: 'flex',
              gap: '8px',
              overflowX: 'auto',
              alignItems: 'center',
              paddingBottom: '2px',
            }}
          >
            {[
              { id: 'all', label: 'All Dates' },
              { id: 'today', label: 'Today' },
              { id: 'this_week', label: 'This Week' },
              { id: 'this_weekend', label: 'This Weekend' },
            ].map((filter) => {
              const active = dateFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  onClick={() => setDateFilter(filter.id)}
                  className="interactive-press"
                  style={{
                    padding: '6px 13px',
                    borderRadius: '999px',
                    border: active
                      ? '1px solid var(--ink-primary)'
                      : '1px solid var(--hairline-border-strong)',
                    background: active ? 'var(--ink-primary)' : 'var(--surface-card)',
                    color: active ? 'var(--surface-canvas)' : 'var(--ink-secondary)',
                    fontSize: '0.8rem',
                    fontWeight: active ? 700 : 600,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                  }}
                >
                  {filter.label}
                </button>
              );
            })}

            {/* Clickable Custom Date Picker Pill (works on Desktop Chrome/Safari/Firefox + iOS/Android) */}
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
              <div style={{ position: 'relative', display: 'inline-flex' }}>
                <div
                  aria-hidden="true"
                  style={{
                    padding: '6px 12px',
                    borderRadius: '999px',
                    border: isCustomDateActive
                      ? '1px solid var(--brand-accent)'
                      : '1px solid var(--hairline-border-strong)',
                    background: isCustomDateActive
                      ? 'var(--brand-accent-soft)'
                      : 'var(--surface-card)',
                    color: isCustomDateActive ? 'var(--teal-300)' : 'var(--ink-secondary)',
                    fontSize: '0.8rem',
                    fontWeight: isCustomDateActive ? 700 : 600,
                    whiteSpace: 'nowrap',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    pointerEvents: 'none',
                  }}
                >
                  <CalIcon size={13} color={isCustomDateActive ? 'var(--teal-300)' : 'var(--brand-accent)'} />
                  <span>{isCustomDateActive ? formatReadableDate(dateFilter) : 'Pick Date'}</span>
                </div>
                <input
                  ref={dateInputRef}
                  type="date"
                  aria-label="Filter by specific date"
                  value={isCustomDateActive ? dateFilter : ''}
                  onChange={(e) => setDateFilter(e.target.value || 'all')}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {}
                  }}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    opacity: 0,
                    width: '100%',
                    height: '100%',
                    cursor: 'pointer',
                    colorScheme: isLight ? 'light' : 'dark',
                  }}
                />
              </div>
              {isCustomDateActive && (
                <button
                  type="button"
                  aria-label="Clear selected date"
                  onClick={() => setDateFilter('all')}
                  className="interactive-press"
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '50%',
                    border: '1px solid var(--brand-accent)',
                    background: 'var(--brand-accent-soft)',
                    color: 'var(--teal-300)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Free / Paid Pills (Theme-Aware High Contrast) */}
            <button
              onClick={() => setPriceFilter(priceFilter === 'free' ? 'all' : 'free')}
              className="interactive-press"
              style={{
                padding: '6px 13px',
                borderRadius: '999px',
                border:
                  priceFilter === 'free'
                    ? isLight
                      ? '1px solid #15803D'
                      : '1px solid #4ADE80'
                    : '1px solid var(--hairline-border-strong)',
                background:
                  priceFilter === 'free'
                    ? isLight
                      ? 'rgba(21, 128, 61, 0.12)'
                      : 'rgba(58, 142, 118, 0.22)'
                    : 'var(--surface-card)',
                color:
                  priceFilter === 'free'
                    ? isLight
                      ? '#15803D'
                      : '#4ADE80'
                    : 'var(--ink-secondary)',
                fontSize: '0.8rem',
                fontWeight: priceFilter === 'free' ? 700 : 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
              }}
            >
              Free
            </button>

            <button
              onClick={() => setPriceFilter(priceFilter === 'paid' ? 'all' : 'paid')}
              className="interactive-press"
              style={{
                padding: '6px 13px',
                borderRadius: '999px',
                border:
                  priceFilter === 'paid'
                    ? isLight
                      ? '1px solid #B45309'
                      : '1px solid #FBBF24'
                    : '1px solid var(--hairline-border-strong)',
                background:
                  priceFilter === 'paid'
                    ? isLight
                      ? 'rgba(180, 83, 9, 0.12)'
                      : 'rgba(245, 158, 11, 0.18)'
                    : 'var(--surface-card)',
                color:
                  priceFilter === 'paid'
                    ? isLight
                      ? '#B45309'
                      : '#FBBF24'
                    : 'var(--ink-secondary)',
                fontSize: '0.8rem',
                fontWeight: priceFilter === 'paid' ? 700 : 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
              }}
            >
              Paid
            </button>

            {/* More Filters Toggle */}
            <button
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className="interactive-press"
              style={{
                padding: '6px 13px',
                borderRadius: '999px',
                border:
                  showAdvancedFilters || timeOfDayFilter !== 'all' || categoryFilter !== 'all'
                    ? '1px solid var(--brand-accent)'
                    : '1px solid var(--hairline-border-strong)',
                background:
                  showAdvancedFilters || timeOfDayFilter !== 'all' || categoryFilter !== 'all'
                    ? 'var(--brand-accent-soft)'
                    : 'var(--surface-card)',
                color:
                  showAdvancedFilters || timeOfDayFilter !== 'all' || categoryFilter !== 'all'
                    ? 'var(--teal-300)'
                    : 'var(--ink-secondary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                cursor: 'pointer',
              }}
            >
              <Filter size={13} />
              Filters {timeOfDayFilter !== 'all' || categoryFilter !== 'all' ? '•' : ''}
            </button>

            {/* Reset Pill */}
            {hasActiveFilters && (
              <button
                onClick={resetAllFilters}
                className="interactive-press"
                style={{
                  padding: '6px 11px',
                  borderRadius: '999px',
                  border: isLight
                    ? '1px solid rgba(185, 28, 28, 0.35)'
                    : '1px solid rgba(248, 113, 113, 0.35)',
                  background: isLight
                    ? 'rgba(185, 28, 28, 0.08)'
                    : 'rgba(248, 113, 113, 0.14)',
                  color: isLight ? '#B91C1C' : '#FCA5A5',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer',
                }}
              >
                <RotateCcw size={12} /> Reset
              </button>
            )}
          </div>

          {/* Expandable Time of Day & Category Chips */}
          {showAdvancedFilters && (
            <div
              style={{
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border-strong)',
                borderRadius: '14px',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div
                className="hide-scrollbar"
                style={{ display: 'flex', alignItems: 'center', gap: '8px', overflowX: 'auto' }}
              >
                <span
                  style={{
                    fontSize: '0.72rem',
                    color: 'var(--ink-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  Time:
                </span>
                {[
                  { id: 'all', label: 'Any Time' },
                  { id: 'morning', label: 'Morning (<12pm)' },
                  { id: 'afternoon', label: 'Afternoon (12–5pm)' },
                  { id: 'evening', label: 'Evening (5pm+)' },
                ].map((tod) => {
                  const active = timeOfDayFilter === tod.id;
                  return (
                    <button
                      key={tod.id}
                      onClick={() => setTimeOfDayFilter(tod.id)}
                      style={{
                        padding: '5px 11px',
                        borderRadius: '999px',
                        border: active
                          ? '1px solid var(--brand-accent)'
                          : '1px solid var(--hairline-border)',
                        background: active ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                        color: active ? 'var(--teal-300)' : 'var(--ink-secondary)',
                        fontSize: '0.76rem',
                        fontWeight: active ? 700 : 600,
                        whiteSpace: 'nowrap',
                        cursor: 'pointer',
                      }}
                    >
                      {tod.label}
                    </button>
                  );
                })}
              </div>

              <div
                style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}
              >
                <span
                  style={{
                    fontSize: '0.72rem',
                    color: 'var(--ink-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  Category:
                </span>
                {['all', ...ACTIVITY_CATEGORIES.map((c) => c.id)].map(
                  (cat) => {
                    const active = categoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        onClick={() => setCategoryFilter(cat)}
                        style={{
                          padding: '5px 11px',
                          borderRadius: '999px',
                          border: active
                            ? '1px solid var(--brand-accent)'
                            : '1px solid var(--hairline-border)',
                          background: active
                            ? 'var(--brand-accent-soft)'
                            : 'var(--surface-elevated)',
                          color: active ? 'var(--teal-300)' : 'var(--ink-secondary)',
                          fontSize: '0.76rem',
                          fontWeight: active ? 700 : 600,
                          whiteSpace: 'nowrap',
                          cursor: 'pointer',
                        }}
                      >
                        {cat === 'all' ? 'All' : cat}
                      </button>
                    );
                  }
                )}
              </div>
            </div>
          )}
        </div>

        {/* Standard Segmented Tab Control + Live Calendar Sync */}
        <div style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
          <div className="segmented-control" style={{ flex: '1 1 auto' }}>
            {(user?.id
              ? [
                  { id: 'All Upcoming', label: `All Upcoming (${upcomingAllEvents.length})` },
                  { id: 'My Schedule', label: `My Schedule (${upcomingUserEvents.length})` },
                  { id: 'Saved', label: `♡ Saved (${savedUpcomingEvents.length})` },
                  { id: 'Recommended', label: 'Recommended' },
                ]
              : [
                  { id: 'All Upcoming', label: `All Upcoming (${upcomingAllEvents.length})` },
                  { id: 'Saved', label: `♡ Saved (${savedUpcomingEvents.length})` },
                ]
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={activeTab === tab.id ? 'active' : ''}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {user?.id && (
            <button
              type="button"
              onClick={() => setShowCalendarSyncModal(true)}
              className="interactive-press"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 13px',
                borderRadius: '12px',
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border-strong)',
                color: 'var(--ink-primary)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <CalIcon size={14} color="var(--brand-accent)" /> Sync Calendar
            </button>
          )}
        </div>

        {/* Live Calendar Sync Modal */}
        {showCalendarSyncModal && user?.id && (() => {
          const feeds = getUserCalendarFeedUrls(user.id, user.calendar_token);
          return (
            <div
              className="modal-overlay"
              onClick={() => setShowCalendarSyncModal(false)}
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 100050,
                background: 'rgba(12, 12, 12, 0.72)',
                backdropFilter: 'blur(8px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '18px',
              }}
            >
              <div
                className="modal-content"
                onClick={(e) => e.stopPropagation()}
                style={{
                  width: '100%',
                  maxWidth: '420px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  borderRadius: '22px',
                  padding: '22px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                  boxShadow: '0 24px 60px rgba(0,0,0,0.42)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '32px', height: '32px', borderRadius: '10px', background: 'var(--brand-accent-soft)', color: 'var(--brand-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <CalIcon size={17} />
                    </div>
                    <div>
                      <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: '1.02rem', color: 'var(--ink-primary)' }}>
                        Auto-Updating Calendar
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                        Every meetup you RSVP to syncs automatically
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCalendarSyncModal(false)}
                    aria-label="Close"
                    style={{ width: '30px', height: '30px', borderRadius: '50%', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', color: 'var(--ink-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  >
                    <X size={15} />
                  </button>
                </div>

                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.48 }}>
                  Subscribe once to your personal More Community calendar. New RSVPs, time changes, and cancellations update automatically in Apple Calendar, Google Calendar, or Outlook.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <a
                    href={feeds.webcal}
                    className="btn btn-primary interactive-press"
                    style={{ padding: '11px 14px', borderRadius: '12px', fontSize: '0.85rem', fontWeight: 800, color: '#FFFFFF', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px' }}
                  >
                    <CalIcon size={15} /> Subscribe in Apple / Outlook
                  </a>
                  <a
                    href={feeds.google}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="interactive-press"
                    style={{ padding: '11px 14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-primary)', fontSize: '0.84rem', fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px' }}
                  >
                    <ExternalLink size={14} color="var(--brand-accent)" /> Subscribe in Google Calendar
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(feeds.http);
                        toast.success('Calendar URL Copied!', 'Paste into any calendar app under "Subscribe to Calendar".');
                      } catch {
                        toast.error('Copy failed', 'Could not copy calendar URL.');
                      }
                    }}
                    className="interactive-press"
                    style={{ padding: '10px 14px', borderRadius: '12px', background: 'transparent', border: '1px dashed var(--hairline-border-strong)', color: 'var(--ink-secondary)', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <Copy size={13} /> Copy Live Calendar URL (.ics)
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ================= TAB CONTENT ================= */}
        {viewMode === 'map' ? (
          <div style={{ marginBottom: '28px' }}>
            <MapView
              communities={publicCommunities}
              events={filteredPublicEvents}
              initialFilterType="events"
            />
          </div>
        ) : activeTab === 'Saved' ? (
          <div style={{ marginBottom: '28px' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', marginBottom: '12px', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase' }}>
              Saved Events &amp; Shortlisted Clubs • Zero Pressure
            </div>
            {savedUpcomingEvents.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(310px, 100%), 1fr))', gap: '18px' }}>
                {savedUpcomingEvents.map((e) => renderEventCard(e, false))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '44px 20px', background: 'var(--surface-card)', borderRadius: '18px', border: '1px dashed var(--hairline-border-strong)' }}>
                <Heart size={34} color="var(--brand-accent)" style={{ margin: '0 auto 12px' }} />
                <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--ink-primary)', marginBottom: '6px' }}>
                  No saved events yet
                </div>
                <p style={{ margin: '0 auto 16px', maxWidth: '380px', fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                  Tap the ♡ heart on any meetup or community to shortlist it here without committing yet.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('All Upcoming')}
                  className="btn btn-primary interactive-press"
                  style={{ padding: '9px 18px', borderRadius: '11px', fontSize: '0.84rem', fontWeight: 700, color: '#FFFFFF' }}
                >
                  Browse Upcoming Events
                </button>
              </div>
            )}
          </div>
        ) : activeTab === 'My Schedule' ? (
          <>
            {myPendingProposals.length > 0 && (
              <div
                style={{
                  marginBottom: '22px',
                  padding: '16px',
                  borderRadius: '16px',
                  background: 'rgba(56, 189, 248, 0.07)',
                  border: '1px solid rgba(56, 189, 248, 0.3)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    marginBottom: '10px',
                  }}
                >
                  <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--teal-300)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Lightbulb size={15} color="var(--brand-accent)" />
                    <span>Your Pending Event Proposals ({myPendingProposals.length})</span>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>Awaiting leader approval</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {myPendingProposals.map((pe) => {
                    const comm = (communities || []).find((c) => c.id === pe.communityId);
                    const cleanDesc = String(pe.description || '')
                      .replace(/\s*Proposed by [^\n[]+\s*\[ProposedByUid:[^\]]+\]/gi, '')
                      .replace(/\s*\[ProposedByUid:[^\]]+\]/g, '')
                      .trim();
                    return (
                      <div
                        key={pe.id}
                        style={{
                          padding: '12px 14px',
                          borderRadius: '12px',
                          background: 'var(--surface-card)',
                          border: '1px solid var(--hairline-border)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '10px',
                        }}
                      >
                        <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--brand-accent)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            {comm?.name || 'Community'} · Pending Review
                          </div>
                          <div style={{ fontSize: '0.94rem', fontWeight: 700, color: 'var(--ink-primary)', marginTop: '2px' }}>
                            {pe.title}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '3px' }}>
                            📅 {formatReadableDate(pe.date, pe.time)}{pe.time ? ` · ${pe.time}` : ''} · 📍 {cleanLocationName(pe.location) || 'Local Area'}
                          </div>
                          {cleanDesc && (
                            <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', marginTop: '4px' }}>
                              {cleanDesc}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={deletingProposalId === pe.id}
                          onClick={() => handleDeleteOwnProposal(pe)}
                          className="interactive-press"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '8px 13px',
                            borderRadius: '10px',
                            background: 'rgba(239, 68, 68, 0.12)',
                            border: '1px solid rgba(239, 68, 68, 0.35)',
                            color: '#f87171',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            cursor: deletingProposalId === pe.id ? 'wait' : 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <Trash2 size={14} /> {deletingProposalId === pe.id ? 'Deleting...' : 'Delete Proposal'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            <div
              style={{
                fontSize: '0.75rem',
                color: 'var(--ink-muted)',
                marginBottom: '12px',
                fontWeight: 700,
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
              }}
            >
              Your Upcoming Meetups • Soonest First
            </div>
            {isLoading ? (
              <SkeletonList count={3} Component={SkeletonEvent} />
            ) : upcomingUserEvents.length > 0 ? (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(min(310px, 100%), 1fr))',
                  gap: '18px',
                }}
              >
                {upcomingUserEvents.map((e) => renderEventCard(e, false))}
              </div>
            ) : (
              <div
                style={{
                  textAlign: 'center',
                  padding: '48px 20px',
                  background: 'var(--surface-card)',
                  borderRadius: '18px',
                  border: '1px dashed var(--hairline-border-strong)',
                }}
              >
                <div
                  style={{
                    width: '64px',
                    height: '64px',
                    background: 'var(--brand-accent-soft)',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 16px',
                    color: 'var(--brand-accent)',
                  }}
                >
                  <CalIcon size={28} />
                </div>
                <h3
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '1.2rem',
                    margin: '0 0 8px 0',
                    color: 'var(--ink-primary)',
                  }}
                >
                  No Upcoming Events in Your Schedule
                </h3>
                <p
                  style={{
                    color: 'var(--ink-secondary)',
                    fontSize: '0.88rem',
                    lineHeight: 1.5,
                    maxWidth: '340px',
                    margin: '0 auto 20px',
                  }}
                >
                  Browse all upcoming community meetups and RSVP to fill up your calendar.
                </p>
                <button
                  onClick={() => setActiveTab('All Upcoming')}
                  className="btn btn-primary interactive-press"
                  style={{
                    color: '#FFFFFF',
                    padding: '10px 22px',
                    borderRadius: '999px',
                    fontSize: '0.86rem',
                    fontWeight: 700,
                  }}
                >
                  Browse All Upcoming
                </button>
              </div>
            )}

            {pastUserEvents.length > 0 && (
              <div
                style={{
                  marginTop: '36px',
                  paddingTop: '20px',
                  borderTop: '1px solid var(--hairline-border)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setShowPastEvents((v) => !v)}
                  className="interactive-press"
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '12px',
                    background: 'var(--surface-card)',
                    border: '1px solid var(--hairline-border)',
                    color: 'var(--ink-muted)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    marginBottom: showPastEvents ? '14px' : '0',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Archive size={14} /> Past Events ({pastUserEvents.length})
                  </span>
                  <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--brand-accent)' }}>
                    {showPastEvents ? 'Hide' : 'Show'}
                  </span>
                </button>
                {showPastEvents && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(min(310px, 100%), 1fr))',
                      gap: '18px',
                    }}
                  >
                    {pastUserEvents.map((e) => renderEventCard(e, true))}
                  </div>
                )}
              </div>
            )}
          </>
        ) : activeTab === 'Recommended' ? (
          <>
            <div
              style={{
                fontSize: '0.75rem',
                color: 'var(--ink-muted)',
                marginBottom: '12px',
                fontWeight: 700,
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
              }}
            >
              Picked for You • Interests, Area &amp; Upcoming
            </div>
            {isLoading ? (
              <SkeletonList count={3} Component={SkeletonEvent} />
            ) : recommendedEvents.length > 0 ? (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(min(310px, 100%), 1fr))',
                  gap: '18px',
                }}
              >
                {recommendedEvents.map((e) => renderEventCard(e, false))}
              </div>
            ) : (
              <div
                style={{
                  textAlign: 'center',
                  padding: '44px 20px',
                  background: 'var(--surface-card)',
                  borderRadius: '18px',
                  border: '1px dashed var(--hairline-border-strong)',
                  color: 'var(--ink-secondary)',
                }}
              >
                {hasActiveFilters
                  ? 'No recommended events match your active filters.'
                  : 'No upcoming community events are scheduled right now.'}
                {hasActiveFilters && (
                  <div style={{ marginTop: '14px' }}>
                    <button
                      onClick={resetAllFilters}
                      className="btn btn-primary interactive-press"
                      style={{
                        padding: '9px 18px',
                        borderRadius: '999px',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        color: '#FFFFFF',
                      }}
                    >
                      Reset Filters
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            <div
              style={{
                fontSize: '0.75rem',
                color: 'var(--ink-muted)',
                marginBottom: '12px',
                fontWeight: 700,
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
              }}
            >
              Upcoming Community Meetups • Soonest First
            </div>

            {/* Personalized Featured Event ("Picked for You") when browsing unfiltered */}
            {!isLoading && !hasActiveFilters && upcomingAllEvents.length > 1 && (() => {
              const userLoc = (user?.location || '').toLowerCase().trim();
              const userTown = userLoc.split(',')[0]?.trim();
              const userInterests = (user?.interests || []).map((i) => String(i).toLowerCase().trim()).filter(Boolean);
              const joinedSet = new Set(user?.joinedCommunities || []);
              const dismissedSet = new Set(dismissedFeaturedEventIds || []);
              const eligibleEvents = upcomingAllEvents.filter((ev) => {
                if (dismissedSet.has(ev.id)) return false;
                const comm = (communities || []).find((c) => c.id === ev.communityId);
                return isEventEligibleForUser(ev, comm, user, { strictForUnknownGender: true });
              });
              const unbooked = eligibleEvents.filter((ev) => !myRsvpEventIds.includes(ev.id));
              const pool = unbooked.length > 0 ? unbooked : eligibleEvents;

              let best = null;
              let bestScore = -1;
              let bestReason = null;

              for (const ev of pool) {
                const comm = (communities || []).find((c) => c.id === ev.communityId);
                let score = getSoftAudienceBoost(ev, user) + (comm ? getSoftAudienceBoost(comm, user) / 2 : 0);
                let reason = null;
                if (joinedSet.has(ev.communityId)) {
                  score += 30;
                  reason = comm?.name ? `From ${comm.name}` : 'From your community';
                }
                const locStr = `${cleanLocationName(ev.location)} ${comm ? getCommunityLocation(comm) : ''}`.toLowerCase();
                if (userTown && locStr.includes(userTown)) {
                  score += 35;
                  reason = `Near ${userTown.charAt(0).toUpperCase() + userTown.slice(1)}`;
                }
                if (userInterests.length > 0) {
                  const hay = `${ev.title || ''} ${ev.description || ''} ${comm?.category || ''} ${(comm?.tags || []).join(' ')}`.toLowerCase();
                  const hit = userInterests.find((i) => hay.includes(i));
                  if (hit) {
                    score += 25;
                    if (!reason) reason = `Matches ${hit}`;
                  }
                }
                if (isEventToday(ev)) score += 20;
                if (score > bestScore) {
                  bestScore = score;
                  best = ev;
                  bestReason = reason;
                }
              }

              if (!best) return null;
              const bestComm = (communities || []).find((c) => c.id === best.communityId);
              return (
                <div
                  onClick={() => router.push(getEventPath(best, events))}
                  className="interactive-press"
                  style={{
                    marginBottom: '20px',
                    padding: '16px 18px',
                    borderRadius: '18px',
                    background: 'var(--surface-card)',
                    border: '1.5px solid rgba(235, 87, 56, 0.38)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '14px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--brand-accent)', marginBottom: '4px' }}>
                      <Sparkles size={12} /> {bestReason ? `Picked for You · ${bestReason}` : 'Featured Upcoming Meetup'}
                    </div>
                    <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: '1.08rem', color: 'var(--ink-primary)', marginBottom: '4px' }}>
                      {best.title}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} /> {formatReadableDate(best.date, best.time)}{best.time ? ` · ${best.time}` : ''}
                      </span>
                      {best.location && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <MapPin size={12} /> {cleanLocationName(best.location)}
                        </span>
                      )}
                      {bestComm?.name && <span style={{ color: 'var(--ink-muted)' }}>{bestComm.name}</span>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDismissedFeaturedEventIds(saveDismissedFeaturedId('event', best.id));
                      }}
                      title="Hide this suggestion and show another"
                      className="interactive-press"
                      style={{
                        padding: '7px 10px',
                        borderRadius: '10px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        background: 'var(--surface-elevated)',
                        border: '1px solid var(--hairline-border-strong)',
                        color: 'var(--ink-muted)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                      }}
                    >
                      Not for me <X size={12} />
                    </button>
                    <span className="btn btn-primary" style={{ padding: '8px 14px', borderRadius: '10px', fontSize: '0.8rem', fontWeight: 700, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                      View Event <ChevronRight size={14} />
                    </span>
                  </div>
                </div>
              );
            })()}

            {isLoading ? (
              <SkeletonList count={3} Component={SkeletonEvent} />
            ) : upcomingAllEvents.length > 0 ? (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(min(310px, 100%), 1fr))',
                  gap: '18px',
                }}
              >
                {upcomingAllEvents.map((e) => renderEventCard(e, false))}
              </div>
            ) : (
              <div
                style={{
                  textAlign: 'center',
                  padding: '40px 20px',
                  background: 'var(--surface-card)',
                  borderRadius: '18px',
                  border: '1px dashed var(--hairline-border-strong)',
                  color: 'var(--ink-secondary)',
                }}
              >
                <div style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '6px' }}>
                  {isAreaScoped
                    ? `No upcoming events within ${areaFilter.radiusMiles === 'all' ? areaFilter.region : `${areaFilter.radiusMiles} miles of ${areaFilter.label}`} yet`
                    : hasActiveFilters
                      ? 'No upcoming events match your active filters.'
                      : 'No upcoming events scheduled right now.'}
                </div>
                <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', maxWidth: '460px', margin: '0 auto 18px', lineHeight: 1.5 }}>
                  {isAreaScoped
                    ? 'More Community is expanding across the UK — widen your radius to see nearby regions, or start the very first local group in your town for free.'
                    : 'Try clearing a filter or broadening your search.'}
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: isAreaScoped && areaFilter.label !== 'All UK' ? '18px' : 0 }}>
                  {areaFilter?.lat != null && areaFilter?.radiusMiles !== 'all' && Number(areaFilter.radiusMiles) < 50 && (
                    <button
                      type="button"
                      onClick={() => setAreaFilter({ radiusMiles: 50, isUserSet: true })}
                      className="interactive-press"
                      style={{
                        padding: '9px 16px',
                        borderRadius: '999px',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        background: 'var(--surface-elevated)',
                        border: '1px solid var(--hairline-border-strong)',
                        color: 'var(--ink-primary)',
                        cursor: 'pointer',
                      }}
                    >
                      Expand to 50 miles
                    </button>
                  )}
                  {isAreaScoped && (
                    <button
                      type="button"
                      onClick={clearAreaFilter}
                      className="interactive-press"
                      style={{
                        padding: '9px 16px',
                        borderRadius: '999px',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        background: 'var(--surface-elevated)',
                        border: '1px solid var(--hairline-border-strong)',
                        color: 'var(--ink-primary)',
                        cursor: 'pointer',
                      }}
                    >
                      Browse All UK
                    </button>
                  )}
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="interactive-press"
                      style={{
                        padding: '9px 16px',
                        borderRadius: '999px',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        background: 'var(--surface-elevated)',
                        border: '1px solid var(--hairline-border-strong)',
                        color: 'var(--ink-primary)',
                        cursor: 'pointer',
                      }}
                    >
                      Reset Filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => router.push('/create-community')}
                    className="btn btn-primary interactive-press"
                    style={{
                      padding: '9px 18px',
                      borderRadius: '999px',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: '#FFFFFF',
                    }}
                  >
                    Start a Community Here →
                  </button>
                </div>
                {isAreaScoped && areaFilter.label && areaFilter.label !== 'All UK' && areaFilter.label !== 'Near You' && (
                  <div style={{ maxWidth: '520px', margin: '0 auto', textAlign: 'left' }}>
                    <TownAlertCard town={areaFilter.label} />
                  </div>
                )}
              </div>
            )}

            {pastAllEvents.length > 0 && (
              <div
                style={{
                  marginTop: '36px',
                  paddingTop: '20px',
                  borderTop: '1px solid var(--hairline-border)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setShowPastEvents((v) => !v)}
                  className="interactive-press"
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '12px',
                    background: 'var(--surface-card)',
                    border: '1px solid var(--hairline-border)',
                    color: 'var(--ink-muted)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    marginBottom: showPastEvents ? '14px' : '0',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Archive size={14} /> Past Community Events ({pastAllEvents.length})
                  </span>
                  <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--brand-accent)' }}>
                    {showPastEvents ? 'Hide' : 'Show'}
                  </span>
                </button>
                {showPastEvents && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(min(310px, 100%), 1fr))',
                      gap: '18px',
                    }}
                  >
                    {pastAllEvents.map((e) => renderEventCard(e, true))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* ================= PROPOSE EVENT MODAL ================= */}
      {showProposeModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100000,
            background: 'rgba(18, 18, 18, 0.72)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '460px',
              maxHeight: '90dvh',
              overflowY: 'auto',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '22px',
              padding: '22px',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
              position: 'relative',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '12px',
                marginBottom: '16px',
              }}
            >
              <div>
                <h3
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '1.2rem',
                    fontWeight: 700,
                    color: 'var(--ink-primary)',
                    margin: 0,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                  }}
                >
                  <Lightbulb size={18} color="var(--brand-accent)" /> Propose a Community Event
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: '3px' }}>
                  Suggest a route or meetup — leaders can approve and publish it in 1 click.
                </div>
              </div>
              <button
                onClick={() => setShowProposeModal(false)}
                aria-label="Close modal"
                className="interactive-press"
                style={{
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--ink-primary)',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <X size={16} />
              </button>
            </div>

            {joinedPublicCommunities.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '20px 8px' }}>
                <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', lineHeight: 1.5, margin: '0 0 16px' }}>
                  Join a community first to propose an event idea to its leader.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowProposeModal(false);
                    router.push('/discover');
                  }}
                  className="btn btn-primary interactive-press"
                  style={{ padding: '10px 20px', borderRadius: '999px', color: '#FFFFFF', fontWeight: 700 }}
                >
                  Explore Communities
                </button>
              </div>
            ) : (
            <form onSubmit={handleProposeWalk} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: 'var(--ink-secondary)',
                    marginBottom: '5px',
                  }}
                >
                  Your Community *
                </label>
                <select
                  value={proposeCommunityId}
                  onChange={(e) => setProposeCommunityId(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    minHeight: '44px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.92rem',
                    outline: 'none',
                    colorScheme: isLight ? 'light' : 'dark',
                  }}
                >
                  {joinedPublicCommunities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: 'var(--ink-secondary)',
                    marginBottom: '5px',
                  }}
                >
                  Event Title *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Sunday Morning Woodland Loop"
                  value={proposeTitle}
                  onChange={(e) => setProposeTitle(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    minHeight: '44px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.92rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '5px',
                  }}
                >
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                    Preferred Date *
                  </label>
                  <span style={{ fontSize: '0.72rem', color: 'var(--teal-300)', fontWeight: 600 }}>
                    Quick pick
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
                  {[
                    { label: 'This Sat', date: quickSatDate },
                    { label: 'This Sun', date: quickSunDate },
                    { label: 'Next Sat', date: nextSatDate },
                    { label: 'Next Sun', date: nextSunDate },
                  ].map((item) => {
                    const selected = proposeDate === item.date;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => setProposeDate(item.date)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '8px',
                          fontSize: '0.76rem',
                          background: selected ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                          border: selected
                            ? '1px solid var(--brand-accent)'
                            : '1px solid var(--hairline-border)',
                          color: selected ? 'var(--teal-300)' : 'var(--ink-secondary)',
                          cursor: 'pointer',
                          fontWeight: selected ? 700 : 600,
                        }}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                <input
                  type="date"
                  value={proposeDate}
                  onChange={(e) => setProposeDate(e.target.value)}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {}
                  }}
                  required
                  style={{
                    width: '100%',
                    minHeight: '44px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.92rem',
                    outline: 'none',
                    colorScheme: isLight ? 'light' : 'dark',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: 'var(--ink-secondary)',
                    marginBottom: '5px',
                  }}
                >
                  Preferred Time
                </label>
                <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
                  {[
                    { label: '9:30 AM', time: '09:30' },
                    { label: '10:00 AM', time: '10:00' },
                    { label: '11:00 AM', time: '11:00' },
                    { label: '2:00 PM', time: '14:00' },
                    { label: '6:00 PM', time: '18:00' },
                  ].map((item) => {
                    const selected = proposeTime === item.time;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => setProposeTime(item.time)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '8px',
                          fontSize: '0.76rem',
                          background: selected ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                          border: selected
                            ? '1px solid var(--brand-accent)'
                            : '1px solid var(--hairline-border)',
                          color: selected ? 'var(--teal-300)' : 'var(--ink-secondary)',
                          cursor: 'pointer',
                          fontWeight: selected ? 700 : 600,
                        }}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="time"
                  value={proposeTime}
                  onChange={(e) => setProposeTime(e.target.value)}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {}
                  }}
                  style={{
                    width: '100%',
                    minHeight: '44px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.92rem',
                    outline: 'none',
                    colorScheme: isLight ? 'light' : 'dark',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: 'var(--ink-secondary)',
                    marginBottom: '5px',
                  }}
                >
                  Meeting Landmark / Area
                </label>
                <input
                  type="text"
                  placeholder="e.g. Dunorlan Park Cafe, Pembury Rd"
                  value={proposeLocation}
                  onChange={(e) => setProposeLocation(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.9rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: 'var(--ink-secondary)',
                    marginBottom: '5px',
                  }}
                >
                  Vibe &amp; Notes (Distance, Dogs, Pace)
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Casual 4km loop, dogs very welcome, coffee afterwards!"
                  value={proposeNotes}
                  onChange={(e) => setProposeNotes(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.9rem',
                    outline: 'none',
                    resize: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={isSubmittingProposal}
                className="btn btn-primary interactive-press"
                style={{
                  width: '100%',
                  padding: '13px',
                  borderRadius: '12px',
                  marginTop: '4px',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '0.92rem',
                  cursor: isSubmittingProposal ? 'wait' : 'pointer',
                }}
              >
                {isSubmittingProposal ? 'Submitting Idea...' : 'Submit Event Idea'}
              </button>
            </form>
            )}
          </div>
        </div>
      )}

      {/* Digital Ticket Modal */}
      {showTicket && (
        <DigitalTicket
          event={showTicket}
          community={(communities || []).find((c) => c.id === showTicket.communityId)}
          user={user}
          onClose={() => setShowTicket(null)}
        />
      )}

      {/* Swipe Events Modal */}
      {showSwipe && (
        <SwipeDiscovery
          events={upcomingAllEvents}
          communities={publicCommunities}
          onClose={() => setShowSwipe(false)}
          onSave={(item) => {
            saveItem(item.id);
            toast.success('Saved!', 'Added to your Saved list on Discover.');
          }}
        />
      )}

      <ConfirmDialog {...confirmDialogProps} />
    </div>
  );
}
