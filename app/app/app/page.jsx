"use client";
import { useMemo, useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAppContext } from '../../src/context/AppContext';
import { useFeed } from '../../src/context/FeedContext';
import {
  Heart,
  ChatCircle as MessageCircle,
  ShareNetwork as Share2,
  CalendarBlank as Calendar,
  MapPin,
  Clock,
  Compass,
  Plus,
  Megaphone,
  PencilSimple as Edit3,
  CaretUp as ChevronUp,
  Shield,
  ArrowRight,
  Sparkle as Sparkles,
  Archive,
  Users,
  Lightbulb,
  SquaresFour as LayoutDashboard,
  NavigationArrow as Navigation,
  Image as ImageIcon,
  Trash as Trash2,
  Flag,
  Camera,
  X,
  Check,
  ChartBar,
} from '@phosphor-icons/react';
import ReactMarkdown from 'react-markdown';
import { SkeletonList, SkeletonCard } from '../../src/components/SkeletonCard';
import InlineComments from '../../src/components/InlineComments';
import AppHeader from '../../src/components/AppHeader';
import PullToRefresh from '../../src/components/PullToRefresh';
import CreateIdeaModal from '../../src/components/CreateIdeaModal';
import InfoExplainer from '../../src/components/InfoExplainer';
import ConfirmDialog, { useConfirmDialog } from '../../src/components/ui/ConfirmDialog';
import GettingStarted from '../../src/views/GettingStarted';
import { useToast } from '../../src/components/Toast';
import { supabase } from '../../src/lib/supabaseClient';
import { reportMemberAction } from '../../src/lib/actions';
import { isEventUpcoming, isEventPast, isEventToday, parseEventDateTime } from '../../src/lib/calendar';
import {
  cleanLocationName,
  getCommunityLocation,
  parseLocationCoords,
  resolveEntityCoords,
  haversineMiles,
  getUkRegionForEntity,
} from '../../src/lib/location';
import { collapseRecurringEvents, groupNetworkEventsForNationalView } from '../../src/lib/eventSeries';
import { isCommunityPubliclyListed } from '../../src/lib/communityVisibility';
import { isEventEligibleForUser } from '../../src/lib/audienceFilter';
import { getEventPath } from '../../src/lib/eventLinks';
import { getCommunitySlug } from '../../src/lib/communityLinks';
import { resolveUserAvatar } from '../../src/lib/avatar';
import { parseEventExtras, getWhat3WordsUrl } from '../../src/lib/communityExtras';
import { formatArrivalBeaconComment, isCommunityFirstTimer } from '../../src/lib/inPersonGraph';

function formatBadgeDate(dateStr, timeStr) {
  const dt = parseEventDateTime(dateStr, timeStr);
  if (dt && !isNaN(dt.getTime())) {
    return {
      month: dt.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase(),
      day: String(dt.getDate()),
    };
  }
  const isoMatch = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const mIdx = parseInt(isoMatch[2], 10) - 1;
    return {
      month: months[mIdx] || 'DATE',
      day: String(parseInt(isoMatch[3], 10)),
    };
  }
  return { month: 'SOON', day: '•' };
}

function formatReadableEventDate(dateStr, timeStr) {
  const dt = parseEventDateTime(dateStr, timeStr);
  if (dt && !isNaN(dt.getTime())) {
    return dt.toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }
  return dateStr || 'TBC';
}

function isVideoMediaUrl(url) {
  return /\.(mp4|mov|webm|m4v|ogg)(\?|#|$)/i.test(String(url || ''));
}

function formatPostTime(rawDate) {
  if (!rawDate) return 'Recently';
  const dt = new Date(rawDate);
  if (isNaN(dt.getTime())) return 'Recently';
  const diffMin = Math.floor((Date.now() - dt.getTime()) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function HomeFeed() {
  const {
    user,
    communities,
    events,
    refreshData,
    users,
    eventRsvps,
    isLoading,
    sponsors,
    sponsorshipAssignments,
    communityMemberships,
    isUserBlocked,
    polls,
    pollVotes,
    votePoll,
    uploadImage,
    areaFilter,
    savedItems = [],
    addEventComment,
  } = useAppContext();
  const [sendingConciergeEta, setSendingConciergeEta] = useState(false);
  const { feedPosts, createFeedPost, likeFeedPost, deleteFeedPost } = useFeed();
  const router = useRouter();
  const { toast } = useToast();
  const { confirm, confirmDialogProps } = useConfirmDialog();

  const [expandedComments, setExpandedComments] = useState({});
  const [activeFeedTab, setActiveFeedTab] = useState('Feed');
  const feedTabHydratedRef = useRef(false);
  const [composerExpanded, setComposerExpanded] = useState(false);
  const [composerCommunityId, setComposerCommunityId] = useState('');
  const [composerText, setComposerText] = useState('');
  const [composerMediaFiles, setComposerMediaFiles] = useState([]);
  const [composerAnnouncement, setComposerAnnouncement] = useState(false);
  const [composerPinned, setComposerPinned] = useState(false);
  const [isPublishingComposer, setIsPublishingComposer] = useState(false);
  const [lightboxMediaUrl, setLightboxMediaUrl] = useState(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab === 'Feed' || tab === 'Events' || tab === 'Ideas') setActiveFeedTab(tab);
    } catch {}
    feedTabHydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (!feedTabHydratedRef.current || typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (activeFeedTab && activeFeedTab !== 'Feed') url.searchParams.set('tab', activeFeedTab);
      else url.searchParams.delete('tab');
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      const curUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextUrl !== curUrl) window.history.replaceState(window.history.state, '', nextUrl);
    } catch {}
  }, [activeFeedTab]);
  const [showIdeaModal, setShowIdeaModal] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [showInstallBanner, setShowInstallBanner] = useState(
    () => typeof window !== 'undefined' && !localStorage.getItem('pwa-dismissed')
  );
  const [showIOSInstallBanner, setShowIOSInstallBanner] = useState(false);

  const isLeader = (user?.ledCommunities?.length || 0) > 0;
  const isAdmin = Boolean(user?.isAdmin);

  const getMemberCount = (comm) => {
    if (!comm) return 1;
    const fromMap = (communityMemberships?.[comm.id] || []).length;
    if (fromMap > 0) return fromMap;
    if (comm.members && typeof comm.members === 'number') return comm.members;
    if (comm.memberCount && typeof comm.memberCount === 'number') return comm.memberCount;
    return 1;
  };

  // Capture PWA install prompt & iOS detection
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);

    const ua = window.navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua);
    const isStandalone =
      window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
    const dismissed = localStorage.getItem('ios-pwa-dismissed') === 'true';
    if (isIos && !isStandalone && !dismissed) {
      setShowIOSInstallBanner(true);
    }

    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleShare = async ({ title, text, url }) => {
    const shareUrl = url || (typeof window !== 'undefined' ? window.location.href : '');
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: title || 'More Community',
          text: text || 'Check this out on More Community.',
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.log('Share error:', err);
        } else {
          return;
        }
      }
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        toast.success('Link copied!', 'Copied link to clipboard.');
      } catch {
        toast.info('Share link', shareUrl);
      }
    }
  };

  const joinedCommunities = useMemo(
    () => (communities || []).filter((c) => user?.joinedCommunities?.includes(c.id)),
    [communities, user?.joinedCommunities]
  );

  useEffect(() => {
    if (!composerCommunityId && joinedCommunities.length > 0) {
      const preferred =
        joinedCommunities.find((c) => user?.ledCommunities?.includes(c.id)) || joinedCommunities[0];
      if (preferred?.id) setComposerCommunityId(preferred.id);
    }
  }, [composerCommunityId, joinedCommunities, user?.ledCommunities]);

  const activeComposerCommunityId = composerCommunityId || joinedCommunities[0]?.id || '';
  const canAnnounceInSelectedClub = Boolean(
    isAdmin ||
      (activeComposerCommunityId &&
        (user?.ledCommunities?.includes(activeComposerCommunityId) ||
          (communityMemberships?.[activeComposerCommunityId] || []).some(
            (m) =>
              (m.userId === user?.id || m.user_id === user?.id) &&
              (m.role === 'Leader' || m.role === 'Co-Leader')
          )))
  );

  const handlePublishHomePost = async () => {
    if (!user?.id) {
      router.push('/login?redirect=/app');
      return;
    }
    if (!activeComposerCommunityId) {
      toast.error('Choose a club', 'Join a community before posting an update.');
      return;
    }
    if (!composerText.trim() && composerMediaFiles.length === 0) return;

    setIsPublishingComposer(true);
    try {
      let mediaPayload = null;
      if (composerMediaFiles.length > 0 && typeof uploadImage === 'function') {
        const uploaded = [];
        for (const file of composerMediaFiles.slice(0, 6)) {
          const url = await uploadImage(file, 'feed');
          if (url) uploaded.push(url);
        }
        if (uploaded.length === 1) mediaPayload = uploaded[0];
        else if (uploaded.length > 1) mediaPayload = JSON.stringify(uploaded);
      }
      await createFeedPost(
        activeComposerCommunityId,
        composerText.trim(),
        mediaPayload,
        canAnnounceInSelectedClub && composerAnnouncement,
        canAnnounceInSelectedClub && composerAnnouncement && composerPinned
      );
      setComposerText('');
      setComposerMediaFiles([]);
      setComposerAnnouncement(false);
      setComposerPinned(false);
      setComposerExpanded(false);
      toast.success('Posted to your club!', 'Members can now see your update in the feed.');
    } catch (err) {
      toast.error('Could not publish post', err?.message || 'Please try again.');
    } finally {
      setIsPublishingComposer(false);
    }
  };

  const handleDeleteHomePost = async (post) => {
    const ok = await confirm({
      title: 'Delete this post?',
      description: 'This removes the post and its comments permanently.',
      confirmLabel: 'Delete post',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await deleteFeedPost(post.id);
      toast.success('Post deleted', 'Removed from the community feed.');
    } catch (err) {
      toast.error('Could not delete post', err?.message || 'Please try again.');
    }
  };

  const handleReportHomePost = async (post) => {
    if (!user?.id) {
      router.push('/login?redirect=/app');
      return;
    }
    const ok = await confirm({
      title: 'Report this post?',
      description: 'Our moderation team will review this post confidentially.',
      confirmLabel: 'Submit report',
      tone: 'warning',
    });
    if (!ok) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in again.');
      const snippet = String(post.text || '').trim().slice(0, 140);
      await reportMemberAction(
        post.authorId,
        post.communityId || 'feed',
        `Reported feed post ${post.id}: "${snippet || '(media post)'}"`,
        session.access_token
      );
      toast.success('Report submitted', 'Thank you for helping keep More Community welcoming.');
    } catch (err) {
      toast.error('Could not submit report', err?.message || 'Please try again.');
    }
  };

  const platformCommunities = useMemo(() => {
    return (communities || []).filter(
      (c) =>
        isCommunityPubliclyListed(c) &&
        (c.id !== 'more-leaders-network' || isAdmin || isLeader)
    );
  }, [communities, isAdmin, isLeader]);

  // Curated local clubs for Sidebar & Mobile preview:
  // Prioritize unjoined communities within the user's 20-mile area first (real Haversine miles), then highest activity.
  const suggestedCommunities = useMemo(() => {
    const unjoined = platformCommunities.filter((c) => !user?.joinedCommunities?.includes(c.id));
    const pool = unjoined.length > 0 ? unjoined : platformCommunities;
    const hasCoords = areaFilter?.lat != null && areaFilter?.lng != null;
    const maxMiles = areaFilter?.radiusMiles === 'all' ? 20 : Number(areaFilter?.radiusMiles) || 20;

    const scored = [...pool]
      .map((c) => {
        const coords = resolveEntityCoords(c);
        const dist = hasCoords && coords ? haversineMiles(areaFilter.lat, areaFilter.lng, coords.lat, coords.lng) : null;
        return { comm: c, dist };
      })
      .sort((a, b) => {
        const nearA = a.dist != null && a.dist <= maxMiles ? 1 : 0;
        const nearB = b.dist != null && b.dist <= maxMiles ? 1 : 0;
        if (nearA !== nearB) return nearB - nearA;
        if (nearA && nearB && a.dist !== b.dist) return a.dist - b.dist;
        return getMemberCount(b.comm) - getMemberCount(a.comm);
      });

    return scored.slice(0, 4).map((x) => x.comm);
  }, [platformCommunities, user?.joinedCommunities, areaFilter, communityMemberships]);

  // Chronological upcoming eligible public meetups for Sidebar & Home suggestions:
  // Scoped to user's 20-mile area (or joined clubs) & deduplicated so recurring weekly events never saturate the sidebar!
  const upcomingSidebarEvents = useMemo(() => {
    const hasCoordRadius =
      areaFilter?.lat != null && areaFilter?.lng != null && areaFilter?.radiusMiles !== 'all';
    const maxMiles = Number(areaFilter?.radiusMiles) || 20;
    const joinedSet = new Set(user?.joinedCommunities || []);

    const eligible = (events || []).filter((e) => {
      if (!isEventUpcoming(e) || e.status === 'cancelled' || e.status === 'proposed') return false;
      const comm = (communities || []).find((c) => c.id === e.communityId);
      if (comm && !isCommunityPubliclyListed(comm)) return false;
      if (!isEventEligibleForUser(e, comm, user)) return false;

      if (joinedSet.has(e.communityId)) return true;
      if (hasCoordRadius) {
        const coords = resolveEntityCoords(e, comm);
        if (!coords) return false;
        const miles = haversineMiles(areaFilter.lat, areaFilter.lng, coords.lat, coords.lng);
        return miles != null && miles <= maxMiles;
      }
      if (areaFilter?.region) {
        return getUkRegionForEntity(e, comm) === areaFilter.region;
      }
      return true;
    });

    eligible.sort((a, b) => {
      const dtA = parseEventDateTime(a.date, a.time)?.getTime() || Number.MAX_SAFE_INTEGER;
      const dtB = parseEventDateTime(b.date, b.time)?.getTime() || Number.MAX_SAFE_INTEGER;
      return dtA - dtB;
    });

    const collapsed = collapseRecurringEvents(eligible);
    const deduped = !hasCoordRadius && !areaFilter?.region
      ? groupNetworkEventsForNationalView(collapsed, communities)
      : collapsed;

    return deduped.slice(0, 3);
  }, [events, communities, user, areaFilter]);

  // Accurate Daily Briefing: check actual event date (not createdAt)
  const todayEvents = useMemo(() => {
    return (events || []).filter((e) => {
      const inPrimary = user?.joinedCommunities?.includes(e.communityId);
      const inCollab = e.collabCommunityIds?.some((id) => user?.joinedCommunities?.includes(id));
      if (!inPrimary && !inCollab) return false;
      return isEventToday(e);
    });
  }, [events, user?.joinedCommunities]);

  // Member's soonest upcoming RSVP'd meetup (or today's community event)
  const myNextMeetup = useMemo(() => {
    if (!user?.id || !events?.length) return null;
    const myUpcoming = events
      .filter((e) => {
        if (!isEventUpcoming(e) || e.status === 'cancelled' || e.status === 'proposed') return false;
        const rsvps = eventRsvps?.[e.id] || [];
        return rsvps.some(
          (r) =>
            (r.userId || r.user_id) === user.id &&
            (r.status === 'going' || r.status === 'checked_in' || r.checkedIn || r.checked_in)
        );
      })
      .sort((a, b) => {
        const dtA = parseEventDateTime(a.date, a.time)?.getTime() || Number.MAX_SAFE_INTEGER;
        const dtB = parseEventDateTime(b.date, b.time)?.getTime() || Number.MAX_SAFE_INTEGER;
        return dtA - dtB;
      });
    return myUpcoming[0] || todayEvents[0] || null;
  }, [events, eventRsvps, user?.id, todayEvents]);

  const upcomingCommunityEventsCount = useMemo(() => {
    if (!events?.length || !user?.joinedCommunities?.length) return 0;
    return events.filter((e) => {
      if (!isEventUpcoming(e) || e.status === 'cancelled' || e.status === 'proposed') return false;
      const inPrimary = user.joinedCommunities.includes(e.communityId);
      const inCollab = e.collabCommunityIds?.some((id) => user.joinedCommunities.includes(id));
      return inPrimary || inCollab;
    }).length;
  }, [events, user?.joinedCommunities]);

  const recentPosts = useMemo(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    return (feedPosts || []).filter((p) => {
      if (!user?.joinedCommunities?.includes(p.communityId)) return false;
      if (!user?.isAdmin && isUserBlocked?.(p.authorId || p.author_id)) return false;
      const ts = new Date(p.timestamp || p.createdAt).getTime();
      return !isNaN(ts) && ts > cutoff;
    });
  }, [feedPosts, user?.joinedCommunities, user?.isAdmin, isUserBlocked]);

  const feedItems = useMemo(() => {
    const items = [];
    const nowMs = Date.now();
    const joinedSet = new Set(user?.joinedCommunities || []);

    // 1. Feed Posts & Club Ideas
    if (feedPosts && joinedSet.size > 0) {
      feedPosts.forEach((post) => {
        if (!user?.isAdmin && isUserBlocked?.(post.authorId || post.author_id)) return;
        if (!joinedSet.has(post.communityId)) return;

        let isIdea = false;
        let ideaData = null;
        if (post.media) {
          try {
            const parsed = JSON.parse(post.media);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.type === 'idea') {
              isIdea = true;
              ideaData = parsed;
            }
          } catch {
            // Not JSON metadata
          }
        }

        const rawTs = new Date(post.createdAt || post.timestamp || Date.now()).getTime();
        const safeTs = isNaN(rawTs) ? nowMs : rawTs;
        const isPinnedAnnouncement = Boolean(post.is_pinned || post.isPinned);

        if (isIdea) {
          if (activeFeedTab === 'Feed' || activeFeedTab === 'Ideas') {
            items.push({
              type: 'idea',
              id: `idea-${post.id}`,
              data: post,
              ideaData,
              pinnedBoost: false,
              timestamp: safeTs,
            });
          }
        } else if (activeFeedTab === 'Feed') {
          items.push({
            type: 'post',
            id: `post-${post.id}`,
            data: post,
            pinnedBoost: isPinnedAnnouncement,
            timestamp: safeTs,
          });
        }
      });
    }

    // 2. Active Community Polls (surfaced automatically in Feed)
    if (activeFeedTab === 'Feed' && Array.isArray(polls) && joinedSet.size > 0) {
      polls.forEach((poll) => {
        if (!joinedSet.has(poll.community_id)) return;
        if (poll.expires_at && new Date(poll.expires_at).getTime() < nowMs) return;
        const pollTs = new Date(poll.created_at || Date.now()).getTime();
        items.push({
          type: 'poll',
          id: `poll-${poll.id}`,
          data: poll,
          pinnedBoost: false,
          timestamp: isNaN(pollTs) ? nowMs : pollTs,
        });
      });
    }

    // 3. Events & Recent Meetup Photo Drops
    if (events && joinedSet.size > 0) {
      const upcomingForFeed = [];
      const tenDaysMs = 10 * 24 * 60 * 60 * 1000;
      const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

      events.forEach((event) => {
        if (event.status === 'cancelled' || event.status === 'proposed') return;
        const isMemberOfPrimary = joinedSet.has(event.communityId);
        const isMemberOfCollab = event.collabCommunityIds?.some((id) => joinedSet.has(id));
        if (!isMemberOfPrimary && !isMemberOfCollab) return;

        const isUpcoming = isEventUpcoming(event);
        const eventStartMs = parseEventDateTime(event.date, event.time)?.getTime();

        if (activeFeedTab === 'Events') {
          if (isUpcoming) {
            items.push({
              type: 'event',
              id: `event-${event.id}`,
              data: event,
              timestamp: eventStartMs || new Date(event.createdAt || event.date).getTime() || nowMs,
            });
          }
        } else if (activeFeedTab === 'Feed') {
          if (isUpcoming) {
            upcomingForFeed.push({ event, eventStartMs });
          } else if (
            isEventPast(event) &&
            Array.isArray(event.galleryImages) &&
            event.galleryImages.length > 0 &&
            eventStartMs &&
            nowMs - eventStartMs <= tenDaysMs
          ) {
            // Surface recent post-meetup photo drops cleanly instead of stale archived events
            items.push({
              type: 'photo_drop',
              id: `photos-${event.id}`,
              data: event,
              pinnedBoost: false,
              timestamp: eventStartMs + 3600 * 1000,
            });
          }
        }
      });

      if (activeFeedTab === 'Feed') {
        // Surface up to 6 soonest upcoming meetups in Feed (prioritising events happening within 7 days)
        upcomingForFeed
          .sort((a, b) => (a.eventStartMs || Number.MAX_SAFE_INTEGER) - (b.eventStartMs || Number.MAX_SAFE_INTEGER))
          .slice(0, 6)
          .forEach(({ event, eventStartMs }) => {
            const createdTs = new Date(event.createdAt || 0).getTime() || 0;
            const happensWithinWeek = eventStartMs && eventStartMs - nowMs <= sevenDaysMs;
            // Give meetups happening within 7 days a natural relevance timestamp so they stay near the top
            const sortTs = happensWithinWeek
              ? Math.max(createdTs, nowMs - Math.max(0, eventStartMs - nowMs) * 0.25)
              : Math.max(createdTs, nowMs - sevenDaysMs - (eventStartMs ? Math.max(0, eventStartMs - nowMs) * 0.1 : 0));
            items.push({
              type: 'event',
              id: `event-${event.id}`,
              data: event,
              pinnedBoost: false,
              timestamp: sortTs,
            });
          });
      }
    }

    // In the Events tab, sort upcoming events soonest-first; in Feed/Ideas, pinned first then newest/most relevant first.
    const sortedItems =
      activeFeedTab === 'Events'
        ? items.sort((a, b) => a.timestamp - b.timestamp)
        : items.sort((a, b) => {
            if (a.pinnedBoost && !b.pinnedBoost) return -1;
            if (!a.pinnedBoost && b.pinnedBoost) return 1;
            return b.timestamp - a.timestamp;
          });

    const seenFeedSponsorIds = new Set();
    const feedSponsors = [
      ...(sponsorshipAssignments || []).filter((a) => a.target_type === 'global' || a.target_type === 'region'),
      ...(sponsorshipAssignments || []).filter((a) => a.target_type === 'community' && joinedSet.has(a.target_id)),
    ]
      .map((a) => (sponsors || []).find((s) => s.id === a.sponsor_id))
      .filter((s) => {
        if (!s || s.status === 'cancelled' || seenFeedSponsorIds.has(s.id)) return false;
        seenFeedSponsorIds.add(s.id);
        return true;
      })
      .slice(0, 2);

    if (feedSponsors.length > 0 && activeFeedTab === 'Feed') {
      const insertOffsets = [1, 3];
      feedSponsors.forEach((sp, idx) => {
        const sponsoredPost = {
          type: 'sponsored_post',
          id: `sponsored-${sp.id}`,
          data: {
            text:
              sp.perk
                ? `${sp.perk}${sp.bio ? ` — ${sp.bio}` : ''}`
                : (sp.bio ||
                  sp.community_support_statement ||
                  'Discover curated real-world adventures and community experiences.'),
            media: sp.videoUrl || null,
            heroImage: sp.heroImage || sp.hero_image || '',
          },
          sponsor: sp,
          timestamp: nowMs,
        };
        const targetPos = insertOffsets[idx] ?? sortedItems.length;
        if (sortedItems.length >= targetPos) {
          sortedItems.splice(targetPos, 0, sponsoredPost);
        } else if (idx === 0 || sortedItems.length >= 2) {
          sortedItems.push(sponsoredPost);
        }
      });
    }

    return sortedItems;
  }, [feedPosts, events, polls, user?.joinedCommunities, user?.isAdmin, isUserBlocked, activeFeedTab, sponsors, sponsorshipAssignments]);

  // Show Getting Started screen for users with no communities
  if (!isLoading && user?.onboarded && joinedCommunities.length === 0) {
    return <GettingStarted />;
  }

  const greetingText =
    new Date().getHours() < 12
      ? 'Good morning'
      : new Date().getHours() < 18
        ? 'Good afternoon'
        : 'Good evening';

  return (
    <div
      className="view-home"
      style={{
        paddingBottom: '96px',
        background: 'var(--surface-canvas)',
        minHeight: '100dvh',
      }}
    >
      <AppHeader title="Home" />
      <PullToRefresh onRefresh={refreshData}>
        <div
          className="desktop-feed-layout"
          style={{ padding: '18px 20px 0' }}
        >
          {/* ================= LEFT / MAIN COLUMN ================= */}
          <div className="desktop-feed-main" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Editorial Greeting Header */}
            <header style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <h1
                style={{
                  fontFamily: 'var(--font-heading)',
                  fontSize: 'clamp(1.55rem, 4vw, 2rem)',
                  fontWeight: 700,
                  color: 'var(--ink-primary)',
                  margin: 0,
                  letterSpacing: '-0.02em',
                  lineHeight: 1.15,
                }}
              >
                {greetingText}, {user?.name?.split(' ')[0] || 'there'}
              </h1>
              <p
                style={{
                  color: 'var(--ink-secondary)',
                  fontSize: '0.92rem',
                  margin: 0,
                  lineHeight: 1.45,
                }}
              >
                {todayEvents.length > 0
                  ? `You have ${todayEvents.length} meetup${todayEvents.length > 1 ? 's' : ''} happening today.`
                  : recentPosts.length > 0
                    ? `${recentPosts.length} new update${recentPosts.length > 1 ? 's' : ''} in your communities.`
                    : "You're all caught up for today."}
              </p>
            </header>

            {/* Mobile-only Compact Leader / Admin Quick Actions Row (members use bottom nav) */}
            {(isLeader || isAdmin) && (
              <div className="mobile-only" style={{ marginTop: '-4px' }}>
                <div
                  style={{
                    display: 'flex',
                    gap: '8px',
                    overflowX: 'auto',
                    WebkitOverflowScrolling: 'touch',
                    paddingBottom: '2px',
                  }}
                >
                  {isLeader && (
                    <>
                      <button
                        onClick={() => router.push('/dashboard')}
                        className="btn btn-primary interactive-press"
                        style={{
                          flex: '0 0 auto',
                          padding: '9px 14px',
                          borderRadius: '10px',
                          fontSize: '0.82rem',
                          fontWeight: 700,
                          color: '#FFFFFF',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <LayoutDashboard size={15} /> Dashboard
                      </button>
                      <button
                        onClick={() => router.push('/dashboard?tab=events')}
                        className="interactive-press"
                        style={{
                          flex: '0 0 auto',
                          background: 'var(--surface-card)',
                          border: '1px solid var(--hairline-border-strong)',
                          padding: '9px 14px',
                          borderRadius: '10px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          color: 'var(--ink-primary)',
                          cursor: 'pointer',
                        }}
                      >
                        <Calendar size={15} color="var(--brand-accent)" /> Host Event
                      </button>
                      <button
                        onClick={() => router.push('/dashboard?tab=broadcast')}
                        className="interactive-press"
                        style={{
                          flex: '0 0 auto',
                          background: 'var(--surface-card)',
                          border: '1px solid var(--hairline-border-strong)',
                          padding: '9px 14px',
                          borderRadius: '10px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          color: 'var(--ink-primary)',
                          cursor: 'pointer',
                        }}
                      >
                        <Megaphone size={15} color="var(--brand-accent)" /> Broadcast
                      </button>
                    </>
                  )}
                  {isAdmin && (
                    <button
                      onClick={() => router.push('/admin')}
                      className="interactive-press"
                      style={{
                        flex: '0 0 auto',
                        background: 'var(--surface-card)',
                        border: '1px solid var(--hairline-border-strong)',
                        padding: '9px 14px',
                        borderRadius: '10px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        color: 'var(--ink-primary)',
                        cursor: 'pointer',
                      }}
                    >
                      <Shield size={15} color="var(--brand-accent)" /> Admin
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Live "Up Next" Concierge Card (Airbnb Trips-style day-of directions, weather alerts, 1-tap ETA & post-session sponsor perk) */}
            {myNextMeetup ? (() => {
              const isTodayMeetup = isEventToday(myNextMeetup);
              const eventDt = parseEventDateTime(myNextMeetup.date, myNextMeetup.time);
              const hoursUntil = eventDt ? (eventDt.getTime() - Date.now()) / (1000 * 60 * 60) : 999;
              const isWithin48h = isTodayMeetup || (hoursUntil >= -3 && hoursUntil <= 48);
              const badge = formatBadgeDate(myNextMeetup.date, myNextMeetup.time);
              const hostComm = (communities || []).find((c) => c.id === myNextMeetup.communityId);
              const extras = parseEventExtras(myNextMeetup.description);
              const w3wUrl = extras.w3w ? getWhat3WordsUrl(extras.w3w) : '';
              const coords = parseLocationCoords(myNextMeetup.location);
              const mapsUrl = coords
                ? `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`
                : myNextMeetup.location
                  ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(cleanLocationName(myNextMeetup.location) + ', UK')}`
                  : null;
              const nextRsvps = (eventRsvps?.[myNextMeetup.id] || []).filter((r) => r.status === 'going' || r.status === 'checked_in');
              const firstTimersComing = nextRsvps.filter((r) =>
                isCommunityFirstTimer(r.userId || r.user_id, myNextMeetup.communityId, myNextMeetup.id, events, eventRsvps)
              ).length;
              const commSponsorAssign = (sponsorshipAssignments || []).find(
                (a) => a.target_type === 'community' && a.target_id === myNextMeetup.communityId
              );
              const commSponsor = commSponsorAssign
                ? (sponsors || []).find((s) => s.id === commSponsorAssign.sponsor_id)
                : null;

              const handleQuickEtaPing = async (etaText) => {
                if (!user?.id || !addEventComment || sendingConciergeEta) return;
                setSendingConciergeEta(true);
                try {
                  await addEventComment(myNextMeetup.id, formatArrivalBeaconComment(etaText));
                  toast.success('Arrival Note Shared ✓', `The host & attendees can now see "${etaText}".`);
                } catch (err) {
                  toast.error('Could not send ETA', err?.message || 'Please try again.');
                } finally {
                  setSendingConciergeEta(false);
                }
              };

              return (
                <div
                  onClick={() => router.push(getEventPath(myNextMeetup, events))}
                  className="interactive-press"
                  style={{
                    background: 'var(--surface-card)',
                    border: isTodayMeetup
                      ? '1.5px solid rgba(22, 163, 74, 0.55)'
                      : '1.5px solid rgba(235, 87, 56, 0.35)',
                    borderRadius: '18px',
                    padding: '15px 16px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }}
                >
                  {/* Live Weather / Venue Swap Alert inside Concierge Card */}
                  {extras.venueAlert && (
                    <div style={{ padding: '9px 12px', borderRadius: '11px', background: 'rgba(245, 158, 11, 0.14)', border: '1px solid rgba(245, 158, 11, 0.45)', fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-primary)', lineHeight: 1.4 }}>
                      ⚠️ <strong style={{ color: '#d97706' }}>Live Update:</strong> {extras.venueAlert}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div
                      style={{
                        width: '50px',
                        height: '54px',
                        borderRadius: '12px',
                        background: isTodayMeetup ? 'rgba(22, 163, 74, 0.14)' : 'var(--brand-accent-soft)',
                        border: isTodayMeetup
                          ? '1px solid rgba(22, 163, 74, 0.35)'
                          : '1px solid rgba(235, 87, 56, 0.25)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <span style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--ink-primary)', lineHeight: 1 }}>
                        {badge.day}
                      </span>
                      <span style={{ fontSize: '0.62rem', fontWeight: 800, color: isTodayMeetup ? '#16a34a' : 'var(--brand-accent)', marginTop: '2px' }}>
                        {badge.month}
                      </span>
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          letterSpacing: '0.06em',
                          color: isTodayMeetup ? '#16a34a' : 'var(--brand-accent)',
                          marginBottom: '2px',
                        }}
                      >
                        {isTodayMeetup
                          ? '● Happening Today · Live Event Concierge'
                          : isWithin48h
                            ? '⏰ Up Next · Starting Soon'
                            : 'Your Next Meetup'}
                      </div>
                      <div
                        style={{
                          fontFamily: 'var(--font-heading)',
                          fontWeight: 700,
                          fontSize: '1.02rem',
                          color: 'var(--ink-primary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {myNextMeetup.title}
                      </div>
                      <div
                        style={{
                          fontSize: '0.76rem',
                          color: 'var(--ink-secondary)',
                          display: 'flex',
                          gap: '8px 12px',
                          flexWrap: 'wrap',
                          marginTop: '3px',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={12} /> {formatReadableEventDate(myNextMeetup.date, myNextMeetup.time)} · {myNextMeetup.time || 'TBC'}
                        </span>
                        {myNextMeetup.location && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <MapPin size={12} /> {cleanLocationName(myNextMeetup.location)}
                          </span>
                        )}
                        {nextRsvps.length > 0 && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--ink-muted)' }}>
                            <Users size={12} /> {nextRsvps.length} going{firstTimersComing > 0 ? ` · ${firstTimersComing} first-timer${firstTimersComing === 1 ? '' : 's'}` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    <ArrowRight size={17} color={isTodayMeetup ? '#16a34a' : 'var(--brand-accent)'} style={{ flexShrink: 0 }} />
                  </div>

                  {/* Direct 1-tap Concierge Actions (within 48h / Event Day) */}
                  {isWithin48h && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '7px',
                        borderTop: '1px solid var(--hairline-border)',
                        paddingTop: '10px',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => router.push(getEventPath(myNextMeetup, events))}
                        className="interactive-press"
                        style={{
                          flex: '1 1 120px',
                          padding: '8px 11px',
                          borderRadius: '10px',
                          background: isTodayMeetup ? 'rgba(22, 163, 74, 0.16)' : 'var(--brand-accent-soft)',
                          border: isTodayMeetup ? '1px solid rgba(22, 163, 74, 0.4)' : '1px solid rgba(235, 87, 56, 0.35)',
                          color: isTodayMeetup ? '#16a34a' : 'var(--brand-accent)',
                          fontSize: '0.78rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '5px',
                        }}
                      >
                        <Navigation size={13} /> {isTodayMeetup ? 'Check In / Pass' : 'Event Pass'}
                      </button>
                      {(w3wUrl || mapsUrl) && (
                        <a
                          href={w3wUrl || mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="interactive-press"
                          style={{
                            flex: '1 1 115px',
                            padding: '8px 11px',
                            borderRadius: '10px',
                            background: 'var(--surface-elevated)',
                            border: '1px solid var(--hairline-border-strong)',
                            color: 'var(--ink-primary)',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px',
                          }}
                        >
                          <MapPin size={13} color={w3wUrl ? '#E11F26' : 'var(--brand-accent)'} />{' '}
                          {w3wUrl ? `what3words · ///${extras.w3w}` : 'Directions'}
                        </a>
                      )}
                      {isTodayMeetup && user?.id && (
                        <button
                          type="button"
                          disabled={sendingConciergeEta}
                          onClick={() => handleQuickEtaPing('On my way — ~5 mins away! 👋')}
                          className="interactive-press"
                          style={{
                            flex: '1 1 115px',
                            padding: '8px 11px',
                            borderRadius: '10px',
                            background: 'var(--surface-elevated)',
                            border: '1px solid var(--hairline-border-strong)',
                            color: 'var(--ink-secondary)',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {sendingConciergeEta ? 'Sending...' : '👋 5 Mins Away'}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Post-Session Local Sponsor Perk (Expedia-style contextual local bundle) */}
                  {commSponsor && (commSponsor.perk || commSponsor.offer) && (
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        router.push(`/sponsors/${commSponsor.id}`);
                      }}
                      style={{
                        padding: '9px 12px',
                        borderRadius: '11px',
                        background: 'rgba(245, 158, 11, 0.09)',
                        border: '1px solid rgba(245, 158, 11, 0.28)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        fontSize: '0.76rem',
                      }}
                    >
                      <span style={{ color: 'var(--ink-primary)', lineHeight: 1.35 }}>
                        <strong style={{ color: '#d97706' }}>★ Post-session perk:</strong> {commSponsor.perk || commSponsor.offer} at <strong>{commSponsor.name}</strong>
                      </span>
                      <span style={{ color: '#d97706', fontWeight: 800, whiteSpace: 'nowrap' }}>Show pass →</span>
                    </div>
                  )}
                </div>
              );
            })() : upcomingSidebarEvents.length > 0 ? (
              <div
                style={{
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border)',
                  borderRadius: '16px',
                  padding: '14px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--ink-primary)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Sparkles size={14} color="var(--brand-accent)" /> Nothing booked yet? What’s on near you
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push('/events')}
                    style={{ background: 'none', border: 'none', color: 'var(--brand-accent)', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                  >
                    Browse all →
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {upcomingSidebarEvents.slice(0, 2).map((ev) => {
                    const badge = formatBadgeDate(ev.date, ev.time);
                    const hostComm = (communities || []).find((c) => c.id === ev.communityId);
                    return (
                      <div
                        key={ev.id}
                        onClick={() => router.push(getEventPath(ev, events))}
                        className="interactive-press"
                        style={{
                          padding: '10px 12px',
                          borderRadius: '12px',
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ width: '42px', height: '44px', borderRadius: '10px', background: 'var(--brand-accent-soft)', border: '1px solid rgba(235, 87, 56, 0.25)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <span style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--ink-primary)', lineHeight: 1 }}>{badge.day}</span>
                          <span style={{ fontSize: '0.58rem', fontWeight: 800, color: 'var(--brand-accent)', marginTop: '2px' }}>{badge.month}</span>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--ink-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {ev.title}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {ev.time || 'TBC'}{hostComm?.name ? ` · ${hostComm.name}` : ''}
                          </div>
                        </div>
                        <ArrowRight size={15} color="var(--brand-accent)" style={{ flexShrink: 0 }} />
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Saved & Coming Up — Gentle Airbnb-style Wishlist Nudge */}
            {(() => {
              const savedSet = new Set(savedItems || []);
              if (savedSet.size === 0) return null;
              const myRsvpIds = new Set(
                Object.entries(eventRsvps || {})
                  .filter(([, list]) => (list || []).some((r) => (r.userId || r.user_id) === user?.id && r.status !== 'declined'))
                  .map(([eid]) => eid)
              );
              const savedSoon = (events || [])
                .filter((e) => {
                  if (!isEventUpcoming(e) || e.status === 'cancelled' || e.status === 'proposed') return false;
                  if (myRsvpIds.has(e.id)) return false;
                  return savedSet.has(e.id) || savedSet.has(e.communityId);
                })
                .sort((a, b) => (parseEventDateTime(a.date, a.time) || 0) - (parseEventDateTime(b.date, b.time) || 0))
                .slice(0, 2);
              if (savedSoon.length === 0) return null;
              return (
                <div
                  style={{
                    background: 'var(--surface-card)',
                    border: '1px solid rgba(220, 38, 38, 0.24)',
                    borderRadius: '16px',
                    padding: '13px 15px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '9px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--ink-primary)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Heart size={14} weight="fill" color="#dc2626" /> Saved &amp; Coming Up
                    </div>
                    <button
                      type="button"
                      onClick={() => router.push('/events?tab=Saved')}
                      style={{ background: 'none', border: 'none', color: 'var(--brand-accent)', fontSize: '0.73rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                    >
                      View shortlist →
                    </button>
                  </div>
                  {savedSoon.map((ev) => {
                    const hostComm = (communities || []).find((c) => c.id === ev.communityId);
                    const rsvps = (eventRsvps?.[ev.id] || []).filter((r) => r.status === 'going' || r.status === 'checked_in');
                    const ftCount = rsvps.filter((r) =>
                      isCommunityFirstTimer(r.userId || r.user_id, ev.communityId, ev.id, events, eventRsvps)
                    ).length;
                    return (
                      <div
                        key={ev.id}
                        onClick={() => router.push(getEventPath(ev, events))}
                        className="interactive-press"
                        style={{
                          padding: '9px 11px',
                          borderRadius: '11px',
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {ev.title}
                          </div>
                          <div style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                            {formatReadableEventDate(ev.date, ev.time)} · {ev.time || 'TBC'}
                            {hostComm?.name ? ` · ${hostComm.name}` : ''}
                            {ftCount > 0 ? ` · ${ftCount} first-timer${ftCount === 1 ? '' : 's'} going` : ''}
                          </div>
                        </div>
                        <span style={{ fontSize: '0.73rem', fontWeight: 800, color: 'var(--brand-accent)', whiteSpace: 'nowrap' }}>
                          Details →
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {/* PWA Install Banner */}
            {installPrompt && showInstallBanner && (
              <div
                style={{
                  padding: '14px 16px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  borderRadius: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <img
                  src="/logo.png"
                  alt="More Community"
                  style={{ width: '36px', height: '36px', borderRadius: '10px', flexShrink: 0 }}
                  className="theme-invert"
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink-primary)' }}>
                    Install More Community
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                    Add to your home screen for quick access
                  </div>
                </div>
                <button
                  onClick={async () => {
                    installPrompt.prompt();
                    const result = await installPrompt.userChoice;
                    if (result.outcome === 'accepted') {
                      setShowInstallBanner(false);
                      localStorage.setItem('pwa-dismissed', 'true');
                    }
                  }}
                  className="btn btn-primary interactive-press"
                  style={{
                    padding: '8px 14px',
                    borderRadius: '8px',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: '#FFFFFF',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Install
                </button>
                <button
                  onClick={() => {
                    setShowInstallBanner(false);
                    localStorage.setItem('pwa-dismissed', 'true');
                  }}
                  aria-label="Dismiss install banner"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--ink-muted)',
                    cursor: 'pointer',
                    padding: '4px',
                    fontSize: '1.15rem',
                    lineHeight: 1,
                  }}
                >
                  ×
                </button>
              </div>
            )}

            {/* iOS Install Guide Banner */}
            {showIOSInstallBanner && (
              <div
                style={{
                  padding: '14px 16px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  borderRadius: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <img
                  src="/logo.png"
                  alt="More Community"
                  style={{ width: '36px', height: '36px', borderRadius: '10px', flexShrink: 0 }}
                  className="theme-invert"
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink-primary)' }}>
                    Install More Community on iOS
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                    Tap <strong>Share</strong> (square with arrow up) then{' '}
                    <strong>Add to Home Screen</strong>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowIOSInstallBanner(false);
                    localStorage.setItem('ios-pwa-dismissed', 'true');
                  }}
                  aria-label="Dismiss iOS install banner"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--ink-muted)',
                    cursor: 'pointer',
                    padding: '4px',
                    fontSize: '1.15rem',
                    lineHeight: 1,
                  }}
                >
                  ×
                </button>
              </div>
            )}

            {/* Your Communities — Clean Single-Row Horizontal Strip */}
            {joinedCommunities.length > 0 && (
              <section aria-label="Your communities">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '10px',
                  }}
                >
                  <h2
                    style={{
                      fontFamily: 'var(--font-body)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.07em',
                      color: 'var(--ink-muted)',
                      margin: 0,
                    }}
                  >
                    Your Communities ({joinedCommunities.length})
                  </h2>
                  <button
                    onClick={() => router.push('/discover')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--teal-300)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: 0,
                    }}
                  >
                    Discover more <ArrowRight size={13} />
                  </button>
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: '12px',
                    overflowX: 'auto',
                    WebkitOverflowScrolling: 'touch',
                    paddingBottom: '4px',
                  }}
                >
                  {joinedCommunities.map((community) => {
                    const isPendingChapter = community.chapterApprovalStatus === 'pending';
                    return (
                      <div
                        key={community.id}
                        onClick={() =>
                          router.push(`/community/${getCommunitySlug(community, communities)}`)
                        }
                        className="interactive-press"
                        style={{
                          flex: '0 0 184px',
                          borderRadius: '14px',
                          overflow: 'hidden',
                          cursor: 'pointer',
                          background: 'var(--surface-card)',
                          border: '1px solid var(--hairline-border)',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        <div
                          style={{
                            width: '100%',
                            aspectRatio: '16 / 9',
                            background: `var(--surface-elevated) url("${community.cover_image || community.image || ''}") center center/cover no-repeat`,
                            position: 'relative',
                          }}
                        >
                          {isPendingChapter && (
                            <span
                              style={{
                                position: 'absolute',
                                top: '8px',
                                left: '8px',
                                background: '#B45309',
                                color: '#FFFFFF',
                                fontSize: '0.62rem',
                                fontWeight: 700,
                                padding: '3px 7px',
                                borderRadius: '6px',
                                letterSpacing: '0.03em',
                                textTransform: 'uppercase',
                              }}
                            >
                              Pending Sign-Off
                            </span>
                          )}
                        </div>
                        <div style={{ padding: '10px 12px', flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div
                            style={{
                              fontFamily: 'var(--font-heading)',
                              fontWeight: 700,
                              fontSize: '0.88rem',
                              color: 'var(--ink-primary)',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                              lineHeight: 1.25,
                            }}
                          >
                            {community.name}
                          </div>
                          <div
                            style={{
                              fontSize: '0.72rem',
                              color: 'var(--ink-muted)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              marginTop: 'auto',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            <MapPin size={11} style={{ flexShrink: 0 }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {getCommunityLocation(community)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Segmented Feed Control */}
            <div style={{ borderTop: '1px solid var(--hairline-border)', paddingTop: '16px' }}>
              <div className="segmented-control" role="tablist" aria-label="Home feed views">
                {[
                  { id: 'Feed', label: 'Feed' },
                  { id: 'Events', label: upcomingCommunityEventsCount > 0 ? `Events (${upcomingCommunityEventsCount})` : 'Events' },
                  { id: 'Ideas', label: 'Club Ideas' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeFeedTab === tab.id}
                    onClick={() => setActiveFeedTab(tab.id)}
                    className={activeFeedTab === tab.id ? 'active' : ''}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Lightweight Share-an-Update Composer on Home Feed */}
            {activeFeedTab === 'Feed' && user?.id && joinedCommunities.length > 0 && (
              <div
                style={{
                  background: 'var(--surface-card)',
                  border: composerExpanded
                    ? '1px solid rgba(235, 87, 56, 0.35)'
                    : '1px solid var(--hairline-border)',
                  borderRadius: '16px',
                  padding: '13px 15px',
                  transition: 'border-color 0.2s ease',
                }}
              >
                {!composerExpanded ? (
                  <button
                    type="button"
                    onClick={() => setComposerExpanded(true)}
                    style={{
                      width: '100%',
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '11px',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <img
                      src={resolveUserAvatar(user)}
                      alt={user?.name || 'You'}
                      style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                    />
                    <span
                      style={{
                        flex: 1,
                        padding: '9px 14px',
                        borderRadius: '999px',
                        background: 'var(--surface-elevated)',
                        border: '1px solid var(--hairline-border)',
                        color: 'var(--ink-muted)',
                        fontSize: '0.86rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Share a photo, update, or question with a club…
                    </span>
                    <span
                      style={{
                        padding: '7px 12px',
                        borderRadius: '999px',
                        background: 'var(--brand-accent-soft)',
                        color: 'var(--brand-accent)',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      Post
                    </span>
                  </button>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <img
                          src={resolveUserAvatar(user)}
                          alt={user?.name || 'You'}
                          style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover' }}
                        />
                        <label style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                          Post to:
                        </label>
                        <select
                          aria-label="Choose community to post to"
                          value={activeComposerCommunityId}
                          onChange={(e) => {
                            setComposerCommunityId(e.target.value);
                            setComposerAnnouncement(false);
                            setComposerPinned(false);
                          }}
                          style={{
                            background: 'var(--surface-elevated)',
                            color: 'var(--ink-primary)',
                            border: '1px solid var(--hairline-border-strong)',
                            borderRadius: '999px',
                            padding: '5px 12px',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            maxWidth: '220px',
                          }}
                        >
                          {joinedCommunities.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setComposerExpanded(false);
                          setComposerText('');
                          setComposerMediaFiles([]);
                          setComposerAnnouncement(false);
                          setComposerPinned(false);
                        }}
                        aria-label="Close post composer"
                        style={{ background: 'none', border: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: '4px' }}
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <textarea
                      autoFocus
                      placeholder="Share a meetup photo, local tip, or question with your club..."
                      value={composerText}
                      onChange={(e) => setComposerText(e.target.value)}
                      rows={3}
                      style={{
                        width: '100%',
                        background: 'var(--surface-elevated)',
                        border: '1px solid var(--hairline-border)',
                        borderRadius: '12px',
                        padding: '10px 12px',
                        color: 'var(--ink-primary)',
                        fontFamily: 'inherit',
                        fontSize: '0.9rem',
                        lineHeight: 1.5,
                        resize: 'vertical',
                        boxSizing: 'border-box',
                      }}
                    />

                    {composerMediaFiles.length > 0 && (
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {composerMediaFiles.map((file, idx) => (
                          <div key={`${file.name}-${idx}`} style={{ position: 'relative' }}>
                            {file.type.startsWith('video/') ? (
                              <video
                                src={URL.createObjectURL(file)}
                                muted
                                playsInline
                                style={{ width: '68px', height: '68px', borderRadius: '10px', objectFit: 'cover', background: '#000' }}
                              />
                            ) : (
                              <img
                                src={URL.createObjectURL(file)}
                                alt={`Attachment ${idx + 1}`}
                                style={{ width: '68px', height: '68px', borderRadius: '10px', objectFit: 'cover' }}
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => setComposerMediaFiles((prev) => prev.filter((_, i) => i !== idx))}
                              aria-label="Remove attachment"
                              style={{
                                position: 'absolute',
                                top: '-6px',
                                right: '-6px',
                                width: '20px',
                                height: '20px',
                                borderRadius: '50%',
                                background: 'var(--surface-card)',
                                border: '1px solid var(--hairline-border-strong)',
                                color: 'var(--ink-primary)',
                                cursor: 'pointer',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <label
                          className="interactive-press"
                          style={{
                            cursor: 'pointer',
                            padding: '6px 11px',
                            borderRadius: '999px',
                            background: 'var(--surface-elevated)',
                            border: '1px solid var(--hairline-border)',
                            color: 'var(--ink-secondary)',
                            fontSize: '0.78rem',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <input
                            type="file"
                            accept="image/*,video/*"
                            multiple
                            style={{ display: 'none' }}
                            onChange={(e) => {
                              const picked = Array.from(e.target.files || []);
                              if (picked.length > 0) {
                                setComposerMediaFiles((prev) => [...prev, ...picked].slice(0, 6));
                              }
                              e.target.value = '';
                            }}
                          />
                          <ImageIcon size={14} /> {composerMediaFiles.length > 0 ? `Media (${composerMediaFiles.length})` : 'Photo / Video'}
                        </label>

                        {canAnnounceInSelectedClub && (
                          <>
                            <button
                              type="button"
                              onClick={() => setComposerAnnouncement((v) => !v)}
                              className="interactive-press"
                              style={{
                                padding: '6px 11px',
                                borderRadius: '999px',
                                background: composerAnnouncement ? 'rgba(245, 158, 11, 0.14)' : 'var(--surface-elevated)',
                                border: composerAnnouncement ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid var(--hairline-border)',
                                color: composerAnnouncement ? '#d97706' : 'var(--ink-secondary)',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                              }}
                            >
                              <Megaphone size={13} /> Announcement
                            </button>
                            {composerAnnouncement && (
                              <button
                                type="button"
                                onClick={() => setComposerPinned((v) => !v)}
                                className="interactive-press"
                                style={{
                                  padding: '6px 11px',
                                  borderRadius: '999px',
                                  background: composerPinned ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                                  border: composerPinned ? '1px solid rgba(235, 87, 56, 0.35)' : '1px solid var(--hairline-border)',
                                  color: composerPinned ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                                  fontSize: '0.78rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                }}
                              >
                                <MapPin size={13} style={{ transform: 'rotate(45deg)' }} /> Pin to top
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isPublishingComposer || (!composerText.trim() && composerMediaFiles.length === 0)}
                        onClick={handlePublishHomePost}
                        className="btn btn-primary interactive-press"
                        style={{
                          padding: '8px 18px',
                          borderRadius: '999px',
                          fontSize: '0.82rem',
                          fontWeight: 700,
                          color: '#FFFFFF',
                          opacity: isPublishingComposer || (!composerText.trim() && composerMediaFiles.length === 0) ? 0.55 : 1,
                        }}
                      >
                        {isPublishingComposer ? 'Posting…' : 'Post'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Club Ideas Pitch & Suggestion Banner */}
            {activeFeedTab === 'Ideas' && (
              <div
                style={{
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  borderRadius: '16px',
                  padding: '16px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                }}
              >
                <div style={{ minWidth: '210px', flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                    <Lightbulb size={18} color="var(--brand-accent)" />
                    <span
                      style={{
                        fontFamily: 'var(--font-heading)',
                        fontWeight: 700,
                        color: 'var(--ink-primary)',
                        fontSize: '1rem',
                      }}
                    >
                      Club Meetup Ideas
                    </span>
                    <InfoExplainer explainerKey="member_ideas" size={14} />
                  </div>
                  <p
                    style={{
                      margin: 0,
                      fontSize: '0.82rem',
                      color: 'var(--ink-secondary)',
                      lineHeight: 1.45,
                    }}
                  >
                    Suggest a walk, workshop, or social for a club you&apos;re already in. Members upvote
                    favourites, and leaders turn popular ideas into real meetups.
                  </p>
                </div>
                <button
                  onClick={() => setShowIdeaModal(true)}
                  className="btn btn-primary interactive-press"
                  style={{
                    padding: '10px 16px',
                    borderRadius: '10px',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    color: '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Plus size={16} /> Suggest an Idea
                </button>
              </div>
            )}

            {/* Main Stream */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {isLoading ? (
                <SkeletonList count={4} Component={SkeletonCard} />
              ) : feedItems.length > 0 ? (
                feedItems.map((item) => {
                  /* ---- SPONSORED POST ---- */
                  if (item.type === 'sponsored_post') {
                    const post = item.data;
                    const sponsor = item.sponsor;
                    return (
                      <article
                        key={item.id}
                        style={{
                          background: 'var(--surface-card)',
                          border: '1px solid rgba(217, 119, 6, 0.35)',
                          borderRadius: '16px',
                          overflow: 'hidden',
                          position: 'relative',
                        }}
                      >
                        <div
                          style={{
                            position: 'absolute',
                            top: '14px',
                            right: '14px',
                          background: 'rgba(20, 20, 20, 0.78)',
                          backdropFilter: 'blur(8px)',
                          border: '1px solid rgba(255,255,255,0.16)',
                          color: '#FFFFFF',
                          padding: '4px 10px',
                          borderRadius: '99px',
                          fontSize: '0.66rem',
                          fontWeight: 700,
                          letterSpacing: '0.04em',
                          textTransform: 'uppercase',
                          zIndex: 10,
                        }}
                      >
                        Partner · Ad
                      </div>
                      <div style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '12px', paddingRight: '130px' }}>
                        <img
                          src={sponsor.logo}
                          alt={sponsor.name}
                          loading="lazy"
                          style={{
                            width: '46px',
                            height: '46px',
                            borderRadius: '12px',
                            objectFit: 'contain',
                            background: '#FFFFFF',
                            cursor: 'pointer',
                            border: '1px solid var(--hairline-border)',
                            padding: String(sponsor.logo || '').endsWith('.svg') ? '0' : '4px',
                            flexShrink: 0,
                          }}
                          onClick={() => {
                            const externalUrl = sponsor.ctaUrl || sponsor.cta_url || sponsor.url || '';
                            const isDirect = sponsor.tier === 'Advertiser' && /^https?:\/\//i.test(externalUrl);
                            fetch('/api/public/sponsor-track', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              keepalive: true,
                              body: JSON.stringify({ sponsorId: sponsor.id, eventType: isDirect ? 'website_click' : 'profile_view', sourcePath: '/app' }),
                            }).catch(() => {});
                            if (isDirect) window.open(externalUrl, '_blank', 'noopener,noreferrer');
                            else router.push(`/sponsors/${sponsor.id}`);
                          }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontFamily: 'var(--font-heading)',
                              fontWeight: 700,
                              color: 'var(--ink-primary)',
                              fontSize: '1rem',
                              cursor: 'pointer',
                            }}
                            onClick={() => {
                              const externalUrl = sponsor.ctaUrl || sponsor.cta_url || sponsor.url || '';
                              const isDirect = sponsor.tier === 'Advertiser' && /^https?:\/\//i.test(externalUrl);
                              fetch('/api/public/sponsor-track', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                keepalive: true,
                                body: JSON.stringify({ sponsorId: sponsor.id, eventType: isDirect ? 'website_click' : 'profile_view', sourcePath: '/app' }),
                              }).catch(() => {});
                              if (isDirect) window.open(externalUrl, '_blank', 'noopener,noreferrer');
                              else router.push(`/sponsors/${sponsor.id}`);
                            }}
                          >
                            {sponsor.name}
                          </div>
                          <div style={{ fontSize: '0.8rem', color: sponsor.tagline ? '#d97706' : 'var(--ink-muted)', fontWeight: sponsor.tagline ? 600 : 400, lineHeight: 1.3 }}>
                            {sponsor.tagline || 'Supporting local communities'}
                          </div>
                        </div>
                      </div>
                      {post.media ? (
                        <div style={{ width: '100%', background: '#000000', position: 'relative' }}>
                          <video
                            src={post.media}
                            controls
                            autoPlay
                            muted
                            loop
                            playsInline
                            style={{ width: '100%', maxHeight: '400px', objectFit: 'cover', display: 'block' }}
                          />
                        </div>
                      ) : post.heroImage ? (
                        <div
                          onClick={() => {
                            const externalUrl = sponsor.ctaUrl || sponsor.cta_url || sponsor.url || '';
                            const isDirect = sponsor.tier === 'Advertiser' && /^https?:\/\//i.test(externalUrl);
                            fetch('/api/public/sponsor-track', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              keepalive: true,
                              body: JSON.stringify({ sponsorId: sponsor.id, eventType: isDirect ? 'website_click' : 'profile_view', sourcePath: '/app' }),
                            }).catch(() => {});
                            if (isDirect) window.open(externalUrl, '_blank', 'noopener,noreferrer');
                            else router.push(`/sponsors/${sponsor.id}`);
                          }}
                          style={{ width: '100%', aspectRatio: '16 / 9', overflow: 'hidden', cursor: 'pointer', background: 'var(--surface-elevated)' }}
                        >
                          <img
                            src={post.heroImage}
                            alt={sponsor.name}
                            loading="lazy"
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                          />
                        </div>
                      ) : null}
                      <div
                        style={{
                          padding: '14px 16px',
                          color: 'var(--ink-secondary)',
                          fontSize: '0.92rem',
                          lineHeight: 1.55,
                        }}
                      >
                        {post.text}
                      </div>
                      <div
                        style={{
                          padding: '14px 16px',
                          borderTop: '1px solid var(--hairline-border)',
                        }}
                      >
                        <button
                          onClick={() => {
                            const externalUrl = sponsor.ctaUrl || sponsor.cta_url || sponsor.url || '';
                            const isDirect = sponsor.tier === 'Advertiser' && /^https?:\/\//i.test(externalUrl);
                            fetch('/api/public/sponsor-track', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              keepalive: true,
                              body: JSON.stringify({ sponsorId: sponsor.id, eventType: isDirect ? 'website_click' : 'profile_view', sourcePath: '/app' }),
                            }).catch(() => {});
                            if (isDirect) window.open(externalUrl, '_blank', 'noopener,noreferrer');
                            else router.push(`/sponsors/${sponsor.id}`);
                          }}
                          className="interactive-press"
                          style={{
                            background: 'var(--brand-accent)',
                            color: '#FFFFFF',
                            border: 'none',
                            padding: '10px 18px',
                            borderRadius: '10px',
                            fontSize: '0.86rem',
                            width: '100%',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {sponsor.ctaText || sponsor.cta_text || `Learn More About ${sponsor.name}`}
                        </button>
                      </div>
                    </article>
                    );
                  }

                  /* ---- ACTIVE COMMUNITY POLL ---- */
                  if (item.type === 'poll') {
                    const poll = item.data;
                    const comm = communities?.find((c) => c.id === poll.community_id);
                    const commSlug = comm ? getCommunitySlug(comm, communities) : poll.community_id;
                    const votes = pollVotes?.[poll.id] || [];
                    const totalVotes = votes.length;
                    const myVote = user?.id ? votes.find((v) => v.user_id === user.id) : null;
                    const opts = Array.isArray(poll.options) ? poll.options : [];

                    return (
                      <article
                        key={item.id}
                        style={{
                          background: 'var(--surface-card)',
                          border: '1.5px solid rgba(58, 142, 118, 0.36)',
                          borderRadius: '16px',
                          padding: '16px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => comm?.id && router.push(`/community/${commSlug}?tab=feed`)}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              letterSpacing: '0.06em',
                              color: 'var(--brand-secondary)',
                            }}
                          >
                            <ChartBar size={14} /> Club Poll · {comm?.name || 'Community'}
                          </button>
                          <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--ink-muted)' }}>
                            {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
                          </span>
                        </div>

                        <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: '1.05rem', color: 'var(--ink-primary)', marginBottom: '12px', lineHeight: 1.35 }}>
                          {poll.question}
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {opts.map((opt, idx) => {
                            const optVotes = votes.filter((v) => Number(v.option_index) === idx).length;
                            const pct = totalVotes > 0 ? Math.round((optVotes / totalVotes) * 100) : 0;
                            const isMyPick = myVote && Number(myVote.option_index) === idx;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={async () => {
                                  if (!user?.id) {
                                    router.push('/login?redirect=/app');
                                    return;
                                  }
                                  try {
                                    await votePoll?.(poll.id, idx);
                                    toast.success('Vote recorded!', `You voted for "${opt}".`);
                                  } catch (err) {
                                    toast.error('Vote failed', err?.message || 'Please try again.');
                                  }
                                }}
                                className="interactive-press"
                                style={{
                                  position: 'relative',
                                  overflow: 'hidden',
                                  width: '100%',
                                  textAlign: 'left',
                                  padding: '10px 14px',
                                  borderRadius: '11px',
                                  border: isMyPick ? '1.5px solid var(--brand-secondary)' : '1px solid var(--hairline-border-strong)',
                                  background: 'var(--surface-elevated)',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '10px',
                                }}
                              >
                                <div
                                  style={{
                                    position: 'absolute',
                                    inset: 0,
                                    width: `${pct}%`,
                                    background: isMyPick ? 'rgba(58, 142, 118, 0.22)' : 'rgba(58, 142, 118, 0.08)',
                                    transition: 'width 0.3s ease',
                                    pointerEvents: 'none',
                                  }}
                                />
                                <span style={{ position: 'relative', zIndex: 1, fontSize: '0.88rem', fontWeight: isMyPick ? 700 : 600, color: 'var(--ink-primary)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                  {isMyPick && <Check size={14} color="var(--brand-secondary)" weight="bold" />}
                                  {opt}
                                </span>
                                {totalVotes > 0 && (
                                  <span style={{ position: 'relative', zIndex: 1, fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                                    {pct}%
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </article>
                    );
                  }

                  /* ---- RECENT MEETUP PHOTO DROP ---- */
                  if (item.type === 'photo_drop') {
                    const ev = item.data;
                    const comm = communities?.find((c) => c.id === ev.communityId);
                    const photos = Array.isArray(ev.galleryImages) ? ev.galleryImages : [];
                    return (
                      <article
                        key={item.id}
                        onClick={() => router.push(`${getEventPath(ev, events)}#event-memories-gallery`)}
                        className="interactive-press"
                        style={{
                          background: 'var(--surface-card)',
                          border: '1px solid var(--hairline-border)',
                          borderRadius: '16px',
                          padding: '15px 16px',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '10px', flexWrap: 'wrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--brand-accent)' }}>
                            <Camera size={14} /> {photos.length} New {photos.length === 1 ? 'Photo' : 'Photos'} · {comm?.name || 'Community'}
                          </div>
                          <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                            {formatReadableEventDate(ev.date, ev.time)}
                          </span>
                        </div>
                        <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: '1.02rem', color: 'var(--ink-primary)', marginBottom: '10px' }}>
                          Moments from {ev.title}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(photos.length, 4)}, minmax(0, 1fr))`, gap: '6px', borderRadius: '12px', overflow: 'hidden' }}>
                          {photos.slice(0, 4).map((mUrl, mIdx) => (
                            <div key={mIdx} style={{ position: 'relative', aspectRatio: '1 / 1', background: 'var(--surface-elevated)', overflow: 'hidden', borderRadius: '8px' }}>
                              {isVideoMediaUrl(mUrl) ? (
                                <video src={mUrl} muted playsInline preload="metadata" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                              ) : (
                                <img src={mUrl} alt={`${ev.title} photo ${mIdx + 1}`} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                              )}
                              {mIdx === 3 && photos.length > 4 && (
                                <div style={{ position: 'absolute', inset: 0, background: 'rgba(18,18,18,0.62)', color: '#FFFFFF', fontWeight: 800, fontSize: '0.96rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  +{photos.length - 4}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </article>
                    );
                  }

                  /* ---- REGULAR FEED POST ---- */
                  if (item.type === 'post') {
                    const post = item.data;
                    const author = users?.find((u) => u.id === post.authorId);
                    const community = communities?.find((c) => c.id === post.communityId);
                    const commSlug = community ? getCommunitySlug(community, communities) : post.communityId;
                    const isCommentsOpen = Boolean(expandedComments[post.id]);
                    const isAnnouncementPost = Boolean(post.is_announcement || post.isAnnouncement);
                    const isPinnedPost = Boolean(post.is_pinned || post.isPinned);
                    const canDeletePost = Boolean(
                      user?.id &&
                        (post.authorId === user.id ||
                          isAdmin ||
                          user.ledCommunities?.includes(post.communityId) ||
                          community?.leader_id === user.id)
                    );

                    const renderPostMediaTile = (url, altText, styleObj) =>
                      isVideoMediaUrl(url) ? (
                        <video
                          src={url}
                          controls
                          playsInline
                          preload="metadata"
                          style={{ ...styleObj, background: '#000000' }}
                        />
                      ) : (
                        <img
                          src={url}
                          alt={altText}
                          loading="lazy"
                          onClick={() => setLightboxMediaUrl(url)}
                          style={{ ...styleObj, cursor: 'zoom-in' }}
                        />
                      );

                    return (
                      <article
                        key={item.id}
                        style={{
                          background: 'var(--surface-card)',
                          border: isAnnouncementPost
                            ? '1.5px solid rgba(217, 119, 6, 0.42)'
                            : '1px solid var(--hairline-border)',
                          borderRadius: '16px',
                          overflow: 'hidden',
                        }}
                      >
                        {isAnnouncementPost && (
                          <div
                            style={{
                              background: 'rgba(217, 119, 6, 0.12)',
                              color: '#d97706',
                              padding: '7px 16px',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              letterSpacing: '0.06em',
                              textTransform: 'uppercase',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              borderBottom: '1px solid rgba(217, 119, 6, 0.2)',
                            }}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <Megaphone size={13} /> Leader Announcement
                            </span>
                            {isPinnedPost && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.68rem' }}>
                                <MapPin size={12} style={{ transform: 'rotate(45deg)' }} /> Pinned
                              </span>
                            )}
                          </div>
                        )}

                        <div style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <img
                            src={community?.image || community?.cover_image}
                            alt={community?.name || 'Community'}
                            loading="lazy"
                            style={{
                              width: '44px',
                              height: '44px',
                              borderRadius: '10px',
                              objectFit: 'cover',
                              cursor: 'pointer',
                              border: '1px solid var(--hairline-border)',
                              flexShrink: 0,
                            }}
                            onClick={() => router.push(`/community/${commSlug}?tab=feed`)}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div
                              style={{
                                fontFamily: 'var(--font-heading)',
                                fontWeight: 700,
                                color: 'var(--ink-primary)',
                                fontSize: '0.98rem',
                                cursor: 'pointer',
                                lineHeight: 1.25,
                              }}
                              onClick={() => router.push(`/community/${commSlug}?tab=feed`)}
                            >
                              {community?.name}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: '2px' }}>
                              {author?.name || 'Community Leader'} • {formatPostTime(post.createdAt || post.timestamp)}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                            {canDeletePost && (
                              <button
                                type="button"
                                onClick={() => handleDeleteHomePost(post)}
                                aria-label="Delete post"
                                title="Delete post"
                                className="interactive-press"
                                style={{ background: 'none', border: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: '6px' }}
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                            {user?.id && post.authorId !== user.id && (
                              <button
                                type="button"
                                onClick={() => handleReportHomePost(post)}
                                aria-label="Report post"
                                title="Report post"
                                className="interactive-press"
                                style={{ background: 'none', border: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: '6px' }}
                              >
                                <Flag size={15} />
                              </button>
                            )}
                          </div>
                        </div>

                        {post.text && (
                          <div
                            style={{
                              padding: '0 16px 16px',
                              color: 'var(--ink-secondary)',
                              fontSize: '0.96rem',
                              lineHeight: 1.6,
                            }}
                          >
                            <ReactMarkdown
                              components={{
                                a: ({ ...props }) => (
                                  <a
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{ color: 'var(--brand-accent)', textDecoration: 'underline' }}
                                    {...props}
                                  />
                                ),
                                p: ({ ...props }) => <p style={{ margin: '0 0 8px 0' }} {...props} />,
                              }}
                            >
                              {post.text}
                            </ReactMarkdown>
                          </div>
                        )}

                        {(() => {
                          if (!post.media) return null;

                          let mediaArr = [post.media];
                          try {
                            const parsed = JSON.parse(post.media);
                            if (Array.isArray(parsed)) mediaArr = parsed;
                          } catch {
                            // Single URL
                          }

                          if (mediaArr.length >= 4) {
                            return (
                              <div
                                style={{
                                  width: '100%',
                                  display: 'grid',
                                  gridTemplateColumns: '1fr 1fr',
                                  gap: '2px',
                                  background: 'var(--surface-canvas)',
                                }}
                              >
                                <div style={{ height: '300px' }}>
                                  {renderPostMediaTile(mediaArr[0], 'Post media 1', { width: '100%', height: '100%', objectFit: 'cover', display: 'block' })}
                                </div>
                                <div
                                  style={{
                                    display: 'grid',
                                    gridTemplateColumns: '1fr 1fr',
                                    gridTemplateRows: '1fr 1fr',
                                    gap: '2px',
                                    height: '300px',
                                  }}
                                >
                                  {renderPostMediaTile(mediaArr[1], 'Post media 2', { width: '100%', height: '100%', objectFit: 'cover', display: 'block' })}
                                  {renderPostMediaTile(mediaArr[2], 'Post media 3', { width: '100%', height: '100%', objectFit: 'cover', display: 'block' })}
                                  {renderPostMediaTile(mediaArr[3], 'Post media 4', { width: '100%', height: '100%', objectFit: 'cover', display: 'block' })}
                                  {mediaArr[4] ? (
                                    renderPostMediaTile(mediaArr[4], 'Post media 5', { width: '100%', height: '100%', objectFit: 'cover', display: 'block' })
                                  ) : (
                                    <div style={{ width: '100%', height: '100%', background: 'var(--surface-elevated)' }} />
                                  )}
                                </div>
                              </div>
                            );
                          }

                          if (mediaArr.length > 1) {
                            return (
                              <div
                                style={{
                                  width: '100%',
                                  display: 'grid',
                                  gridTemplateColumns: mediaArr.length === 2 ? '1fr 1fr' : '2fr 1fr',
                                  gap: '2px',
                                  background: 'var(--surface-canvas)',
                                }}
                              >
                                <div style={{ height: '280px' }}>
                                  {renderPostMediaTile(mediaArr[0], 'Post media 1', { width: '100%', height: '100%', objectFit: 'cover', display: 'block' })}
                                </div>
                                {mediaArr.length === 2 ? (
                                  <div style={{ height: '280px' }}>
                                    {renderPostMediaTile(mediaArr[1], 'Post media 2', { width: '100%', height: '100%', objectFit: 'cover', display: 'block' })}
                                  </div>
                                ) : (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', height: '280px' }}>
                                    {renderPostMediaTile(mediaArr[1], 'Post media 2', { width: '100%', height: '50%', objectFit: 'cover', display: 'block' })}
                                    {renderPostMediaTile(mediaArr[2], 'Post media 3', { width: '100%', height: '50%', objectFit: 'cover', display: 'block' })}
                                  </div>
                                )}
                              </div>
                            );
                          }

                          return (
                            <div style={{ width: '100%', background: 'var(--surface-elevated)' }}>
                              {renderPostMediaTile(mediaArr[0], 'Post media', {
                                width: '100%',
                                maxHeight: '420px',
                                objectFit: isVideoMediaUrl(mediaArr[0]) ? 'contain' : 'cover',
                                display: 'block',
                              })}
                            </div>
                          );
                        })()}

                        <div
                          style={{
                            padding: '12px 16px',
                            borderTop: '1px solid var(--hairline-border)',
                            display: 'flex',
                            gap: '10px',
                            alignItems: 'center',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => likeFeedPost(post.id)}
                            aria-pressed={Boolean(post.liked)}
                            className="interactive-press"
                            style={{
                              background: post.liked ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                              border: post.liked ? '1px solid rgba(235, 87, 56, 0.35)' : '1px solid var(--hairline-border)',
                              padding: '7px 14px',
                              borderRadius: '99px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '7px',
                              color: post.liked ? 'var(--brand-accent)' : 'var(--ink-primary)',
                              cursor: 'pointer',
                              fontSize: '0.85rem',
                              fontWeight: 600,
                            }}
                          >
                            <Heart
                              size={16}
                              weight={post.liked ? 'fill' : 'duotone'}
                              color={post.liked ? 'var(--brand-accent)' : 'var(--ink-secondary)'}
                            />
                            <span>{post.likes || 0}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedComments((prev) => ({
                                ...prev,
                                [post.id]: !prev[post.id],
                              }))
                            }
                            className="interactive-press"
                            style={{
                              background: isCommentsOpen
                                ? 'var(--brand-accent-soft)'
                                : 'var(--surface-elevated)',
                              border: isCommentsOpen
                                ? '1px solid var(--brand-accent)'
                                : '1px solid var(--hairline-border)',
                              padding: '7px 14px',
                              borderRadius: '99px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '7px',
                              color: isCommentsOpen ? 'var(--teal-300)' : 'var(--ink-primary)',
                              cursor: 'pointer',
                              fontSize: '0.85rem',
                              fontWeight: 600,
                            }}
                          >
                            <MessageCircle
                              size={16}
                              color={isCommentsOpen ? 'var(--teal-300)' : 'var(--ink-secondary)'}
                            />
                            <span>{post.comments || 0}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleShare({
                                title: community?.name || 'More Community Post',
                                text: post.text,
                                url:
                                  typeof window !== 'undefined'
                                    ? `${window.location.origin}/community/${commSlug}?tab=feed`
                                    : '',
                              })
                            }
                            className="interactive-press"
                            title="Share post"
                            aria-label="Share post"
                            style={{
                              background: 'var(--surface-elevated)',
                              border: '1px solid var(--hairline-border)',
                              width: '36px',
                              height: '36px',
                              borderRadius: '50%',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: 'var(--ink-secondary)',
                              cursor: 'pointer',
                              marginLeft: 'auto',
                            }}
                          >
                            <Share2 size={16} />
                          </button>
                        </div>

                        {isCommentsOpen && <InlineComments post={post} />}
                      </article>
                    );
                  }

                  /* ---- MEMBER IDEA / SUGGESTION ---- */
                  if (item.type === 'idea') {
                    const idea = item.data;
                    const ideaData = item.ideaData || {};
                    const author = users?.find((u) => u.id === idea.authorId);
                    const community = communities?.find((c) => c.id === idea.communityId);
                    const canConvertIdea =
                      (user?.ledCommunities || []).includes(idea.communityId) ||
                      isAdmin ||
                      (communityMemberships?.[idea.communityId] || []).some(
                        (m) =>
                          (m.userId === user?.id || m.user_id === user?.id) &&
                          (m.role === 'Leader' || m.role === 'Co-Leader')
                      );

                    return (
                      <article
                        key={item.id}
                        style={{
                          background: 'var(--surface-card)',
                          border: '1px solid var(--hairline-border-strong)',
                          borderRadius: '16px',
                          overflow: 'hidden',
                          display: 'flex',
                        }}
                      >
                        {/* Upvote Rail */}
                        <div
                          style={{
                            padding: '16px 12px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            background: 'var(--surface-elevated)',
                            borderRight: '1px solid var(--hairline-border)',
                            minWidth: '68px',
                          }}
                        >
                          <button
                            onClick={() => likeFeedPost(idea.id)}
                            className="interactive-press"
                            aria-label="Upvote idea"
                            style={{
                              background: idea.liked ? 'var(--brand-accent)' : 'var(--surface-card)',
                              border: idea.liked
                                ? '1px solid var(--brand-accent)'
                                : '1px solid var(--hairline-border-strong)',
                              width: '38px',
                              height: '38px',
                              borderRadius: '10px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: idea.liked ? '#FFFFFF' : 'var(--ink-primary)',
                              cursor: 'pointer',
                              fontWeight: 800,
                            }}
                          >
                            <ChevronUp size={20} strokeWidth={2.75} />
                          </button>
                          <div
                            style={{
                              marginTop: '8px',
                              fontSize: '1.05rem',
                              fontWeight: 800,
                              color: 'var(--ink-primary)',
                            }}
                          >
                            {idea.likes || 0}
                          </div>
                          <div
                            style={{
                              fontSize: '0.66rem',
                              color: 'var(--ink-muted)',
                              textTransform: 'uppercase',
                              fontWeight: 700,
                              letterSpacing: '0.04em',
                            }}
                          >
                            Votes
                          </div>
                        </div>

                        {/* Idea Body */}
                        <div style={{ flex: 1, padding: '16px', minWidth: 0 }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              flexWrap: 'wrap',
                              marginBottom: '8px',
                            }}
                          >
                            <span
                              style={{
                                fontSize: '0.68rem',
                                background: 'var(--brand-accent-soft)',
                                color: 'var(--teal-300)',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                letterSpacing: '0.05em',
                              }}
                            >
                              Suggestion
                            </span>
                            <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                              by {author?.name || 'Member'}
                              {community?.name ? ` in ${community.name}` : ''}
                            </span>
                          </div>

                          <div
                            style={{
                              fontFamily: 'var(--font-heading)',
                              fontWeight: 700,
                              color: 'var(--ink-primary)',
                              fontSize: '1.12rem',
                              marginBottom: '8px',
                              lineHeight: 1.3,
                            }}
                          >
                            {ideaData.title || idea.text}
                          </div>

                          {ideaData.location && (
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '5px',
                                fontSize: '0.82rem',
                                color: 'var(--ink-muted)',
                                marginBottom: '10px',
                              }}
                            >
                              <MapPin size={14} /> {ideaData.location}
                            </div>
                          )}

                          {ideaData.title && idea.text !== ideaData.title && (
                            <div
                              style={{
                                color: 'var(--ink-secondary)',
                                fontSize: '0.92rem',
                                lineHeight: 1.55,
                                marginBottom: '14px',
                              }}
                            >
                              {idea.text}
                            </div>
                          )}

                          <div
                            style={{
                              display: 'flex',
                              gap: '10px',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              borderTop: '1px solid var(--hairline-border)',
                              paddingTop: '12px',
                            }}
                          >
                            <button
                              onClick={() =>
                                setExpandedComments((prev) => ({
                                  ...prev,
                                  [idea.id]: !prev[idea.id],
                                }))
                              }
                              className="interactive-press"
                              style={{
                                background: 'var(--surface-elevated)',
                                border: '1px solid var(--hairline-border)',
                                color: 'var(--ink-primary)',
                                padding: '7px 13px',
                                borderRadius: '10px',
                                fontSize: '0.82rem',
                                fontWeight: 600,
                                display: 'inline-flex',
                                gap: '6px',
                                alignItems: 'center',
                                cursor: 'pointer',
                              }}
                            >
                              <MessageCircle size={15} color="var(--ink-secondary)" /> Discuss (
                              {idea.comments || 0})
                            </button>

                            {canConvertIdea && (
                              <button
                                onClick={() => {
                                  const q = new URLSearchParams({
                                    tab: 'events',
                                    create_event: 'true',
                                    community: idea.communityId || '',
                                    title: ideaData.title || idea.text,
                                    desc: idea.text,
                                    location: ideaData.location || '',
                                  });
                                  router.push(`/dashboard?${q.toString()}`);
                                }}
                                className="btn btn-primary interactive-press"
                                style={{
                                  padding: '7px 13px',
                                  borderRadius: '10px',
                                  fontSize: '0.82rem',
                                  fontWeight: 700,
                                  color: '#FFFFFF',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                }}
                              >
                                <Calendar size={14} /> Turn into Event →
                              </button>
                            )}

                            <button
                              onClick={() =>
                                handleShare({
                                  title: ideaData.title || idea.text,
                                  text: idea.text,
                                  url:
                                    typeof window !== 'undefined'
                                      ? (community
                                          ? `${window.location.origin}/community/${getCommunitySlug(community, communities)}?tab=feed`
                                          : `${window.location.origin}/app?tab=Ideas`)
                                      : '',
                                })
                              }
                              className="interactive-press"
                              title="Share suggestion"
                              aria-label="Share suggestion"
                              style={{
                                background: 'var(--surface-elevated)',
                                border: '1px solid var(--hairline-border)',
                                width: '34px',
                                height: '34px',
                                borderRadius: '50%',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: 'var(--ink-secondary)',
                                cursor: 'pointer',
                                marginLeft: 'auto',
                              }}
                            >
                              <Share2 size={15} />
                            </button>
                          </div>

                          {expandedComments[idea.id] && (
                            <div style={{ marginTop: '14px' }}>
                              <InlineComments post={idea} />
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  }

                  /* ---- EVENT CARD ---- */
                  if (item.type === 'event') {
                    const event = item.data;
                    const isUpcoming = isEventUpcoming(event);
                    const rsvps = eventRsvps[event.id] || [];
                    const community = communities?.find((c) => c.id === event.communityId);
                    const displayDate = formatReadableEventDate(event.date, event.time);

                    return (
                      <article
                        key={item.id}
                        style={{
                          background: 'var(--surface-card)',
                          border: isUpcoming
                            ? '1px solid var(--hairline-border-strong)'
                            : '1px solid var(--hairline-border)',
                          borderRadius: '16px',
                          overflow: 'hidden',
                          opacity: isUpcoming ? 1 : 0.85,
                        }}
                      >
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            if (community?.id) {
                              router.push(`/community/${getCommunitySlug(community, communities)}`);
                            }
                          }}
                          className="interactive-press"
                          style={{
                            padding: '11px 16px',
                            borderBottom: '1px solid var(--hairline-border)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            fontSize: '0.76rem',
                            color: isUpcoming ? 'var(--teal-300)' : 'var(--ink-muted)',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                            cursor: 'pointer',
                          }}
                        >
                          {isUpcoming ? (
                            <>
                              <Calendar size={14} /> Upcoming in {community?.name || 'Community'}
                            </>
                          ) : (
                            <>
                              <Archive size={14} /> Past Event • {community?.name || 'Community'}
                            </>
                          )}
                        </div>

                        <div
                          onClick={() => router.push(getEventPath(event, events))}
                          className="interactive-press"
                          style={{ cursor: 'pointer' }}
                        >
                          {event.image && (
                            <div
                              style={{
                                width: '100%',
                                aspectRatio: '16 / 9',
                                background: `var(--surface-elevated) url("${event.image}") center center/cover no-repeat`,
                                position: 'relative',
                              }}
                            >
                              <div
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  background:
                                    'linear-gradient(to top, rgba(18, 18, 18, 0.55) 0%, transparent 45%)',
                                }}
                              />
                              <div
                                style={{
                                  position: 'absolute',
                                  bottom: '12px',
                                  left: '14px',
                                  background: isUpcoming
                                    ? 'var(--brand-accent)'
                                    : 'rgba(28, 25, 21, 0.86)',
                                  padding: '5px 11px',
                                  borderRadius: '8px',
                                  fontSize: '0.78rem',
                                  fontWeight: 700,
                                  color: '#FFFFFF',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                }}
                              >
                                {!isUpcoming && <Archive size={12} />}
                                {isUpcoming ? displayDate : `Ended • ${displayDate}`}
                              </div>
                            </div>
                          )}

                          <div style={{ padding: '16px' }}>
                            <div
                              style={{
                                fontFamily: 'var(--font-heading)',
                                fontWeight: 700,
                                fontSize: '1.15rem',
                                color: 'var(--ink-primary)',
                                marginBottom: '8px',
                                display: 'flex',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: '8px',
                                lineHeight: 1.25,
                              }}
                            >
                              <span>{event.title}</span>
                              {!isUpcoming && (
                                <span
                                  style={{
                                    fontSize: '0.65rem',
                                    background: 'var(--surface-elevated)',
                                    color: 'var(--ink-muted)',
                                    padding: '3px 8px',
                                    borderRadius: '6px',
                                    fontWeight: 700,
                                    textTransform: 'uppercase',
                                    fontFamily: 'var(--font-body)',
                                  }}
                                >
                                  Archived
                                </span>
                              )}
                              {event.collabCommunityIds?.length > 0 && (
                                <span
                                  style={{
                                    fontSize: '0.65rem',
                                    background: 'var(--brand-accent)',
                                    color: '#FFFFFF',
                                    padding: '3px 8px',
                                    borderRadius: '6px',
                                    fontWeight: 700,
                                    textTransform: 'uppercase',
                                    fontFamily: 'var(--font-body)',
                                  }}
                                >
                                  Collab
                                </span>
                              )}
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: '14px',
                                fontSize: '0.84rem',
                                color: 'var(--ink-secondary)',
                                marginBottom: event.description || rsvps.length > 0 ? '12px' : 0,
                                fontWeight: 500,
                              }}
                            >
                              {!event.image && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                  <Calendar size={14} color="var(--ink-muted)" /> {displayDate}
                                </span>
                              )}
                              {event.time && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                  <Clock size={14} color="var(--ink-muted)" /> {event.time}
                                </span>
                              )}
                              {event.location && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                  <MapPin size={14} color="var(--ink-muted)" />{' '}
                                  {cleanLocationName(event.location)}
                                </span>
                              )}
                            </div>

                            {event.description && (
                              <p
                                style={{
                                  margin: rsvps.length > 0 ? '0 0 14px 0' : 0,
                                  fontSize: '0.9rem',
                                  color: 'var(--ink-muted)',
                                  display: '-webkit-box',
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden',
                                  lineHeight: 1.5,
                                }}
                              >
                                {event.description}
                              </p>
                            )}

                            {rsvps.length > 0 && (
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px',
                                  fontSize: '0.82rem',
                                  color: 'var(--ink-secondary)',
                                  fontWeight: 600,
                                }}
                              >
                                <div style={{ display: 'flex' }}>
                                  {rsvps.slice(0, 3).map((r, i) => {
                                    const ru = users?.find((u) => u.id === r.userId);
                                    return (
                                      <img
                                        key={i}
                                        src={resolveUserAvatar(ru)}
                                        alt=""
                                        style={{
                                          width: '26px',
                                          height: '26px',
                                          borderRadius: '50%',
                                          border: '2px solid var(--surface-card)',
                                          marginLeft: i > 0 ? '-8px' : 0,
                                          objectFit: 'cover',
                                        }}
                                      />
                                    );
                                  })}
                                </div>
                                <span>
                                  {rsvps.length} member{rsvps.length === 1 ? '' : 's'} going
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  }

                  return null;
                })
              ) : (
                <div
                  style={{
                    padding: '48px 20px',
                    textAlign: 'center',
                    background: 'var(--surface-card)',
                    borderRadius: '18px',
                    border: '1px dashed var(--hairline-border-strong)',
                  }}
                >
                  <Sparkles
                    size={28}
                    color="var(--brand-accent)"
                    style={{ marginBottom: '12px' }}
                  />
                  <h3
                    style={{
                      margin: '0 0 8px 0',
                      color: 'var(--ink-primary)',
                      fontFamily: 'var(--font-heading)',
                      fontSize: '1.25rem',
                    }}
                  >
                    Nothing to show yet
                  </h3>
                  <p
                    style={{
                      color: 'var(--ink-secondary)',
                      margin: '0 auto 20px',
                      maxWidth: '380px',
                      fontSize: '0.9rem',
                      lineHeight: 1.55,
                    }}
                  >
                    {activeFeedTab === 'Feed'
                      ? 'Your feed is quiet right now. Join a local community to see updates and upcoming meetups here.'
                      : activeFeedTab === 'Events'
                        ? 'There are no upcoming events in your communities right now.'
                        : 'No ideas shared yet. Have an idea for a walk, workshop, or gathering? Share it with your community!'}
                  </p>
                  {activeFeedTab === 'Ideas' ? (
                    <button
                      onClick={() => setShowIdeaModal(true)}
                      className="btn btn-primary interactive-press"
                      style={{
                        padding: '11px 20px',
                        borderRadius: '10px',
                        fontSize: '0.9rem',
                        color: '#FFFFFF',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <Lightbulb size={16} /> Share the First Idea
                    </button>
                  ) : (
                    <button
                      onClick={() => router.push('/discover')}
                      className="btn btn-primary interactive-press"
                      style={{
                        padding: '11px 20px',
                        borderRadius: '10px',
                        fontSize: '0.9rem',
                        color: '#FFFFFF',
                        fontWeight: 700,
                      }}
                    >
                      Discover Communities
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Mobile-only Curated Local Clubs Preview */}
            {suggestedCommunities.length > 0 && (
              <section
                className="mobile-only"
                style={{
                  borderTop: '1px solid var(--hairline-border)',
                  paddingTop: '20px',
                  marginTop: '4px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '12px',
                  }}
                >
                  <h2
                    style={{
                      fontFamily: 'var(--font-heading)',
                      fontSize: '1.05rem',
                      color: 'var(--ink-primary)',
                      margin: 0,
                    }}
                  >
                    Explore Nearby
                  </h2>
                  <button
                    onClick={() => router.push('/discover')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--teal-300)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    Browse all →
                  </button>
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: '12px',
                    overflowX: 'auto',
                    WebkitOverflowScrolling: 'touch',
                    paddingBottom: '4px',
                  }}
                >
                  {suggestedCommunities.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => router.push(`/community/${getCommunitySlug(c, communities)}`)}
                      className="interactive-press"
                      style={{
                        flex: '0 0 164px',
                        borderRadius: '14px',
                        overflow: 'hidden',
                        background: 'var(--surface-card)',
                        border: '1px solid var(--hairline-border)',
                        cursor: 'pointer',
                      }}
                    >
                      <div
                        style={{
                          width: '100%',
                          aspectRatio: '16 / 9',
                          background: `var(--surface-elevated) url("${c.cover_image || c.image || ''}") center center/cover no-repeat`,
                        }}
                      />
                      <div style={{ padding: '10px' }}>
                        <div
                          style={{
                            fontFamily: 'var(--font-heading)',
                            fontWeight: 700,
                            fontSize: '0.84rem',
                            color: 'var(--ink-primary)',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            lineHeight: 1.25,
                            marginBottom: '5px',
                          }}
                        >
                          {c.name}
                        </div>
                        <div
                          style={{
                            fontSize: '0.7rem',
                            color: 'var(--ink-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          <MapPin size={10} style={{ flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {getCommunityLocation(c)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Mobile-only Single Calm Start a Community Card (non-leaders only) */}
            {!isLeader && (
              <div
                className="mobile-only"
                style={{
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  borderRadius: '16px',
                  padding: '18px',
                }}
              >
                <div
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '1rem',
                    fontWeight: 700,
                    color: 'var(--ink-primary)',
                    marginBottom: '4px',
                  }}
                >
                  Start a Community in Your Area
                </div>
                <p
                  style={{
                    margin: '0 0 14px 0',
                    fontSize: '0.82rem',
                    color: 'var(--ink-secondary)',
                    lineHeight: 1.5,
                  }}
                >
                  Free community page, £0 for free events, built-in ticketing, and member tools for local leaders.
                </p>
                <button
                  onClick={() => router.push('/create-community')}
                  className="btn btn-primary interactive-press"
                  style={{
                    width: '100%',
                    padding: '10px 16px',
                    borderRadius: '10px',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    color: '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <Plus size={16} /> Start a Community
                </button>
              </div>
            )}
          </div>

          {/* ================= RIGHT STICKY SIDEBAR (>= 1024px) ================= */}
          <aside className="desktop-feed-sidebar" style={{ display: 'none' }}>
            {/* Leader / Admin Quick Actions Card */}
            {(isLeader || isAdmin) && (
              <div
                style={{
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  borderRadius: '16px',
                  padding: '18px 16px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '12px',
                  }}
                >
                  <div
                    style={{
                      fontFamily: 'var(--font-heading)',
                      fontSize: '0.96rem',
                      fontWeight: 700,
                      color: 'var(--ink-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '7px',
                    }}
                  >
                    <Sparkles size={15} color="var(--brand-accent)" /> Leader Hub
                  </div>
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      color: 'var(--ink-muted)',
                    }}
                  >
                    {user?.ledCommunities?.length || 0} led
                  </span>
                </div>

                {isLeader && (
                  <button
                    onClick={() => router.push('/dashboard')}
                    className="btn btn-primary interactive-press"
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      fontSize: '0.84rem',
                      fontWeight: 700,
                      color: '#FFFFFF',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      marginBottom: '10px',
                    }}
                  >
                    Open Leader Dashboard <ArrowRight size={15} />
                  </button>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  {isLeader && (
                    <>
                      <button
                        onClick={() => router.push('/dashboard?tab=events')}
                        className="interactive-press"
                        style={{
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border)',
                          borderRadius: '10px',
                          padding: '9px 10px',
                          color: 'var(--ink-primary)',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          cursor: 'pointer',
                        }}
                      >
                        <Calendar size={14} color="var(--brand-accent)" /> Host Event
                      </button>
                      <button
                        onClick={() => router.push('/dashboard?tab=people')}
                        className="interactive-press"
                        style={{
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border)',
                          borderRadius: '10px',
                          padding: '9px 10px',
                          color: 'var(--ink-primary)',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          cursor: 'pointer',
                        }}
                      >
                        <Users size={14} color="var(--brand-accent)" /> Members
                      </button>
                      <button
                        onClick={() => router.push('/dashboard?tab=broadcast')}
                        className="interactive-press"
                        style={{
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border)',
                          borderRadius: '10px',
                          padding: '9px 10px',
                          color: 'var(--ink-primary)',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          cursor: 'pointer',
                        }}
                      >
                        <Megaphone size={14} color="var(--brand-accent)" /> Broadcast
                      </button>
                    </>
                  )}
                  {isAdmin && (
                    <button
                      onClick={() => router.push('/admin')}
                      className="interactive-press"
                      style={{
                        background: 'var(--surface-elevated)',
                        border: '1px solid var(--hairline-border)',
                        borderRadius: '10px',
                        padding: '9px 10px',
                        color: 'var(--ink-primary)',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      <Shield size={14} color="var(--brand-accent)" /> Admin Panel
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Upcoming Meetups Card */}
            <div
              style={{
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border)',
                borderRadius: '16px',
                padding: '18px 16px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '14px',
                }}
              >
                <div
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '0.96rem',
                    fontWeight: 700,
                    color: 'var(--ink-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <Calendar size={16} color="var(--brand-accent)" /> Upcoming Meetups
                </div>
                <button
                  onClick={() => router.push('/events')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--teal-300)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  View all →
                </button>
              </div>

              {upcomingSidebarEvents.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {upcomingSidebarEvents.map((ev) => {
                    const comm = communities?.find((c) => c.id === ev.communityId);
                    const badge = formatBadgeDate(ev.date, ev.time);
                    return (
                      <div
                        key={ev.id}
                        onClick={() => router.push(getEventPath(ev, events))}
                        className="interactive-press"
                        style={{
                          display: 'flex',
                          gap: '12px',
                          alignItems: 'center',
                          padding: '10px',
                          borderRadius: '12px',
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border)',
                          cursor: 'pointer',
                        }}
                      >
                        <div
                          style={{
                            width: '44px',
                            height: '44px',
                            borderRadius: '10px',
                            background: 'var(--brand-accent-soft)',
                            border: '1px solid rgba(235, 87, 56, 0.28)',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <span
                            style={{
                              fontSize: '0.6rem',
                              fontWeight: 800,
                              color: 'var(--teal-300)',
                              textTransform: 'uppercase',
                              letterSpacing: '0.04em',
                              lineHeight: 1.1,
                            }}
                          >
                            {badge.month}
                          </span>
                          <span
                            style={{
                              fontSize: '0.95rem',
                              fontWeight: 800,
                              color: 'var(--ink-primary)',
                              lineHeight: 1.1,
                            }}
                          >
                            {badge.day}
                          </span>
                        </div>

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontFamily: 'var(--font-heading)',
                              fontSize: '0.86rem',
                              fontWeight: 600,
                              color: 'var(--ink-primary)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {ev.title}
                          </div>
                          <div
                            style={{
                              fontSize: '0.73rem',
                              color: 'var(--ink-muted)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              marginTop: '2px',
                            }}
                          >
                            {comm?.name || cleanLocationName(ev.location)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                  No upcoming meetups scheduled yet.
                </p>
              )}
            </div>

            {/* Explore Nearby / Local Clubs Card */}
            <div
              style={{
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border)',
                borderRadius: '16px',
                padding: '18px 16px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '14px',
                }}
              >
                <div
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '0.96rem',
                    fontWeight: 700,
                    color: 'var(--ink-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <Compass size={16} color="var(--brand-accent)" /> Local Clubs
                </div>
                <button
                  onClick={() => router.push('/discover')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--teal-300)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  Explore →
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {suggestedCommunities.slice(0, 3).map((comm) => (
                  <div
                    key={comm.id}
                    onClick={() =>
                      router.push(`/community/${getCommunitySlug(comm, communities)}`)
                    }
                    className="interactive-press"
                    style={{
                      display: 'flex',
                      gap: '12px',
                      alignItems: 'center',
                      padding: '10px',
                      borderRadius: '12px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border)',
                      cursor: 'pointer',
                    }}
                  >
                    <img
                      src={
                        comm.image ||
                        comm.cover_image ||
                        'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=80&q=80'
                      }
                      alt={comm.name}
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '10px',
                        objectFit: 'cover',
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontFamily: 'var(--font-heading)',
                          fontSize: '0.85rem',
                          fontWeight: 600,
                          color: 'var(--ink-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {comm.name}
                      </div>
                      <div
                        style={{
                          fontSize: '0.72rem',
                          color: 'var(--ink-muted)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          marginTop: '2px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <span>{getCommunityLocation(comm) || 'Local Community'}</span>
                        <span>•</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <Users size={10} /> {getMemberCount(comm)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Start a Community Card (non-leaders only) */}
            {!isLeader && (
              <div
                style={{
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  borderRadius: '16px',
                  padding: '18px 16px',
                }}
              >
                <div
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '0.96rem',
                    fontWeight: 700,
                    color: 'var(--ink-primary)',
                    marginBottom: '6px',
                  }}
                >
                  Start Your Own Community
                </div>
                <p
                  style={{
                    margin: '0 0 14px 0',
                    fontFamily: 'var(--font-body)',
                    fontSize: '0.8rem',
                    color: 'var(--ink-secondary)',
                    lineHeight: 1.5,
                  }}
                >
                  Free community page, £0 for free events, built-in ticketing, and member tools —
                  free to start, forever.
                </p>
                <button
                  onClick={() => router.push('/create-community')}
                  className="btn btn-primary interactive-press"
                  style={{
                    width: '100%',
                    padding: '10px',
                    borderRadius: '10px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <Plus size={15} /> Launch a Club in 60s
                </button>
              </div>
            )}
          </aside>
        </div>

        <CreateIdeaModal isOpen={showIdeaModal} onClose={() => setShowIdeaModal(false)} />
        <ConfirmDialog {...confirmDialogProps} />
        {lightboxMediaUrl && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Full size photo"
            onClick={() => setLightboxMediaUrl(null)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1100,
              background: 'rgba(12, 12, 12, 0.9)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px',
            }}
          >
            <button
              type="button"
              onClick={() => setLightboxMediaUrl(null)}
              aria-label="Close photo"
              style={{
                position: 'fixed',
                top: '18px',
                right: '18px',
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.14)',
                border: '1px solid rgba(255,255,255,0.28)',
                color: '#FFFFFF',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={20} />
            </button>
            <img
              src={lightboxMediaUrl}
              alt="Full size post photo"
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: '100%', maxHeight: '88dvh', borderRadius: '12px', objectFit: 'contain' }}
            />
          </div>
        )}
      </PullToRefresh>
    </div>
  );
}
