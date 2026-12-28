"use client";
import { useState, useRef, useEffect } from 'react';
import { SquaresFour as LayoutDashboard, PencilSimple as Edit3, Compass, Copy, CaretLeft as ChevronLeft, CaretRight as ChevronRight, ShareNetwork as Share2, Users, CalendarBlank as Calendar, GearSix as Settings, CaretDown as ChevronDown, CaretUp as ChevronUp, Image as ImageIcon, ArrowSquareOut as ExternalLink, Camera, EnvelopeSimple as Mail, Pulse as Activity, Sparkle as Sparkles, MapPin, Clock, Star, ChatCircle as MessageCircle, Heart, SealCheck as BadgeCheck, Globe, Trash as Trash2, Flag, MagnifyingGlass as Search, Briefcase, Check, X, ChatText as MessageSquare, Lightbulb, Info, Megaphone, VideoCamera as Video, Plus, Shield, Play, Smiley as Smile, Archive, Storefront as Store } from '@phosphor-icons/react';
import { useRouter as useNavigate, useParams, useSearchParams } from 'next/navigation';
import { supabase } from '../../../src/lib/supabaseClient';
import { useAppContext } from '../../../src/context/AppContext';
import { useFeed } from '../../../src/context/FeedContext';
import { useToast } from '../../../src/components/Toast';
import ReactMarkdown from 'react-markdown';
import dynamic from 'next/dynamic';
import { downloadIcs, getCalendarFeedUrls, isEventUpcoming, isEventPast, parseEventDateTime } from '../../../src/lib/calendar';
import { formatEventDate } from '../../../src/lib/recurrence';
import InfoExplainer from '../../../src/components/InfoExplainer';
import { cleanLocationName } from '../../../src/lib/location';
import { resolveUserAvatar } from '../../../src/lib/avatar';
import { getEventPath } from '../../../src/lib/eventLinks';
import { findCommunityByParam, getCommunitySlug } from '../../../src/lib/communityLinks';
import { isCommunityPendingChapter, isCommunityDeclinedChapter, canViewPendingChapter, isFoundingLeaderOfChapter, getCommunityVisibility, isCommunityInviteOnly, canViewCommunityContent, isCommunityDraft, isCommunityDirectory, canViewDraftCommunity } from '../../../src/lib/communityVisibility';
import { hasValidRecordedInsurance, getEffectiveInsurance } from '../../../src/lib/insurance';
import { parseReviewContent, parseWelcomeVideo, isVerifiedCommunityAttendee } from '../../../src/lib/communityExtras';

const VideoUploader = dynamic(() => import('../../../src/components/VideoUploader'), { ssr: false });
const EmojiPicker = dynamic(() => import('emoji-picker-react'), { ssr: false });
const SwipeDiscovery = dynamic(() => import('../../../src/components/SwipeDiscovery'), { ssr: false });
const MemberDirectory = dynamic(() => import('../../../src/components/MemberDirectory'), { ssr: false });
const InlineComments = dynamic(() => import('../../../src/components/InlineComments'), { ssr: false });
const ExperiencesCatalog = dynamic(() => import('../../../src/components/ExperiencesCatalog'), { ssr: false });
const CreateServiceModal = dynamic(() => import('../../../src/components/CreateServiceModal'), { ssr: false });
const CreateIdeaModal = dynamic(() => import('../../../src/components/CreateIdeaModal'), { ssr: false });
const ReviewsList = dynamic(() => import('../../../src/components/ReviewsList'), { ssr: false });
const ReviewForm = dynamic(() => import('../../../src/components/ReviewForm'), { ssr: false });
const ReelViewer = dynamic(() => import('../../../src/components/ReelViewer'), { ssr: false });
const LeaderSetupChecklist = dynamic(() => import('../../../src/components/LeaderSetupChecklist'), { ssr: false });
const TownCrossPollination = dynamic(() => import('../../../src/components/TownCrossPollination'), { ssr: false });
const TownChaptersBlueprint = dynamic(() => import('../../../src/components/TownChaptersBlueprint'), { ssr: false });
const CommunityModulesSection = dynamic(() => import('../../../src/components/CommunityModulesSection'), { ssr: false });
const CommunityPartnerModal = dynamic(() => import('../../../src/components/CommunityPartnerModal'), { ssr: false });
const StripeEmbeddedCheckoutModal = dynamic(() => import('../../../src/components/StripeEmbeddedCheckoutModal'), { ssr: false });
import ConfirmDialog, { useConfirmDialog } from '../../../src/components/ui/ConfirmDialog';
import BaseModal from '../../../src/components/ui/BaseModal';

const triggerConfetti = (opts) => {
  import('canvas-confetti')
    .then(({ default: fire }) => fire(opts))
    .catch(() => {});
};

// Category-specific gallery photos (generated unique images)
const IMG = '/images/communities';
const GALLERY_PHOTOS = {
  running: [
    `${IMG}/parkrun.webp`,
    `${IMG}/gallery-running-1.webp`,
    `${IMG}/gallery-running-2.webp`,
  ],
  walking: [
    `${IMG}/ramblers.webp`,
    `${IMG}/gallery-walking-1.webp`,
    `${IMG}/az-challenge.webp`,
  ],
  wellness: [
    `${IMG}/mindful-miles.webp`,
    `${IMG}/yoga-collective.webp`,
    `${IMG}/gallery-yoga-1.webp`,
  ],
  business: [
    `${IMG}/entrepreneurs.webp`,
    `${IMG}/gallery-running-2.webp`,
    `${IMG}/interfaith.webp`,
  ],
  creative: [
    `${IMG}/creative-collective.webp`,
    `${IMG}/gallery-creative-1.webp`,
    `${IMG}/good-neighbours.webp`,
  ],
  volunteering: [
    `${IMG}/good-neighbours.webp`,
    `${IMG}/interfaith.webp`,
    `${IMG}/gallery-walking-1.webp`,
  ],
  default: [
    `${IMG}/parkrun.webp`,
    `${IMG}/good-neighbours.webp`,
    `${IMG}/gallery-adventure-1.webp`,
  ]
};

// Mock reviews per community type removed

function getGalleryType(tags) {
  const tagStr = (tags || []).join(' ').toLowerCase();
  if (tagStr.includes('running') || tagStr.includes('fitness')) return 'running';
  if (tagStr.includes('walking') || tagStr.includes('adventure')) return 'walking';
  if (tagStr.includes('wellness') || tagStr.includes('yoga')) return 'wellness';
  if (tagStr.includes('business') || tagStr.includes('professional')) return 'business';
  if (tagStr.includes('creative') || tagStr.includes('art')) return 'creative';
  if (tagStr.includes('volunteering')) return 'volunteering';
  return 'default';
}

export default function CommunityProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, communities, events, communityMemberships, users, eventRsvps, uploadImage, addEventPhoto, joinCommunity, leaveCommunity, experiences, services, updateServiceStatus, reviews, updateCommunity, approveChapter, declineChapter, trackDirectoryClick, requestCommunityClaimOrRemoval, sponsors, sponsorshipAssignments, addCommunityHighlight, polls, pollVotes, votePoll, deletePoll, theme, savedItems = [], saveItem, unsaveItem, isLoading: isAppLoading } = useAppContext();
  const { feedPosts, createFeedPost, likeFeedPost, deleteFeedPost } = useFeed();
  const { toast } = useToast();
  const { confirm, confirmDialogProps } = useConfirmDialog();
  const searchParams = useSearchParams();
  const tabParam = searchParams?.get('tab');
  const autoJoinParam = searchParams?.get('autoJoin');
  const [showRules, setShowRules] = useState(false);
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const heroTouchStartXRef = useRef(null);
  const [embeddedCheckout, setEmbeddedCheckout] = useState(null);
  const [editingGuidelines, setEditingGuidelines] = useState(false);
  const [guidelinesDraft, setGuidelinesDraft] = useState([]);
  const [newGuideline, setNewGuideline] = useState('');
  const normalizeCommunityTab = (raw) => {
    if (raw === 'photos') return 'feed';
    return ['overview', 'events', 'feed', 'members'].includes(raw) ? raw : 'overview';
  };
  const [activeTab, setActiveTab] = useState(
    tabParam ? normalizeCommunityTab(tabParam) : 'overview'
  );

  useEffect(() => {
    if (tabParam && ['overview', 'events', 'feed', 'photos', 'members'].includes(tabParam)) {
      setActiveTab(normalizeCommunityTab(tabParam));
    }
  }, [tabParam]);
  const [expandedComments, setExpandedComments] = useState({});
  const [newPostText, setNewPostText] = useState('');
  const [newPostMedia, setNewPostMedia] = useState([]);
  const [isPublishingPost, setIsPublishingPost] = useState(false);
  const [isAnnouncement, setIsAnnouncement] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [showIdeaModal, setShowIdeaModal] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showJoinGuidelinesModal, setShowJoinGuidelinesModal] = useState(false);
  const [guidelinesAgreed, setGuidelinesAgreed] = useState(true);
  const [isJoining, setIsJoining] = useState(false);
  const [showFullDesc, setShowFullDesc] = useState(false);
  const [showReelViewer, setShowReelViewer] = useState(null);
  const [showUploader, setShowUploader] = useState(false);
  const [showPostEmojiPicker, setShowPostEmojiPicker] = useState(false);
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [showPartnerModal, setShowPartnerModal] = useState(false);
  const [partnerModalTab, setPartnerModalTab] = useState('session');
  const [claimActionMode, setClaimActionMode] = useState(null); // null | 'claim' | 'remove'
  const [claimContactName, setClaimContactName] = useState('');
  const [claimContactEmail, setClaimContactEmail] = useState('');
  const [claimNote, setClaimNote] = useState('');
  const [isSubmittingClaim, setIsSubmittingClaim] = useState(false);
  const [claimSubmittedType, setClaimSubmittedType] = useState(null);
  const fileInputRef = useRef(null);
  const pastEventPhotoInputRef = useRef(null);
  const [targetPastEventId, setTargetPastEventId] = useState(null);
  const [uploadingPastEventId, setUploadingPastEventId] = useState(null);
  const [pitchExperienceTarget, setPitchExperienceTarget] = useState(null);
  const [pitchExperienceMessage, setPitchExperienceMessage] = useState('');
  
  const rawParam = id || (user?.joinedCommunities?.length > 0 ? user.joinedCommunities[0] : 'tw-tech-meetup');
  const community = findCommunityByParam(communities, rawParam);
  const communityId = community?.id || rawParam;

  useEffect(() => {
    if (!community || typeof window === 'undefined') return;
    const cleanSlug = getCommunitySlug(community, communities);
    if (id && id !== cleanSlug) {
      const url = new URL(window.location.href);
      window.history.replaceState(null, '', `/community/${cleanSlug}${url.search}`);
    }
  }, [community, communities, id]);

  useEffect(() => {
    if (user?.id && !user?.joinedCommunities?.includes(communityId) && autoJoinParam === 'true') {
      setShowJoinGuidelinesModal(true);
      toast.info('Almost there!', 'Review the community guidelines to finish joining.');
    }
  }, [user, communityId, autoJoinParam]);

  if (!community) {
    if (isAppLoading || communities.length === 0) {
      return (
        <div style={{ maxWidth: '860px', margin: '0 auto', padding: '24px 16px 80px', minHeight: '100dvh' }} aria-busy="true" aria-label="Loading community">
          <div className="skeleton" style={{ width: '100%', height: '240px', borderRadius: '20px', marginBottom: '20px' }} />
          <div className="skeleton-card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="skeleton skeleton-line medium" style={{ height: '24px' }} />
            <div className="skeleton skeleton-line short" style={{ height: '14px' }} />
            <div className="skeleton skeleton-line full" style={{ height: '14px' }} />
          </div>
        </div>
      );
    }
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '75dvh', padding: '24px' }}>
        <div className="glass-panel" style={{ maxWidth: '420px', width: '100%', padding: '32px 24px', borderRadius: '24px', textAlign: 'center' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '18px', background: 'var(--brand-accent-soft)', color: 'var(--brand-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Compass size={26} />
          </div>
          <h2 style={{ margin: '0 0 8px', fontFamily: 'var(--font-heading)', fontSize: '1.35rem', color: 'var(--ink-primary)' }}>
            Community Not Found
          </h2>
          <p style={{ margin: '0 0 22px', fontSize: '0.9rem', lineHeight: 1.5, color: 'var(--ink-muted)' }}>
            This community may have been removed or the link may be out of date.
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => navigate.back()}
              className="btn interactive-press"
              style={{ padding: '11px 18px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-primary)', fontWeight: 600, cursor: 'pointer' }}
            >
              Go Back
            </button>
            <button
              type="button"
              onClick={() => navigate.push('/discover')}
              className="btn btn-primary interactive-press"
              style={{ padding: '11px 20px', borderRadius: '12px', fontWeight: 700, cursor: 'pointer' }}
            >
              Discover Groups
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isMember = Boolean(
    user?.id && (
      user?.joinedCommunities?.includes(communityId) ||
      community.leader_id === user.id ||
      community.creator_id === user.id ||
      community.creatorId === user.id ||
      user.ledCommunities?.includes(communityId) ||
      (communityMemberships[communityId] || []).some(m => (m.userId === user.id || m.user_id === user.id) && m.role !== 'Pending')
    )
  );
  const isLeader = Boolean(
    user?.id && (
      (community.leader_id && community.leader_id === user.id) ||
      (community.creator_id && community.creator_id === user.id) ||
      (community.creatorId && community.creatorId === user.id) ||
      user.ledCommunities?.includes(communityId) ||
      user.isAdmin ||
      (communityMemberships[communityId] || []).some(m => (m.userId === user.id || m.user_id === user.id) && (m.role === 'co-founder' || m.role === 'Leader' || m.role === 'Co-Leader' || m.role === 'Admin'))
    )
  );
  const communityEvents = events.filter(e => e.communityId === communityId || e.collabCommunityIds?.includes(communityId));
  const upcomingEvents = communityEvents
    .filter(e => isEventUpcoming(e) && e.status !== 'cancelled' && e.status !== 'proposed')
    .sort((a, b) => (parseEventDateTime(a.date, a.time) || 0) - (parseEventDateTime(b.date, b.time) || 0));
  const pastEvents = communityEvents
    .filter(e => isEventPast(e) && e.status !== 'cancelled' && e.status !== 'proposed')
    .sort((a, b) => (parseEventDateTime(b.date, b.time) || 0) - (parseEventDateTime(a.date, a.time) || 0));

  const getCoHostOtherNames = (evt) => {
    if (!evt) return '';
    const otherIds = evt.communityId !== communityId
      ? [evt.communityId, ...(evt.collabCommunityIds || []).filter((cid) => cid !== communityId)]
      : (evt.collabCommunityIds || []).filter((cid) => cid !== communityId);
    const uniqueIds = Array.from(new Set(otherIds.filter(Boolean)));
    if (uniqueIds.length === 0) return '';
    const names = uniqueIds
      .map((cid) => communities.find((c) => c.id === cid)?.name)
      .filter(Boolean);
    return names.length > 0 ? names.join(' & ') : 'Partner Community';
  };
  const leaderUser = users.find(u => u.id === community.leader_id);
  const memberList = (communityMemberships[communityId] || []).map(m => users.find(u => u.id === m.userId || u.id === m.user_id)).filter(Boolean);
  
  // Derive Co-Hosts & Co-Leaders
  const coHostMemberships = (communityMemberships[communityId] || []).filter(m => 
    (m.role === 'Co-Leader' || m.role === 'Co-Host' || m.role === 'co-founder' || m.role === 'Admin') &&
    (m.userId !== community.leader_id && m.user_id !== community.leader_id)
  );
  const coHostUsers = [];
  coHostMemberships.forEach(m => {
    const u = users.find(user => user.id === (m.userId || m.user_id));
    if (u && u.id !== community.leader_id && !coHostUsers.some(existing => existing.id === u.id)) {
      coHostUsers.push(u);
    }
  });
  if (Array.isArray(community.co_host_ids)) {
    community.co_host_ids.forEach(id => {
      const u = users.find(user => user.id === id);
      if (u && u.id !== community.leader_id && !coHostUsers.some(existing => existing.id === u.id)) {
        coHostUsers.push(u);
      }
    });
  }
  if (Array.isArray(community.co_hosts)) {
    community.co_hosts.forEach(ch => {
      const u = typeof ch === 'string' ? users.find(user => user.id === ch) : ch;
      if (u && u.id !== community.leader_id && !coHostUsers.some(existing => existing.id === u.id)) {
        coHostUsers.push(u);
      }
    });
  }
  
  // Only provide fallback stock photos for the default initial demo seed communities if they have no uploaded photos.
  // Newly created communities start with an empty gallery and shouldn't display mock "past event" photos.
  const SEED_COMMUNITY_IDS = [
    'tw-tech-meetup', 'tw-parkrun', 'c_tw_ramblers', 'c_tw_run_club', 
    'c_mindful_miles', 'c_tw_creative', 'c_good_neighbours', 'c_tw_dads', 
    'more-leaders-network'
  ];
  const isDemoCommunity = SEED_COMMUNITY_IDS.includes(community.id);
  const galleryType = getGalleryType(community.tags);
  const dbPhotos = (community.gallery_photos || []).map(p => typeof p === 'string' ? { url: p, uploaderId: null } : p);
  const stockPhotos = [];
  const galleryPhotos = dbPhotos.length > 0 ? dbPhotos : stockPhotos;
  const nextEvent = upcomingEvents[0] || null;
  const communityFeed = feedPosts?.filter(p => p.communityId === communityId) || [];
  const communityPolls = (polls || [])
    .filter(p => p.community_id === communityId)
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

  const renderPollsSection = (limit = null) => {
    const visiblePolls = limit ? communityPolls.slice(0, limit) : communityPolls;
    if (visiblePolls.length === 0) return null;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '18px' }}>
        {visiblePolls.map((poll) => {
          const votes = pollVotes?.[poll.id] || [];
          const totalVotes = votes.length;
          const myVote = user?.id ? votes.find((v) => v.user_id === user.id) : null;
          const opts = Array.isArray(poll.options) ? poll.options : [];

          return (
            <div
              key={poll.id}
              style={{
                background: 'var(--surface-card)',
                border: '1.5px solid rgba(59, 130, 246, 0.35)',
                borderRadius: '16px',
                padding: '16px',
                boxShadow: '0 6px 20px rgba(59, 130, 246, 0.08)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#3b82f6', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  📊 Active Community Poll • {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
                </span>
                {isLeader && typeof deletePoll === 'function' && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await deletePoll(poll.id, communityId);
                        toast.success('Poll Closed', 'Removed from the community page.');
                      } catch (err) {
                        toast.error('Could not close poll', err?.message || 'Try again.');
                      }
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--ink-muted)',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <Trash2 size={12} /> Close Poll
                  </button>
                )}
              </div>

              <div style={{ fontWeight: 800, fontSize: '1.02rem', color: 'var(--ink-primary)', marginBottom: '12px', lineHeight: 1.35 }}>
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
                          navigate.push(`/login?redirect=/community/${communityId}?tab=feed`);
                          return;
                        }
                        try {
                          await votePoll(poll.id, idx);
                          toast.success('Vote Recorded! 🗳️', `You voted for "${opt}"`);
                        } catch (err) {
                          toast.error('Vote Error', err?.message || 'Could not record vote.');
                        }
                      }}
                      className="interactive-press"
                      style={{
                        position: 'relative',
                        overflow: 'hidden',
                        textAlign: 'left',
                        width: '100%',
                        padding: '10px 14px',
                        borderRadius: '11px',
                        border: isMyPick ? '1.5px solid #3b82f6' : '1px solid var(--hairline-border-strong)',
                        background: 'var(--surface-elevated)',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                      }}
                    >
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          width: `${pct}%`,
                          background: isMyPick ? 'rgba(59, 130, 246, 0.2)' : 'rgba(59, 130, 246, 0.08)',
                          transition: 'width 0.35s ease',
                          pointerEvents: 'none',
                        }}
                      />
                      <span style={{ position: 'relative', zIndex: 1, fontSize: '0.86rem', fontWeight: isMyPick ? 800 : 600, color: 'var(--ink-primary)' }}>
                        {isMyPick ? '✓ ' : ''}{opt}
                      </span>
                      <span style={{ position: 'relative', zIndex: 1, fontSize: '0.78rem', fontWeight: 800, color: isMyPick ? '#3b82f6' : 'var(--ink-muted)', flexShrink: 0 }}>
                        {pct}% ({optVotes})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  };
  
  // Real reviews
  const communityReviews = (reviews || [])
    .filter(r => r.target_id === communityId && r.target_type === 'community')
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const topReviews = communityReviews.slice(0, 3);

  const handleShare = async () => {
    const shareData = { title: community.name, text: community.description, url: window.location.href };
    if (navigator.share) {
      try { await navigator.share(shareData); } catch (err) { /* ignore */ }
    } else {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Link copied!', 'Share this community with friends');
    }
  };

  const isVideoUrl = (url) => /\.(mp4|mov|webm|m4v|ogg)(\?|#|$)/i.test(String(url || ''));

  const handleCreatePost = async (overrideText = null) => {
    const textToPost = overrideText !== null ? overrideText : newPostText;
    const filesToUpload = overrideText === null ? newPostMedia : [];
    if (!textToPost.trim() && filesToUpload.length === 0) return;
    if (isPublishingPost) return;

    setIsPublishingPost(true);
    let mediaPayload = null;
    if (filesToUpload.length > 0) {
      try {
        toast.info(
          filesToUpload.length > 1 ? `Uploading ${filesToUpload.length} files...` : 'Uploading media...',
          'Please wait'
        );
        const uploadedUrls = [];
        for (const f of filesToUpload) {
          const url = await uploadImage(f);
          if (url) uploadedUrls.push(url);
        }
        if (uploadedUrls.length === 1) {
          mediaPayload = uploadedUrls[0];
        } else if (uploadedUrls.length > 1) {
          mediaPayload = JSON.stringify(uploadedUrls);
        }
      } catch (err) {
        toast.error('Upload failed', err?.message || 'Could not upload media');
        setIsPublishingPost(false);
        return;
      }
    }
    
    try {
      await createFeedPost(communityId, textToPost, mediaPayload, isAnnouncement, isPinned);
      if (overrideText === null) {
        setNewPostText('');
        setNewPostMedia([]);
        setIsAnnouncement(false);
        setIsPinned(false);
      }
      toast.success('Posted!', 'Your update is now live.');
    } catch (err) {
      toast.error('Post failed', 'Could not publish your post. Please try again.');
    } finally {
      setIsPublishingPost(false);
    }
  };

  const handleJoinLeave = async () => {
    if (!user?.id) {
      navigate.push(`/login?redirect=${encodeURIComponent(`/community/${communityId}?autoJoin=true`)}&mode=signup`);
      return;
    }
    try {
      if (isMember) {
        setShowLeaveModal(true);
      } else {
        setShowJoinGuidelinesModal(true);
      }
    } catch (err) {
      toast.error('Could not join', 'Something went wrong. Please try again.');
    }
  };

  const confirmJoinWithGuidelines = async () => {
    setIsJoining(true);
    try {
      if (Number(community.subscription_price || 0) > 0 && user?.id) {
        try {
          let authHeader = {};
          try {
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.access_token) authHeader = { 'Authorization': `Bearer ${session.access_token}` };
          } catch (e) {}

          const res = await fetch('/api/stripe/checkout', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...authHeader
            },
            body: JSON.stringify({
              type: 'subscription',
              communityId: community.id,
              userId: user.id,
              price: Number(community.subscription_price),
              title: `${community.name} Membership`
            })
          });
          const data = await res.json();
          if (res.ok && data?.embedded && data?.clientSecret && !data?.simulated) {
            setShowJoinGuidelinesModal(false);
            setEmbeddedCheckout({
              clientSecret: data.clientSecret,
              stripeAccount: data.stripeAccount || null,
              sessionId: data.sessionId || null,
              returnUrl: data.returnUrl || null,
              title: `${community.name} Membership`,
            });
            return;
          }
          if (res.ok && data?.url && !data?.simulated) {
            window.location.href = data.url;
            return;
          }
          toast.error('Membership Checkout Failed', data?.error || 'Unable to start checkout session.');
          return;
        } catch (stripeErr) {
          console.error('Stripe subscription checkout error:', stripeErr);
          toast.error('Payment Error', 'Unable to reach payment gateway. Please try again.');
          return;
        }
      }

      const joinRes = await joinCommunity(community.id, { inviteCode: inviteParam || undefined });
      setShowJoinGuidelinesModal(false);
      if (joinRes?.pending) {
        toast.info('Join Request Sent! 🙋', `The organiser of ${community.name} will review and approve your request shortly.`);
      } else {
        try {
          triggerConfetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
        } catch (e) {}
        toast.success('Welcome!', community.whatsapp_group 
          ? `You're in! Tap "Join WhatsApp Group" to chat with members.` 
          : `You're now a member of ${community.name}`);
      }
    } catch (err) {
      toast.error('Could not join', err?.message || 'Something went wrong. Please try again.');
    } finally {
      setIsJoining(false);
    }
  };

  const confirmLeave = async () => {
    try {
      await leaveCommunity(community.id);
      toast.info('Left community', `You've left ${community.name}`);
      setShowLeaveModal(false);
    } catch (err) {
      toast.error('Could not leave', 'Something went wrong. Please try again.');
    }
  };

  const handleUploadPhoto = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 12);
    if (files.length === 0) return;
    setIsUploadingPhoto(true);
    try {
      toast.info(
        files.length > 1 ? `Uploading ${files.length} files...` : 'Uploading media...',
        'Please wait'
      );
      const uploadedItems = [];
      for (const file of files) {
        const url = await uploadImage(file);
        if (url) uploadedItems.push({ url, uploaderId: user?.id });
      }
      if (uploadedItems.length > 0) {
        const currentGallery = community?.gallery_photos || [];
        await updateCommunity(community.id, { gallery_photos: [...uploadedItems, ...currentGallery] });
        toast.success(
          uploadedItems.length > 1 ? `${uploadedItems.length} items added! 📸` : 'Added to gallery! 📸',
          'Your photos & videos are now live.'
        );
      }
    } catch (err) {
      toast.error('Upload failed', err?.message || 'Could not upload media');
    }
    setIsUploadingPhoto(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUploadPastEventPhoto = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 12);
    const targetId = targetPastEventId;
    if (pastEventPhotoInputRef.current) pastEventPhotoInputRef.current.value = '';
    if (files.length === 0 || !targetId) return;
    setUploadingPastEventId(targetId);
    try {
      await addEventPhoto(targetId, files);
      toast.success(
        files.length > 1 ? `${files.length} memories added! 📸` : 'Memory added! 📸',
        'Uploaded to this past event’s album.'
      );
    } catch (err) {
      toast.error('Upload failed', err?.message || 'Could not upload media');
    } finally {
      setUploadingPastEventId(null);
      setTargetPastEventId(null);
    }
  };

  const handleDeletePhoto = async (photoIndex, e) => {
    e.stopPropagation();
    const confirmed = await confirm({
      title: 'Delete this photo?',
      description: 'This removes the photo from the community gallery.',
      confirmLabel: 'Delete photo',
      tone: 'danger',
    });
    if (!confirmed) return;
    try {
      const currentGallery = community?.gallery_photos || [];
      const updatedGallery = currentGallery.filter((_, idx) => idx !== photoIndex);
      await updateCommunity(community.id, { gallery_photos: updatedGallery });
      toast.success("Photo deleted");
    } catch (err) {
      toast.error("Failed to delete photo");
    }
  };

  const extractEventPhotoUrls = (event) => {
    const raw = Array.isArray(event?.galleryImages) ? event.galleryImages : [];
    return raw
      .map((item) => (typeof item === 'string' ? item : item?.url || item?.src || ''))
      .filter((u) => typeof u === 'string' && u.trim().length > 0);
  };

  const handleGenerateFomoReel = async (event) => {
    const eventPhotos = extractEventPhotoUrls(event);
    if (eventPhotos.length === 0) {
      toast.info('Add photos or videos first 📸', 'Upload at least one photo or video from this event before posting an Event Recap.');
      return;
    }

    toast.info('Creating Event Recap...', 'Pulling event memories & attendees');
    
    // Pick up to 5 random photos from this event's gallery
    const shuffledPhotos = [...eventPhotos].sort(() => 0.5 - Math.random());
    const selectedPhotos = shuffledPhotos.slice(0, 5);
    
    // Pick up to 2 random RSVPs to tag
    const rsvps = eventRsvps[event.id] || [];
    const attendeesToTag = [...rsvps]
      .sort(() => 0.5 - Math.random())
      .slice(0, 2)
      .map(r => users.find(u => u.id === r.userId)?.name?.split(' ')[0] || 'Member')
      .map(name => `@${name}`);
      
    const tagsStr = attendeesToTag.length > 0 ? `Massive thanks to ${attendeesToTag.join(', ')} for bringing the energy to ${event.title}.` : `Massive thanks to everyone who brought the energy to ${event.title}!`;
    const fomoText = `🔥 WHAT A VIBE! 🔥\n\n${tagsStr}\n\nIf you missed it, you missed out! Make sure to RSVP to the next one! 🚀`;

    try {
      // Store array of image URLs as a JSON string in post.media
      const mediaPayload = JSON.stringify(selectedPhotos);
      await createFeedPost(communityId, fomoText, mediaPayload);
      toast.success('Event Recap Published!', 'Check the feed to see it live.');
      setActiveTab('feed');
    } catch (err) {
      toast.error('Failed to generate Reel', err.message);
    }
  };

  const handlePitchPost = async (text, mediaUrl = null) => {
    if (!text.trim() && !mediaUrl) return;
    try {
      await createFeedPost(communityId, text, mediaUrl);
      setNewPostText('');
      setNewPostMedia([]);
      toast.success('Post created!', 'Your post has been added to the feed.');
    } catch (err) {
      toast.error('Failed to post', err.message);
    }
  };

  const handlePitchExperience = (experience) => {
    setPitchExperienceTarget(experience);
    setPitchExperienceMessage('I think this would be really fun for us!');
  };

  const handleConfirmPitchExperience = (e) => {
    e.preventDefault();
    if (!pitchExperienceTarget) return;
    const experience = pitchExperienceTarget;
    const userMessage = pitchExperienceMessage.trim() || 'I think this would be really fun for us!';
    const pitchText = `🚀 **CAMPAIGN:** [${experience.id}]\n${userMessage}\n\n📍 Location: ${experience.location}\n⏱ Duration: ${experience.duration}\n💰 Price: £${experience.basePrice}\n\n*Click "I'm Interested" to support the idea!*`;
    handlePitchPost(pitchText, experience.image);
    setPitchExperienceTarget(null);
    setPitchExperienceMessage('');
    setActiveTab('feed');
  };

  const inviteParam = searchParams?.get('invite') || '';
  const hasValidInviteLink = Boolean(
    inviteParam &&
    community?.invite_code &&
    inviteParam.trim().toLowerCase() === String(community.invite_code).trim().toLowerCase()
  );
  const communityVisibilityMode = getCommunityVisibility(community);
  const isPendingMembership = Boolean(user?.pendingCommunities?.includes(communityId));
  const requiresJoinApproval = Boolean(
    !hasValidInviteLink && (community?.require_approval || communityVisibilityMode === 'private')
  );
  const canViewInnerContent = canViewCommunityContent(community, user, {
    isMember,
    validInvite: hasValidInviteLink,
  });
  const isPendingChapter = isCommunityPendingChapter(community);
  const isDeclinedChapter = isCommunityDeclinedChapter(community);
  const isDraftMode = isCommunityDraft(community);
  const isDirectoryMode = isCommunityDirectory(community);
  const hasPreviewParam = searchParams?.get('preview') === '1' || searchParams?.get('preview') === 'true';
  const canPreviewDraft = canViewDraftCommunity(community, user, { hasPreviewParam });
  const rawExternalUrl = community?.external_join_url || community?.website || community?.whatsapp_group || (community?.instagram_handle ? `https://instagram.com/${String(community.instagram_handle).replace(/^@/, '')}` : '');
  const directoryExternalUrl = rawExternalUrl
    ? (/^https?:\/\//i.test(rawExternalUrl) ? rawExternalUrl : `https://${rawExternalUrl}`)
    : '';
  const organiserLabel = community?.organiser_display_label || '';
  const parentFounderCommunity = community?.parent_community_id
    ? communities.find(c => c.id === community.parent_community_id)
    : null;
  const canPreviewUnpublishedChapter = canViewPendingChapter(community, user, communities);
  const canApproveThisChapter = isFoundingLeaderOfChapter(community, user, communities);

  // Private Draft Preview Gate: hidden from public unless creator/admin or ?preview=1 link
  if (isDraftMode && !canPreviewDraft) {
    return (
      <div className="view-profile" style={{ background: 'var(--surface-canvas)', minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div style={{ maxWidth: '460px', width: '100%', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '20px', padding: '32px 24px', textAlign: 'center' }}>
          <div style={{ width: '54px', height: '54px', borderRadius: '50%', background: 'rgba(245, 158, 11, 0.14)', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Clock size={26} />
          </div>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.45rem', color: 'var(--ink-primary)', margin: '0 0 10px 0' }}>
            Private Preview Draft
          </h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', lineHeight: 1.55, margin: '0 0 22px 0' }}>
            This community page is still in private draft mode and hasn&apos;t been published publicly yet.
          </p>
          <button
            onClick={() => navigate.push('/discover')}
            className="btn btn-primary interactive-press"
            style={{ width: '100%', padding: '12px 18px', borderRadius: '12px', fontSize: '0.9rem', fontWeight: 700, color: '#FFFFFF' }}
          >
            Explore Communities
          </button>
        </div>
      </div>
    );
  }

  // Strict Invite-Only Gate: hidden from anyone without membership or a valid ?invite= link
  if (isCommunityInviteOnly(community) && !canViewInnerContent) {
    return (
      <div className="view-profile" style={{ background: 'var(--surface-canvas)', minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div style={{ maxWidth: '460px', width: '100%', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '20px', padding: '32px 24px', textAlign: 'center' }}>
          <div style={{ width: '54px', height: '54px', borderRadius: '50%', background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Shield size={26} />
          </div>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.45rem', color: 'var(--ink-primary)', margin: '0 0 10px 0' }}>
            Invite-Only Community
          </h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', lineHeight: 1.55, margin: '0 0 22px 0' }}>
            <strong>{community.name}</strong> is a private invite-only group. Ask the organiser for their private invite link to view details and join.
          </p>
          <button
            onClick={() => navigate.push('/discover')}
            className="btn btn-primary interactive-press"
            style={{ width: '100%', padding: '12px 18px', borderRadius: '12px', fontSize: '0.9rem', fontWeight: 700, color: '#FFFFFF' }}
          >
            Explore Communities
          </button>
        </div>
      </div>
    );
  }

  if ((isPendingChapter || isDeclinedChapter) && !canPreviewUnpublishedChapter) {
    return (
      <div className="view-profile" style={{ background: 'var(--surface-canvas)', minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div style={{ maxWidth: '460px', width: '100%', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '20px', padding: '32px 24px', textAlign: 'center' }}>
          <div style={{ width: '54px', height: '54px', borderRadius: '50%', background: 'var(--brand-accent-soft)', color: 'var(--brand-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Clock size={26} />
          </div>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.5rem', color: 'var(--ink-primary)', margin: '0 0 10px 0' }}>
            {isPendingChapter ? 'Chapter Awaiting Founder Sign-Off' : 'Chapter Not Currently Active'}
          </h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.92rem', lineHeight: 1.55, margin: '0 0 22px 0' }}>
            {isPendingChapter
              ? `${community.name} has been submitted as a new local chapter${parentFounderCommunity ? ` of ${parentFounderCommunity.name}` : ''} and is currently being reviewed by the founding leader before going live.`
              : 'This chapter application is not active on More Community.'}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {parentFounderCommunity && (
              <button
                onClick={() => navigate.push(`/community/${getCommunitySlug(parentFounderCommunity, communities)}`)}
                className="btn btn-primary interactive-press"
                style={{ width: '100%', padding: '12px 18px', borderRadius: '12px', fontSize: '0.9rem', fontWeight: 700 }}
              >
                Visit {parentFounderCommunity.name}
              </button>
            )}
            <button
              onClick={() => navigate.push('/discover')}
              className="btn btn-outline interactive-press"
              style={{ width: '100%', padding: '11px 18px', borderRadius: '12px', fontSize: '0.88rem', fontWeight: 600 }}
            >
              Explore Active Communities
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="view-profile" style={{ background: 'var(--surface-canvas)', minHeight: '100dvh', paddingBottom: '80px', width: '100%' }}>
      {/* Private Draft Preview Banner for Organiser Inspection / Concierge Setup */}
      {isDraftMode && canPreviewDraft && (
        <div style={{
          position: 'sticky',
          top: 0,
          zIndex: 10000,
          background: '#B45309',
          color: '#FFFFFF',
          padding: '12px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          borderBottom: '1px solid rgba(255,255,255,0.2)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '240px' }}>
            <Clock size={18} color="#FFFFFF" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#FFFFFF' }}>
                🔒 Private Draft Preview — Hidden from Public Discover &amp; Map
              </div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.92)', marginTop: '2px' }}>
                Only visible via this preview link or to the setup team until published or claimed by the organiser.
              </div>
            </div>
          </div>
          {(isLeader || user?.isAdmin) && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={async () => {
                  await updateCommunity(community.id, { listing_mode: 'hosted' });
                  toast.success('Published Live! 🎉', `"${community.name}" is now live as a hosted community.`);
                }}
                className="interactive-press"
                style={{ background: '#FFFFFF', color: '#1C1915', border: 'none', padding: '7px 12px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer' }}
              >
                Publish Hosted ✓
              </button>
              <button
                type="button"
                onClick={async () => {
                  await updateCommunity(community.id, { listing_mode: 'directory' });
                  toast.success('Published as Directory Listing', `"${community.name}" is now visible in Discover & Map as a public directory listing.`);
                }}
                className="interactive-press"
                style={{ background: 'rgba(255,255,255,0.18)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.35)', padding: '7px 12px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
              >
                Publish Directory
              </button>
              <button
                type="button"
                onClick={() => {
                  const previewUrl = `${window.location.origin}/community/${getCommunitySlug(community, communities)}?preview=1`;
                  if (navigator.clipboard?.writeText) {
                    navigator.clipboard.writeText(previewUrl);
                    toast.success('Preview Link Copied! 🔗', 'Send this to the organiser to review before publishing.');
                  }
                }}
                className="interactive-press"
                style={{ background: 'rgba(0,0,0,0.25)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.28)', padding: '7px 11px', borderRadius: '8px', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
              >
                Copy Preview Link
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pending / Declined Chapter Preview Banner for Applicant & Founding Leader */}
      {(isPendingChapter || isDeclinedChapter) && canPreviewUnpublishedChapter && (
        <div style={{
          position: 'sticky',
          top: 0,
          zIndex: 10000,
          background: isPendingChapter ? '#B45309' : '#991B1B',
          color: '#FFFFFF',
          padding: '12px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          borderBottom: '1px solid rgba(255,255,255,0.2)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '240px' }}>
            <Clock size={18} color="#FFFFFF" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#FFFFFF' }}>
                {isPendingChapter ? 'Draft Preview — Awaiting Founder Sign-Off (Not Live Publicly)' : 'Chapter Application Declined (Hidden from Public)'}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.9)', marginTop: '2px' }}>
                {isPendingChapter
                  ? (canApproveThisChapter
                      ? `As the Founding Leader of ${parentFounderCommunity?.name || 'the parent community'}, review this chapter below and approve or decline.`
                      : `Only you and the Founding Leader of ${parentFounderCommunity?.name || 'the parent community'} can see this preview until approved.`)
                  : 'This chapter is hidden from public discovery and sister-chapter listings.'}
              </div>
            </div>
          </div>
          {isPendingChapter && canApproveThisChapter && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await approveChapter(community.id);
                    toast.success('Chapter Approved! 🎉', `"${community.name}" is now live in the chapter network.`);
                  } catch (err) {
                    toast.error('Approval failed', err?.message || 'Could not approve chapter. Please try again.');
                  }
                }}
                className="interactive-press"
                style={{ background: '#FFFFFF', color: '#1C1915', border: 'none', padding: '8px 14px', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 800, cursor: 'pointer' }}
              >
                Approve &amp; Publish ✓
              </button>
              <button
                type="button"
                onClick={async () => {
                  const confirmed = await confirm({
                    title: 'Decline chapter application?',
                    description: `"${community.name}" will be declined and remain hidden from the chapter network.`,
                    confirmLabel: 'Decline application',
                    tone: 'danger',
                  });
                  if (confirmed) {
                    try {
                      await declineChapter(community.id);
                      toast.info('Application Declined', `"${community.name}" will remain hidden.`);
                    } catch (err) {
                      toast.error('Update failed', err?.message || 'Could not decline chapter. Please try again.');
                    }
                  }
                }}
                className="interactive-press"
                style={{ background: 'rgba(0,0,0,0.25)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.35)', padding: '8px 12px', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer' }}
              >
                Decline
              </button>
            </div>
          )}
        </div>
      )}
      {/* Sticky Leader Admin Bar */}
      {isLeader && !isPendingChapter && !isDeclinedChapter && (
        <div style={{
          position: 'sticky',
          top: 0,
          zIndex: 9999,
          background: 'linear-gradient(90deg, #1B1B1B 0%, #D94628 100%)',
          borderBottom: '1.5px solid rgba(242, 114, 87,0.5)',
          boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
          padding: '10px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '1.15rem' }}>👑</span>
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.2 }}>
                Community Leader Mode
              </div>
              <div style={{ fontSize: '0.72rem', color: '#ccfbf1' }}>
                You are viewing the live public microsite for <strong>{community.name}</strong>
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              onClick={() => navigate.push(`/dashboard?community=${community.id}&edit=true`)}
              className="interactive-press"
              style={{
                background: '#ffffff',
                color: '#1B1B1B',
                border: 'none',
                padding: '7px 14px',
                borderRadius: '8px',
                fontSize: '0.78rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
              }}
            >
              <Edit3 size={14} /> Edit Microsite Profile
            </button>
            <button
              onClick={() => navigate.push(`/dashboard?community=${community.id}`)}
              className="interactive-press"
              style={{
                background: 'rgba(255,255,255,0.18)',
                color: '#ffffff',
                border: '1px solid rgba(255,255,255,0.35)',
                padding: '7px 14px',
                borderRadius: '8px',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <LayoutDashboard size={14} /> Leader Dashboard
            </button>
          </div>
        </div>
      )}
            <div className="microsite-container">
        
        {/* Navigation Bar */}
        <div className="community-nav-bar" style={{
          position: 'relative',
          padding: '14px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          zIndex: 100
        }}>
          <button
            className="interactive-press community-nav-btn"
            onClick={() => {
              if (typeof window !== 'undefined') {
                const ref = document.referrer || '';
                const sameHost = ref.includes(window.location.host);
                const isTrap = ref.includes('/login') || ref.includes('/create-community') || ref.includes('/onboarding');
                if (window.history.length <= 1 || !sameHost || isTrap) {
                  navigate.push('/discover');
                  return;
                }
              }
              navigate.back();
            }}
            title="Go Back"
            aria-label="Go Back"
          >
            <ChevronLeft size={20} />
          </button>

          {/* Centered More Community Logo */}
          <button
            type="button"
            onClick={() => navigate.push('/app')}
            aria-label="Go to More Community Home"
            className="interactive-press"
            style={{
              background: 'none',
              border: 'none',
              padding: '6px 12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '8px'
            }}
          >
            <img src="/logo.png" className="theme-invert" alt="More Community" style={{ height: '22px', display: 'block', pointerEvents: 'none' }} />
          </button>

          {/* Action buttons (Save, Share, Leader Panel) */}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {(() => {
              const isCommSaved = (savedItems || []).includes(community.id);
              return (
                <button
                  type="button"
                  onClick={() => {
                    if (isCommSaved) {
                      unsaveItem?.(community.id);
                      toast.info('Removed from Saved', `${community.name} removed from your shortlist.`);
                    } else {
                      saveItem?.(community.id);
                      toast.success('Saved to Shortlist ♥', `We'll highlight upcoming ${community.name} meetups on Home & Discover.`);
                    }
                  }}
                  className="interactive-press community-nav-btn"
                  style={isCommSaved ? { borderColor: '#dc2626', background: 'rgba(220, 38, 38, 0.14)', color: '#dc2626' } : undefined}
                  title={isCommSaved ? 'Saved — tap to remove' : 'Save Community'}
                  aria-label={isCommSaved ? 'Remove from Saved' : 'Save Community'}
                >
                  <Heart size={17} weight={isCommSaved ? 'fill' : 'regular'} />
                </button>
              );
            })()}
            <button
              onClick={handleShare}
              className="interactive-press community-nav-btn"
              title="Share Community"
              aria-label="Share Community"
            >
              <Share2 size={17} />
            </button>
            {isLeader && (
              <button
                className="interactive-press community-nav-btn"
                style={{ borderColor: 'var(--brand-accent)', color: 'var(--brand-accent)' }}
                onClick={() => navigate.push(`/dashboard?community=${community.id}`)}
                title="Leader Panel"
                aria-label="Leader Panel"
              >
                <Settings size={18} />
              </button>
            )}
          </div>
        </div>

        {/* Cinematic Framed Cover Card (Swipeable when club has multiple photos) */}
        {(() => {
          const primaryCover = community.cover_image || community.image || '';
          const heroImages = Array.from(
            new Set([
              ...(primaryCover ? [primaryCover] : []),
              ...(galleryPhotos || []).map((p) => (typeof p === 'string' ? p : p?.url)).filter(Boolean),
            ])
          ).slice(0, 6);
          const safeIdx = heroImages.length > 0 ? heroSlideIdx % heroImages.length : 0;
          const activeHeroUrl = heroImages[safeIdx] || '';
          const hasMultipleHero = heroImages.length > 1;
          const stepHero = (delta) => {
            if (!hasMultipleHero) return;
            setHeroSlideIdx((prev) => (prev + delta + heroImages.length) % heroImages.length);
          };

          return (
            <div style={{ padding: '0 20px', marginBottom: '22px' }}>
              <div
                className="community-cover-card"
                onTouchStart={(e) => {
                  if (!hasMultipleHero) return;
                  heroTouchStartXRef.current = e.touches?.[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  if (!hasMultipleHero || heroTouchStartXRef.current === null) return;
                  const endX = e.changedTouches?.[0]?.clientX ?? heroTouchStartXRef.current;
                  const diff = heroTouchStartXRef.current - endX;
                  heroTouchStartXRef.current = null;
                  if (Math.abs(diff) > 40) stepHero(diff > 0 ? 1 : -1);
                }}
                style={{
                  backgroundImage: activeHeroUrl
                    ? `url("${activeHeroUrl}")`
                    : `linear-gradient(135deg, #C85A32 0%, #1B1B1B 100%)`,
                  transition: 'background-image 0.25s ease',
                }}
              >
                {/* Subtle atmospheric vignette */}
                <div style={{
                  position: 'absolute', inset: 0,
                  background: 'linear-gradient(to bottom, rgba(0,0,0,0.22) 0%, transparent 45%, rgba(18, 18, 18, 0.42) 100%)'
                }} />

                {/* Clean Top Badges — max 2 so the photo breathes */}
                <div style={{ position: 'absolute', top: '16px', left: '16px', right: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', zIndex: 2 }}>
                  <span style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    background: 'rgba(18, 18, 18, 0.72)',
                    backdropFilter: 'blur(8px)',
                    color: '#F4F1EA',
                    padding: '5px 12px',
                    borderRadius: '99px',
                    border: '1px solid rgba(244, 241, 234, 0.2)',
                    letterSpacing: '0.03em'
                  }}>
                    {community.category || (community.tags && community.tags[0]) || 'Community'}
                  </span>

                  {(() => {
                    const effIns = getEffectiveInsurance(community, communities);
                    if (!effIns.insured) return null;
                    return (
                      <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        background: 'rgba(38, 94, 79, 0.90)',
                        backdropFilter: 'blur(8px)',
                        color: '#F4F1EA',
                        padding: '5px 11px',
                        borderRadius: '99px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        border: '1px solid rgba(244, 241, 234, 0.2)'
                      }}>
                        <Shield size={12} color="#F4F1EA" />{' '}
                        {effIns.source === 'parent_umbrella'
                          ? `Insured via ${effIns.parentName || 'Parent Network'} PLI`
                          : 'Insured Host (PLI)'}
                      </div>
                    );
                  })()}
                </div>

                {/* Swipe Controls & Dots when club has multiple showcase photos */}
                {hasMultipleHero && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); stepHero(-1); }}
                      aria-label="Previous photo"
                      className="interactive-press"
                      style={{
                        position: 'absolute',
                        left: '12px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        zIndex: 3,
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        background: 'rgba(18, 18, 18, 0.58)',
                        backdropFilter: 'blur(8px)',
                        border: '1px solid rgba(255, 255, 255, 0.22)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); stepHero(1); }}
                      aria-label="Next photo"
                      className="interactive-press"
                      style={{
                        position: 'absolute',
                        right: '12px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        zIndex: 3,
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        background: 'rgba(18, 18, 18, 0.58)',
                        backdropFilter: 'blur(8px)',
                        border: '1px solid rgba(255, 255, 255, 0.22)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <ChevronRight size={18} />
                    </button>
                    <div
                      style={{
                        position: 'absolute',
                        bottom: '12px',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 3,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '5px 10px',
                        borderRadius: '99px',
                        background: 'rgba(18, 18, 18, 0.56)',
                        backdropFilter: 'blur(8px)',
                      }}
                    >
                      {heroImages.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setHeroSlideIdx(idx); }}
                          aria-label={`View photo ${idx + 1}`}
                          style={{
                            width: idx === safeIdx ? '16px' : '6px',
                            height: '6px',
                            borderRadius: '99px',
                            border: 'none',
                            padding: 0,
                            background: idx === safeIdx ? '#FFFFFF' : 'rgba(255,255,255,0.45)',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                          }}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })()}

        {/* Community Identity, Optional Club Logo Badge, Single Editorial Meta Line & Compact Host Byline */}
        <div style={{ padding: '0 20px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '0 0 8px 0', flexWrap: 'wrap' }}>
            {community.logo_url && (
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '13px',
                  background: '#FFFFFF',
                  border: '1px solid var(--hairline-border-strong)',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                <img
                  src={community.logo_url}
                  alt={`${community.name} logo`}
                  style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                />
              </div>
            )}
            <h1 className="community-hero-title" style={{ fontFamily: 'var(--font-heading)', fontSize: 'clamp(1.8rem, 4vw, 2.4rem)', color: 'var(--ink-primary)', margin: 0, lineHeight: 1.12, fontWeight: 700, letterSpacing: '-0.025em' }}>
              {community.name}
            </h1>
            {community.verified && <BadgeCheck size={24} color="var(--brand-secondary)" style={{ flexShrink: 0 }} />}
            {isDirectoryMode && (
              <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '4px 10px', borderRadius: '99px', background: 'rgba(56, 189, 248, 0.14)', border: '1px solid rgba(56, 189, 248, 0.35)', color: '#38bdf8' }}>
                Directory Listing
              </span>
            )}
            <InfoExplainer explainerKey="page_community" size={14} />
          </div>

          {/* Single clean editorial meta strip */}
          <div className="community-hero-meta" style={{ display: 'flex', gap: '6px 14px', fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <MapPin size={14} color="var(--brand-accent)" /> {cleanLocationName(community.location_name) || 'Tunbridge Wells'}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <Users size={14} color="var(--ink-muted)" /> {community.members || memberList.length || 1} {(community.members || memberList.length || 1) === 1 ? 'member' : 'members'}
            </span>
            {community.activity_level && (
              <span>{community.activity_level === 'Very Active' ? 'Weekly' : community.activity_level === 'Active' ? 'Fortnightly' : 'Casual'}</span>
            )}
            <span style={{ fontWeight: 700, color: 'var(--teal-300)' }}>
              {Number(community.subscription_price || 0) > 0 ? `£${community.subscription_price}/month` : 'Free to Join'}
            </span>
          </div>

          {/* Sleek Single-Line Host Byline (adapts cleanly for Directory Listings vs Hosted Clubs) */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '12px 0',
            borderTop: '1px solid var(--hairline-border)',
            borderBottom: '1px solid var(--hairline-border)',
            flexWrap: 'wrap'
          }}>
            {isDirectoryMode ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: 'rgba(56, 189, 248, 0.15)', border: '1px solid rgba(56, 189, 248, 0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8', flexShrink: 0 }}>
                    <Globe size={17} />
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', minWidth: 0 }}>
                    <strong style={{ color: 'var(--ink-primary)' }}>
                      {organiserLabel || 'Public Directory Listing'}
                    </strong>
                    <span> · Run independently outside More Community</span>
                  </div>
                </div>
                {directoryExternalUrl && (
                  <a
                    href={directoryExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackDirectoryClick?.(community.id)}
                    className="btn btn-outline interactive-press"
                    style={{ padding: '7px 14px', borderRadius: '99px', fontSize: '0.8rem', fontWeight: 700, display: 'inline-flex', gap: '6px', alignItems: 'center', flexShrink: 0, textDecoration: 'none', color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.45)' }}
                  >
                    <ExternalLink size={14} /> Official Site / Join
                  </a>
                )}
              </>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <img
                      src={resolveUserAvatar(leaderUser, community.name)}
                      alt="Organiser"
                      onClick={() => leaderUser && navigate.push(`/profile/${leaderUser.id}`)}
                      style={{ width: '34px', height: '34px', borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--surface-canvas)', cursor: leaderUser ? 'pointer' : 'default' }}
                    />
                    {coHostUsers.slice(0, 2).map((coHost) => (
                      <img
                        key={coHost.id}
                        src={resolveUserAvatar(coHost, 'Co-Host')}
                        alt={coHost.name}
                        onClick={() => navigate.push(`/profile/${coHost.id}`)}
                        style={{ width: '30px', height: '30px', borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--surface-canvas)', marginLeft: '-10px', cursor: 'pointer' }}
                        title={`Co-Host: ${coHost.name}`}
                      />
                    ))}
                  </div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', minWidth: 0 }}>
                    <span>Hosted by </span>
                    <strong
                      onClick={() => leaderUser && !organiserLabel && navigate.push(`/profile/${leaderUser.id}`)}
                      style={{ color: 'var(--ink-primary)', cursor: leaderUser && !organiserLabel ? 'pointer' : 'default' }}
                    >
                      {organiserLabel || leaderUser?.name || 'Community Team'}
                    </strong>
                    {coHostUsers.length > 0 && !organiserLabel && (
                      <span style={{ color: 'var(--ink-muted)' }}> + {coHostUsers.length} co-host{coHostUsers.length > 1 ? 's' : ''}</span>
                    )}
                    {isLeader && (
                      <span
                        onClick={() => navigate.push(`/dashboard?community=${community.id}&tab=people`)}
                        style={{ marginLeft: '10px', fontSize: '0.76rem', color: 'var(--teal-300)', cursor: 'pointer', fontWeight: 600, textDecoration: 'underline' }}
                      >
                        + Add Co-Host
                      </span>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => leaderUser && navigate.push(`/chat/dm/${leaderUser.id}`)}
                  className="btn btn-outline interactive-press"
                  style={{ padding: '7px 14px', borderRadius: '99px', fontSize: '0.8rem', fontWeight: 600, display: 'inline-flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}
                >
                  <MessageCircle size={14} /> Message Host
                </button>
              </>
            )}
          </div>

          {/* Mobile & Tablet Above-the-Fold Join + Facepile Bar (< 960px where Desktop Sidebar is hidden) */}
          <div
            className="community-mobile-join-bar"
            style={{
              marginTop: '14px',
              padding: '12px 14px',
              borderRadius: '16px',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              onClick={() => canViewInnerContent && setActiveTab('members')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: canViewInnerContent ? 'pointer' : 'default',
                textAlign: 'left',
              }}
            >
              {memberList.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  {memberList.slice(0, 4).map((m, idx) => (
                    <img
                      key={m.id || idx}
                      src={resolveUserAvatar(m, m.name)}
                      alt={m.name || 'Member'}
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        objectFit: 'cover',
                        border: '2px solid var(--surface-card)',
                        marginLeft: idx === 0 ? 0 : '-8px',
                      }}
                    />
                  ))}
                </div>
              )}
              <div>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-primary)', lineHeight: 1.2 }}>
                  {community.members || memberList.length || 1} local {(community.members || memberList.length || 1) === 1 ? 'member' : 'members'}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                  {Number(community.subscription_price || 0) > 0
                    ? `£${community.subscription_price}/month · Cancel anytime`
                    : 'Free to join · Solo-friendly'}
                </div>
              </div>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 auto', justifyContent: 'flex-end' }}>
              {isMember ? (
                <>
                  <span style={{
                    padding: '9px 14px',
                    borderRadius: '12px',
                    background: 'var(--brand-accent-soft)',
                    border: '1px solid rgba(235, 87, 56, 0.3)',
                    color: 'var(--teal-300)',
                    fontSize: '0.82rem',
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                  }}>
                    ✓ Member
                  </span>
                  {community.whatsapp_group && (
                    <a
                      href={community.whatsapp_group.startsWith('http') ? community.whatsapp_group : `https://${community.whatsapp_group}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="interactive-press"
                      style={{
                        padding: '9px 13px',
                        borderRadius: '12px',
                        background: 'var(--brand-secondary)',
                        color: '#FFFFFF',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <MessageCircle size={14} /> WhatsApp
                    </a>
                  )}
                </>
              ) : isPendingMembership ? (
                <span style={{
                  padding: '9px 14px',
                  borderRadius: '12px',
                  background: 'rgba(245, 158, 11, 0.14)',
                  border: '1px solid rgba(245, 158, 11, 0.38)',
                  color: '#d97706',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  whiteSpace: 'nowrap',
                }}>
                  ⏳ Request Pending
                </span>
              ) : (
                <button
                  type="button"
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleJoinLeave(); }}
                  className="btn btn-primary interactive-press"
                  style={{
                    padding: '10px 18px',
                    borderRadius: '12px',
                    fontSize: '0.86rem',
                    fontWeight: 800,
                    color: '#FFFFFF',
                    whiteSpace: 'nowrap',
                    boxShadow: '0 4px 14px rgba(235, 87, 56, 0.28)',
                  }}
                >
                  {requiresJoinApproval
                    ? (!user?.id ? 'Sign In to Request' : 'Request to Join')
                    : Number(community.subscription_price || 0) > 0
                      ? (!user?.id ? `Sign In · £${community.subscription_price}/mo` : `Join · £${community.subscription_price}/mo`)
                      : (!user?.id ? 'Sign In to Join Free' : 'Join Free')}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Responsive Layout Grid (2 Columns on Desktop) */}
        <div className="community-layout-grid">
          {/* Main Left Content Column */}
          <div className="community-main-column" style={{ minWidth: 0, maxWidth: '100%' }}>
{/* ===== TAB NAVIGATION ===== */}
      <div style={{ padding: 0, marginBottom: '20px', overflow: 'hidden', maxWidth: '100%' }}>
        <div role="tablist" aria-label="Community sections" style={{ 
          display: 'flex', 
          gap: '8px', 
          overflowX: 'auto', 
          WebkitOverflowScrolling: 'touch',
          scrollbarWidth: 'none', // Firefox
          msOverflowStyle: 'none', // IE and Edge
          paddingBottom: '8px',
          paddingTop: '4px',
        }} className="no-scrollbar">
          {[
            { id: 'overview', label: 'Overview', Icon: Compass },
            { id: 'events', label: `Events (${upcomingEvents.length})`, Icon: Calendar },
            { id: 'feed', label: 'Chat & Photos', Icon: MessageSquare },
            { id: 'members', label: `Members (${memberList.length || 1})`, Icon: Users }
          ].map(tab => (
            <button 
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`interactive-press community-tab-pill ${activeTab === tab.id ? 'active' : ''}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 16px', 
                borderRadius: '100px', 
                border: '1px solid',
                borderColor: activeTab === tab.id ? 'var(--brand-accent)' : 'var(--hairline-border-strong)',
                background: activeTab === tab.id ? 'var(--brand-accent)' : 'var(--surface-card)',
                color: activeTab === tab.id ? '#FFFFFF' : 'var(--ink-secondary)',
                fontWeight: 600, 
                fontSize: '0.85rem', 
                cursor: 'pointer', 
                whiteSpace: 'nowrap',
                transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                boxShadow: activeTab === tab.id ? '0 4px 12px rgba(235, 87, 56,0.1)' : 'none'
              }}
            >
              <tab.Icon size={16} style={{ opacity: activeTab === tab.id ? 1 : 0.7 }} />
              {tab.label}
            </button>
          ))}
        </div>
        <style dangerouslySetInnerHTML={{__html: `
          .no-scrollbar::-webkit-scrollbar {
            display: none;
          }
        `}} />
      </div>

      {/* ===== HIGHLIGHTS STORY RINGS ===== */}
      {community?.highlights && community.highlights.length > 0 && (
        <div style={{ padding: '0 20px 24px 20px', display: 'flex', gap: '16px', overflowX: 'auto', scrollSnapType: 'x mandatory' }} className="no-scrollbar">
          {/* Upload Button */}
          {isLeader && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', cursor: 'pointer', flexShrink: 0 }} onClick={() => setShowUploader(true)}>
              <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(255,255,255,0.05)', border: '2px dashed rgba(235, 87, 56,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                <Plus size={24} color="var(--teal-400)" />
                <div style={{ position: 'absolute', bottom: '-4px', right: '-4px', background: 'var(--teal-500)', borderRadius: '50%', padding: '4px', border: '2px solid var(--slate-950)' }}>
                  <Video size={10} color="#000" />
                </div>
              </div>
              <span style={{ fontSize: '0.75rem', color: 'var(--slate-300)', fontWeight: 500 }}>Add</span>
            </div>
          )}

          {/* Highlight Rings */}
          {community.highlights.map((highlight, idx) => (
            <div key={highlight.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', cursor: 'pointer', flexShrink: 0 }} onClick={() => setShowReelViewer(idx)}>
              <div style={{ width: '64px', height: '64px', borderRadius: '50%', padding: '2px', background: 'linear-gradient(45deg, var(--teal-400), var(--blue-500))' }}>
                <div style={{ width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', border: '2px solid var(--slate-950)', background: '#000', position: 'relative' }}>
                  <video src={highlight.url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted playsInline />
                  <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.2)' }} />
                  <Play size={16} color="rgba(255,255,255,0.8)" style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }} />
                </div>
              </div>
              <span style={{ fontSize: '0.75rem', color: 'var(--slate-300)', fontWeight: 500, maxWidth: '64px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{highlight.title || 'Highlight'}</span>
            </div>
          ))}
        </div>
      )}

      <div style={{ padding: 0, minWidth: 0, maxWidth: '100%' }}>

        {/* ===== FEED & PHOTOS TAB ===== */}
        {(activeTab === 'feed' || activeTab === 'photos') && (
          <>
            {renderPollsSection()}
            {(isMember || isLeader) && (
              <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px', padding: '14px', marginBottom: '16px', maxWidth: '100%', boxSizing: 'border-box' }}>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                  <img src={resolveUserAvatar(user)} alt="You" style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <textarea 
                      placeholder="Share something with the community..." 
                      value={newPostText}
                      onChange={e => setNewPostText(e.target.value)}
                      style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--ink-primary)', resize: 'none', outline: 'none', minHeight: '58px', fontFamily: 'inherit', fontSize: '0.94rem', boxSizing: 'border-box' }}
                    />
                    <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', marginBottom: '4px' }}>Supports **bold**, *italics*, and [links](http...)</div>
                  </div>
                </div>

                {newPostMedia.length > 0 && (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
                    {newPostMedia.map((file, idx) => (
                      <div key={`${file.name}-${idx}`} style={{ position: 'relative', display: 'inline-block' }}>
                        {file.type.startsWith('video/') ? (
                          <video src={URL.createObjectURL(file)} muted playsInline style={{ width: '76px', height: '76px', borderRadius: '10px', objectFit: 'cover', background: '#000' }} />
                        ) : (
                          <img src={URL.createObjectURL(file)} alt={`Preview ${idx + 1}`} style={{ width: '76px', height: '76px', borderRadius: '10px', objectFit: 'cover' }} />
                        )}
                        <button
                          type="button"
                          onClick={() => setNewPostMedia((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Remove item"
                          style={{ position: 'absolute', top: '-6px', right: '-6px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-primary)', width: '21px', height: '21px', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 700 }}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--hairline-border)' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', minWidth: 0, flex: '1 1 auto' }}>
                    <label className="interactive-press" style={{ cursor: 'pointer', color: 'var(--ink-secondary)', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', padding: '6px 10px', borderRadius: '99px', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                      <input
                        type="file"
                        accept="image/*,video/*"
                        multiple
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          const picked = Array.from(e.target.files || []);
                          if (picked.length > 0) {
                            setNewPostMedia((prev) => [...prev, ...picked].slice(0, 10));
                          }
                          e.target.value = '';
                        }}
                      />
                      <ImageIcon size={14} /> {newPostMedia.length > 0 ? `Media (${newPostMedia.length})` : 'Photos / Videos'}
                    </label>
                    <div style={{ position: 'relative', display: 'inline-flex' }}>
                      <button type="button" onClick={() => setShowPostEmojiPicker(!showPostEmojiPicker)} className="interactive-press" style={{ background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', padding: '6px 10px', borderRadius: '99px', color: showPostEmojiPicker ? 'var(--brand-accent)' : 'var(--ink-secondary)', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                        <Smile size={14} /> Emoji
                      </button>
                      {showPostEmojiPicker && (
                        <div style={{ position: 'absolute', top: '100%', left: '0', zIndex: 100, paddingTop: '8px', maxWidth: 'calc(100vw - 48px)' }}>
                          <EmojiPicker onEmojiClick={(e) => { setNewPostText(prev => prev + e.emoji); setShowPostEmojiPicker(false); }} theme={theme === 'light' ? 'light' : 'dark'} width={280} height={360} />
                        </div>
                      )}
                    </div>
                    {isLeader && (
                      <>
                        <label className="interactive-press" style={{ cursor: 'pointer', color: isAnnouncement ? '#f59e0b' : 'var(--ink-secondary)', background: isAnnouncement ? 'rgba(245, 158, 11, 0.12)' : 'var(--surface-elevated)', border: isAnnouncement ? '1px solid rgba(245, 158, 11, 0.35)' : '1px solid var(--hairline-border)', padding: '6px 10px', borderRadius: '99px', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', fontWeight: 600, transition: 'all 0.2s', whiteSpace: 'nowrap' }}>
                          <input type="checkbox" checked={isAnnouncement} onChange={e => setIsAnnouncement(e.target.checked)} style={{ display: 'none' }} />
                          <Megaphone size={14} /> Announce
                        </label>
                        {isAnnouncement && (
                          <label className="interactive-press" style={{ cursor: 'pointer', color: isPinned ? 'var(--brand-accent)' : 'var(--ink-secondary)', background: isPinned ? 'rgba(235, 87, 56, 0.12)' : 'var(--surface-elevated)', border: isPinned ? '1px solid rgba(235, 87, 56, 0.35)' : '1px solid var(--hairline-border)', padding: '6px 10px', borderRadius: '99px', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', fontWeight: 600, transition: 'all 0.2s', whiteSpace: 'nowrap' }}>
                            <input type="checkbox" checked={isPinned} onChange={e => setIsPinned(e.target.checked)} style={{ display: 'none' }} />
                            <MapPin size={14} style={{ transform: 'rotate(45deg)' }} /> Pin
                          </label>
                        )}
                      </>
                    )}
                  </div>
                  <button onClick={() => handleCreatePost()} disabled={isPublishingPost || (!newPostText.trim() && newPostMedia.length === 0)} className="btn btn-primary" style={{ padding: '7px 18px', fontSize: '0.82rem', fontWeight: 700, borderRadius: '99px', marginLeft: 'auto', flexShrink: 0, opacity: isPublishingPost ? 0.65 : 1 }}>
                    {isPublishingPost ? 'Posting...' : 'Post'}
                  </button>
                </div>
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {communityFeed.length > 0 ? [...communityFeed].sort((a, b) => {
                const aPinned = Boolean(a.is_pinned || a.isPinned);
                const bPinned = Boolean(b.is_pinned || b.isPinned);
                if (aPinned && !bPinned) return -1;
                if (!aPinned && bPinned) return 1;
                return new Date(b.createdAt || b.created_at || b.timestamp || 0).getTime() - new Date(a.createdAt || a.created_at || a.timestamp || 0).getTime();
              }).map(post => {
                const author = users.find(u => u.id === post.authorId) || leaderUser;
                const isCampaign = post.text?.includes('🚀 **CAMPAIGN:**');
                const isSuggestion = post.text?.includes('💡 **SUGGESTION:**');
                const isReview = post.text?.startsWith('⭐️⭐️⭐️⭐️⭐️');
                
                let wrapperStyle = { background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px', overflow: 'hidden' };
                if (isCampaign) {
                  wrapperStyle = { background: 'var(--slate-900)', border: '1px solid rgba(235, 87, 56,0.3)', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 20px rgba(235, 87, 56,0.05)' };
                } else if (isSuggestion) {
                  wrapperStyle = { background: 'var(--slate-900)', border: '1px solid rgba(245,158,11,0.2)', borderLeft: '4px solid var(--amber-500)', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 20px rgba(245,158,11,0.05)' };
                } else if (isReview) {
                  wrapperStyle = { background: 'linear-gradient(135deg, rgba(235, 87, 56,0.1), rgba(27, 27, 27,1))', border: '1px solid rgba(235, 87, 56,0.2)', borderRadius: '16px', overflow: 'hidden' };
                } else if (post.is_announcement || post.isAnnouncement) {
                  wrapperStyle = { background: 'var(--slate-900)', border: '1px solid rgba(245,158,11,0.4)', borderRadius: '16px', overflow: 'hidden', position: 'relative' };
                }

                return (
                  <div key={post.id} style={wrapperStyle}>
                    {(post.is_announcement || post.isAnnouncement) && (
                      <div style={{ background: 'rgba(245,158,11,0.1)', color: 'var(--amber-400)', padding: '6px 16px', fontSize: '0.75rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', borderBottom: '1px solid rgba(245,158,11,0.1)' }}>
                        <Megaphone size={14} /> ANNOUNCEMENT
                        {post.is_pinned && <MapPin size={12} style={{ marginLeft: 'auto', transform: 'rotate(45deg)' }} />}
                      </div>
                    )}
                    <div style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <img onClick={() => author && navigate.push(`/profile/${author.id}`)} src={resolveUserAvatar(author)} alt={author?.name} style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', cursor: author ? 'pointer' : 'default' }} />
                      <div style={{ flex: 1 }}>
                        <div onClick={() => author && navigate.push(`/profile/${author.id}`)} style={{ fontWeight: 600, color: 'var(--white)', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '6px', cursor: author ? 'pointer' : 'default' }}>
                          {author?.name || 'Community Leader'}
                          {post.text?.includes('💡 **SUGGESTION:**') && (
                            <span style={{ fontSize: '0.65rem', background: 'rgba(234,179,8,0.2)', color: 'var(--yellow-400)', padding: '2px 6px', borderRadius: '6px', fontWeight: 700, textTransform: 'uppercase' }}>Idea</span>
                          )}
                          {community.leader_id === author?.id && (
                            <span style={{ fontSize: '0.65rem', background: 'var(--teal-500)', color: '#FFFFFF', padding: '2px 6px', borderRadius: '6px', fontWeight: 700, textTransform: 'uppercase' }}>Leader</span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--slate-400)' }}>
                          {(post.createdAt || post.created_at || post.timestamp) && !isNaN(new Date(post.createdAt || post.created_at || post.timestamp).getTime()) 
                            ? new Date(post.createdAt || post.created_at || post.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                            : 'Recently'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        {(isLeader || post.authorId === user?.id) && (
                          <button
                            type="button"
                            aria-label="Delete post"
                            onClick={async () => {
                              const ok = await confirm({
                                title: 'Delete this post?',
                                description: 'This permanently removes the post and its comments.',
                                confirmLabel: 'Delete post',
                                tone: 'danger',
                              });
                              if (!ok) return;
                              try {
                                await deleteFeedPost(post.id);
                                toast.success('Post removed', 'Deleted from the community feed.');
                              } catch (err) {
                                toast.error('Could not delete post', err?.message || 'Please try again.');
                              }
                            }}
                            className="interactive-press"
                            style={{ background: 'none', border: 'none', color: 'var(--rose-400)', cursor: 'pointer', padding: '4px' }}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                        {post.authorId !== user?.id && (
                          <button
                            type="button"
                            aria-label="Report post"
                            onClick={async () => {
                              if (!user?.id) {
                                toast.info('Sign in required', 'Please sign in to report a post.');
                                navigate.push(`/login?redirect=/community/${communityId}?tab=feed`);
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
                                const [{ reportMemberAction }, { data: sessionData }] = await Promise.all([
                                  import('../../../src/lib/actions'),
                                  supabase.auth.getSession(),
                                ]);
                                if (!sessionData?.session?.access_token) throw new Error('Please sign in again.');
                                const snippet = String(post.text || '').trim().slice(0, 140);
                                await reportMemberAction(
                                  post.authorId,
                                  communityId,
                                  `Reported community post ${post.id}: "${snippet || '(media post)'}"`,
                                  sessionData.session.access_token
                                );
                                toast.success('Report submitted', 'Thank you for keeping the community safe.');
                              } catch (err) {
                                toast.error('Could not submit report', err?.message || 'Please try again.');
                              }
                            }}
                            className="interactive-press"
                            style={{ background: 'none', border: 'none', color: 'var(--slate-400)', cursor: 'pointer', padding: '4px' }}
                          >
                            <Flag size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                    
                    <div style={{ padding: '0 16px 12px', color: 'var(--slate-200)', fontSize: '0.95rem', lineHeight: 1.5 }}>
                      {(() => {
                        let campaignExp = null;
                        let campaignText = post.text;
                        
                        if (isCampaign) {
                          const match = post.text.match(/🚀 \*\*CAMPAIGN:\*\* \[([a-zA-Z0-9-]+)\]/);
                          if (match) {
                            campaignExp = experiences.find(e => e.id === match[1]);
                            campaignText = post.text.replace(/🚀 \*\*CAMPAIGN:\*\* \[([a-zA-Z0-9-]+)\]\n/, '');
                          }
                        } else if (isSuggestion) {
                          campaignText = post.text.replace('💡 **SUGGESTION:**', '').trim();
                        } else if (isReview) {
                          campaignText = post.text.split('review: "')[1]?.slice(0, -1) || post.text;
                        }
                        
                        if (isCampaign && campaignExp) {
                          const votes = post.likes || 0;
                          const threshold = 20;
                          const progress = Math.min((votes / threshold) * 100, 100);
                          return (
                            <div style={{ padding: '0px', marginBottom: '16px' }}>
                              <div style={{ display: 'flex', gap: '12px' }}>
                                <img src={campaignExp.image} alt="" style={{ width: '60px', height: '60px', borderRadius: '8px', objectFit: 'cover' }} />
                                <div>
                                  <div style={{ fontWeight: 700, color: 'var(--white)', fontSize: '1rem', marginBottom: '4px' }}>{campaignExp.title}</div>
                                  <div style={{ fontSize: '0.8rem', color: 'var(--slate-400)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span><MapPin size={12} style={{ display: 'inline', marginRight: '2px' }} /> {campaignExp.location}</span>
                                  </div>
                                </div>
                              </div>
                              <div style={{ marginTop: '16px' }}>
                                <button onClick={() => navigate.push(`/experiences/${campaignExp.id}`)} className="interactive-press" style={{ width: '100%', marginBottom: '16px', padding: '8px', borderRadius: '8px', fontSize: '0.85rem', color: 'var(--teal-400)', background: 'rgba(235, 87, 56,0.1)', border: '1px solid rgba(235, 87, 56,0.3)', cursor: 'pointer', fontWeight: 600 }}>
                                  View Experience Details
                                </button>
                                <p style={{ color: 'var(--slate-200)', fontSize: '0.95rem', lineHeight: 1.5, margin: '0 0 12px 0' }}>{campaignText}</p>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--slate-300)', marginBottom: '6px', fontWeight: 600 }}>
                                  <span>Campaign Progress</span>
                                  <span>{votes} / {threshold} Interested</span>
                                </div>
                                <div style={{ height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', overflow: 'hidden' }}>
                                  <div style={{ width: `${progress}%`, height: '100%', background: 'var(--teal-500)', transition: 'width 0.5s ease' }} />
                                </div>
                                {progress >= 100 && (
                                  <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    <div style={{ fontSize: '0.8rem', color: 'var(--yellow-400)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                                      <Sparkles size={14} /> Goal Reached! Waiting for Leader to schedule.
                                    </div>
                                    {isLeader && (
                                      <button onClick={() => navigate.push(`/dashboard?community=${communityId}&tab=events`)} className="btn btn-primary interactive-press" style={{ padding: '6px 12px', fontSize: '0.8rem', width: 'fit-content', borderRadius: '8px' }}>
                                        Set Date & Schedule
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        } else if (isSuggestion) {
                          return (
                            <div style={{ padding: '0px', marginBottom: '16px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: 'var(--amber-400)', fontWeight: 700, fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                <Lightbulb size={16} /> Community Suggestion
                              </div>
                              <p style={{ color: 'var(--white)', fontSize: '1.05rem', lineHeight: 1.5, margin: 0, fontWeight: 500 }}>{campaignText}</p>
                            </div>
                          );
                        } else if (isReview) {
                          return (
                            <div style={{ padding: '0px', marginBottom: '16px' }}>
                              <div style={{ display: 'flex', gap: '4px', color: 'var(--yellow-400)', marginBottom: '12px' }}>
                                {[1,2,3,4,5].map(i => <Star key={i} size={14} weight="fill" />)}
                              </div>
                              <p style={{ color: 'var(--white)', fontSize: '1.05rem', lineHeight: 1.5, margin: 0, fontStyle: 'italic' }}>"{campaignText}"</p>
                            </div>
                          );
                        } else {
                          return (
                            <ReactMarkdown 
                              components={{
                                a: ({node, ...props}) => <a style={{ color: 'var(--teal-400)', textDecoration: 'underline' }} {...props} />,
                                p: ({node, ...props}) => <p style={{ margin: 0, padding: 0 }} {...props} />
                              }}
                            >
                              {post.text}
                            </ReactMarkdown>
                          );
                        }
                      })()}
                    </div>

                    {(() => {
                      if (!post.media) return null;
                      
                      let mediaArr = [post.media];
                      try {
                        const parsed = JSON.parse(post.media);
                        if (Array.isArray(parsed)) mediaArr = parsed;
                      } catch (e) {
                        // Not JSON, assume it's a single URL
                      }
                      
                      const renderMediaTile = (url, altLabel, tileStyle) => (
                        isVideoUrl(url) ? (
                          <video src={url} controls playsInline style={{ ...tileStyle, background: '#000' }} />
                        ) : (
                          <img src={url} alt={altLabel} style={tileStyle} />
                        )
                      );

                      if (mediaArr.length > 1) {
                        return (
                          <div style={{ width: '100%', display: 'grid', gridTemplateColumns: mediaArr.length === 2 ? '1fr 1fr' : 'repeat(auto-fill, minmax(150px, 1fr))', gap: '4px', background: 'var(--slate-950)', padding: '2px' }}>
                            {mediaArr.slice(0, 6).map((mUrl, mIdx) => (
                              <div key={mIdx} style={{ position: 'relative', height: mediaArr.length === 2 ? '240px' : '170px', overflow: 'hidden', borderRadius: '6px' }}>
                                {renderMediaTile(mUrl, `Post media ${mIdx + 1}`, { width: '100%', height: '100%', objectFit: 'cover', display: 'block' })}
                                {mIdx === 5 && mediaArr.length > 6 && (
                                  <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.58)', color: '#FFFFFF', fontSize: '1.1rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
                                    +{mediaArr.length - 6}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        );
                      }
                      
                      return post.media && !post.media.startsWith('{') && !post.media.startsWith('[') && (
                        <div style={{ width: '100%', background: 'var(--slate-900)' }}>
                          {post.media.match(/\.(mp4|mov|webm)(\?.*)?$/i) ? (
                            <video src={post.media} controls style={{ width: '100%', maxHeight: '400px', objectFit: 'contain' }} />
                          ) : (
                            <img src={post.media} alt="Post media" style={{ width: '100%', maxHeight: '400px', objectFit: 'cover' }} />
                          )}
                        </div>
                      );
                    })()}

                    <div style={{ padding: '12px 16px', borderTop: '1px solid rgba(255,255,255,0.05)', display: 'flex', gap: '16px' }}>
                      {(() => {
                        const isCampaign = post.text?.includes('🚀 **CAMPAIGN:**');
                        const isSuggestion = post.text?.includes('💡 **SUGGESTION:**');
                        const isIdea = isCampaign || isSuggestion;
                        
                        if (isIdea) {
                          return (
                            <button 
                              onClick={() => likeFeedPost(post.id)}
                              className="interactive-press" 
                              style={{ background: post.liked ? 'rgba(235, 87, 56,0.15)' : 'rgba(255,255,255,0.05)', padding: '6px 12px', borderRadius: '20px', border: '1px solid', borderColor: post.liked ? 'rgba(235, 87, 56,0.3)' : 'transparent', display: 'flex', alignItems: 'center', gap: '6px', color: post.liked ? 'var(--teal-400)' : 'white', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}
                            >
                              <Heart size={16} weight={post.liked ? 'fill' : 'duotone'} color={post.liked ? 'var(--teal-400)' : 'currentColor'} />
                              {isCampaign ? "I'm Interested" : "Upvote"} ({post.likes || 0})
                            </button>
                          );
                        }
                        
                        return (
                          <button onClick={() => likeFeedPost(post.id)} className="interactive-press" style={{ background: 'none', border: 'none', display: 'flex', alignItems: 'center', gap: '6px', color: post.liked ? 'var(--teal-400)' : 'var(--slate-400)', cursor: 'pointer', fontSize: '0.85rem' }}>
                            <Heart size={16} weight={post.liked ? 'fill' : 'duotone'} /> {post.likes || 0}
                          </button>
                        );
                      })()}
                      <button onClick={() => setExpandedComments(prev => ({...prev, [post.id]: !prev[post.id]}))} className="interactive-press" style={{ background: 'none', border: 'none', display: 'flex', alignItems: 'center', gap: '6px', color: expandedComments[post.id] ? 'var(--teal-400)' : 'var(--slate-400)', cursor: 'pointer', fontSize: '0.85rem' }}>
                        <MessageCircle size={16} /> {post.comments || 0}
                      </button>
                      <button
                        type="button"
                        aria-label="Share post"
                        onClick={async () => {
                          const shareUrl = typeof window !== 'undefined'
                            ? `${window.location.origin}/community/${getCommunitySlug(community, communities)}?tab=feed`
                            : '';
                          try {
                            if (typeof navigator !== 'undefined' && navigator.share) {
                              await navigator.share({ title: community.name, text: post.text?.slice(0, 120), url: shareUrl });
                              return;
                            }
                            if (typeof navigator !== 'undefined' && navigator.clipboard) {
                              await navigator.clipboard.writeText(shareUrl);
                              toast.success('Link copied!', 'Copied community update link.');
                            }
                          } catch {}
                        }}
                        className="interactive-press"
                        style={{ background: 'none', border: 'none', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--slate-400)', cursor: 'pointer', fontSize: '0.85rem', marginLeft: 'auto' }}
                      >
                        <Share2 size={15} />
                      </button>
                    </div>
                    {expandedComments[post.id] && (
                      <InlineComments post={post} />
                    )}
                  </div>
                );
              }) : (
                <div style={{ padding: '40px 20px', textAlign: 'center', background: 'rgba(255,255,255,0.02)', borderRadius: '16px', border: '1px dashed rgba(255,255,255,0.1)' }}>
                  <div style={{ fontSize: '2rem', marginBottom: '12px' }}>📝</div>
                  <p style={{ color: 'var(--slate-400)', margin: 0 }}>No updates yet. Check back soon!</p>
                </div>
              )}
            </div>
          </>
        )}

        {/* ===== SUGGESTIONS TAB ===== */}
        {activeTab === 'suggestions' && (
          <>
            <div style={{ marginBottom: '24px' }}>
              <h3 style={{ fontSize: '1.2rem', fontFamily: 'var(--font-heading)', color: 'var(--white)', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={18} color="var(--yellow-400)" /> Drawing Board
              </h3>
              <p style={{ color: 'var(--slate-400)', fontSize: '0.9rem', lineHeight: 1.5, marginBottom: '16px' }}>
                Got an idea for an event or trip? Post it here! If it gets enough support, the leader can turn it into an official event.
              </p>
              
              <div style={{ display: 'flex', gap: '12px', marginBottom: '24px' }}>
                <button 
                  onClick={() => leaderUser ? navigate.push(`/chat/dm/${leaderUser.id}`) : toast.error('No Leader', 'This community does not have a designated leader.')}
                  className="btn btn-outline interactive-press" 
                  style={{ flex: 1, padding: '12px', borderRadius: '12px', display: 'flex', justifyContent: 'center', gap: '8px', fontSize: '0.95rem', borderColor: 'rgba(255,255,255,0.1)', opacity: leaderUser ? 1 : 0.5 }}
                >
                  <MessageCircle size={16} /> Message Leader Privately
                </button>
              </div>

              {/* Suggestion Form */}
              {isMember ? (
                <div style={{ marginBottom: '32px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h4 style={{ fontSize: '1rem', color: 'var(--white)', margin: 0 }}>Browse Experiences to Pitch</h4>
                    <button 
                      onClick={() => setShowIdeaModal(true)}
                      className="btn btn-outline interactive-press"
                      style={{ padding: '6px 12px', fontSize: '0.8rem', borderColor: 'rgba(255,255,255,0.1)' }}
                    >
                      Or Pitch Custom Idea
                    </button>
                  </div>
                  <ExperiencesCatalog onPitchExperience={handlePitchExperience} />
                </div>
              ) : (
                <div style={{ padding: '20px', textAlign: 'center', background: 'rgba(255,255,255,0.02)', borderRadius: '16px', marginBottom: '32px' }}>
                  <p style={{ color: 'var(--slate-400)', margin: '0 0 12px 0' }}>You must be a member to pitch an event.</p>
                  <button onClick={handleJoinLeave} className="btn btn-primary interactive-press" style={{ padding: '8px 16px', borderRadius: '99px' }}>
                    Join Community
                  </button>
                </div>
              )}
            </div>

            <h4 style={{ fontSize: '1rem', color: 'var(--white)', marginBottom: '16px' }}>Active Campaigns & Suggestions</h4>
            {communityFeed.filter(p => {
              if (p.text?.includes('💡 **SUGGESTION:**') || p.text?.includes('🚀 **CAMPAIGN:**') || p.type === 'idea') return true;
              if (p.media) {
                try {
                  const parsed = JSON.parse(p.media);
                  if (parsed.type === 'idea') return true;
                } catch (e) {}
              }
              return false;
            }).length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', background: 'rgba(255,255,255,0.02)', borderRadius: '16px' }}>
                <p style={{ color: 'var(--slate-400)' }}>No active campaigns yet. Pitch an experience or custom idea above!</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {communityFeed.filter(p => {
                  if (p.text?.includes('💡 **SUGGESTION:**') || p.text?.includes('🚀 **CAMPAIGN:**') || p.type === 'idea') return true;
                  if (p.media) {
                    try {
                      const parsed = JSON.parse(p.media);
                      if (parsed.type === 'idea') return true;
                    } catch (e) {}
                  }
                  return false;
                }).map(post => {
                  const author = users.find(u => u.id === post.authorId);
                  const isCampaign = post.text?.includes('🚀 **CAMPAIGN:**');
                  let campaignExp = null;
                  let campaignText = post.text;
                  
                  if (isCampaign) {
                    const match = post.text.match(/🚀 \*\*CAMPAIGN:\*\* \[([a-zA-Z0-9-]+)\]/);
                    if (match) {
                      campaignExp = experiences.find(e => e.id === match[1]);
                      campaignText = post.text.replace(/🚀 \*\*CAMPAIGN:\*\* \[([a-zA-Z0-9-]+)\]\n/, '');
                    }
                  } else {
                    campaignText = post.text.replace('💡 **SUGGESTION:**', '').trim();
                  }

                  const votes = post.likes || 0;
                  const threshold = 10;
                  const progress = Math.min((votes / threshold) * 100, 100);

                  return (
                    <div key={post.id} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '16px', padding: '16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                        <img src={resolveUserAvatar(author)} alt="" style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover' }} />
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--white)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            {author?.name}
                            {isCampaign && <span style={{ fontSize: '0.65rem', background: 'var(--teal-500)', color: '#FFFFFF', padding: '2px 6px', borderRadius: '6px', fontWeight: 700, textTransform: 'uppercase' }}>Campaign</span>}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--slate-400)' }}>
                            {(post.timestamp || post.createdAt || post.created_at) && !isNaN(new Date(post.timestamp || post.createdAt || post.created_at).getTime())
                              ? new Date(post.timestamp || post.createdAt || post.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                              : 'Recently'}
                          </div>
                        </div>
                      </div>
                      
                      {isCampaign && campaignExp && (
                        <div style={{ background: 'var(--slate-900)', borderRadius: '12px', padding: '12px', marginBottom: '16px', border: '1px solid rgba(235, 87, 56,0.2)' }}>
                          <div style={{ display: 'flex', gap: '12px' }}>
                            <img src={campaignExp.image} alt="" style={{ width: '60px', height: '60px', borderRadius: '8px', objectFit: 'cover' }} />
                            <div>
                              <div style={{ fontWeight: 700, color: 'var(--white)', fontSize: '1rem', marginBottom: '4px' }}>{campaignExp.title}</div>
                              <div style={{ fontSize: '0.8rem', color: 'var(--slate-400)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span><MapPin size={12} style={{ display: 'inline', marginRight: '2px' }} /> {campaignExp.location}</span>
                              </div>
                            </div>
                          </div>
                          
                          <div style={{ marginTop: '16px' }}>
                            <button onClick={() => navigate.push(`/experiences/${campaignExp.id}`)} className="interactive-press" style={{ width: '100%', marginBottom: '16px', padding: '8px', borderRadius: '8px', fontSize: '0.85rem', color: 'var(--teal-400)', background: 'rgba(235, 87, 56,0.1)', border: '1px solid rgba(235, 87, 56,0.3)', cursor: 'pointer', fontWeight: 600 }}>
                              View Experience Details
                            </button>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--slate-300)', marginBottom: '6px', fontWeight: 600 }}>
                              <span>Campaign Progress</span>
                              <span>{votes} / {threshold} Interested</span>
                            </div>
                            <div style={{ height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', overflow: 'hidden' }}>
                              <div style={{ width: `${progress}%`, height: '100%', background: 'var(--teal-500)', transition: 'width 0.5s ease' }} />
                            </div>
                            {progress >= 100 && (
                              <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <div style={{ fontSize: '0.8rem', color: 'var(--yellow-400)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <Sparkles size={14} /> Goal Reached! Waiting for Leader to schedule.
                                </div>
                                {isLeader && (
                                  <button onClick={() => navigate.push(`/dashboard?community=${communityId}&tab=events`)} className="btn btn-primary interactive-press" style={{ padding: '6px 12px', fontSize: '0.8rem', width: 'fit-content', borderRadius: '8px' }}>
                                    Set Date & Schedule
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {!isCampaign ? (
                        <div style={{ background: 'var(--slate-900)', borderRadius: '12px', padding: '16px', marginBottom: '16px', border: '1px solid rgba(245,158,11,0.2)', borderLeft: '4px solid var(--amber-500)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: 'var(--amber-400)', fontWeight: 700, fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            <Lightbulb size={16} /> Community Suggestion
                          </div>
                          <p style={{ color: 'var(--white)', fontSize: '1.05rem', lineHeight: 1.5, margin: 0, fontWeight: 500 }}>{campaignText}</p>
                        </div>
                      ) : (
                        <p style={{ color: 'var(--slate-200)', fontSize: '0.95rem', lineHeight: 1.5, margin: '0 0 12px 0' }}>{campaignText}</p>
                      )}
                      {post.mediaUrl && <img src={post.mediaUrl} alt="Attached media" style={{ width: '100%', borderRadius: '12px', marginBottom: '12px', maxHeight: '200px', objectFit: 'cover' }} />}
                      
                      <div style={{ display: 'flex', gap: '16px', marginTop: '12px' }}>
                        <button 
                          onClick={() => {
                            const isLiked = post.liked;
                            likeFeedPost(post.id);
                            if (isCampaign && !isLiked && votes + 1 === threshold) {
                              triggerConfetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
                            }
                          }}
                          className="interactive-press" 
                          style={{ background: post.liked ? 'rgba(235, 87, 56,0.15)' : 'rgba(255,255,255,0.05)', padding: '6px 12px', borderRadius: '20px', border: '1px solid', borderColor: post.liked ? 'rgba(235, 87, 56,0.3)' : 'transparent', display: 'flex', alignItems: 'center', gap: '6px', color: post.liked ? 'var(--teal-400)' : 'white', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}
                        >
                          <Heart size={16} weight={post.liked ? 'fill' : 'duotone'} color={post.liked ? 'var(--teal-400)' : 'currentColor'} />
                          {isCampaign ? "I'm Interested" : "Upvote"} ({votes})
                        </button>
                        <button onClick={() => setExpandedComments(prev => ({...prev, [post.id]: !prev[post.id]}))} className="interactive-press" style={{ background: 'none', border: 'none', display: 'flex', alignItems: 'center', gap: '6px', color: expandedComments[post.id] ? 'var(--teal-400)' : 'var(--slate-400)', cursor: 'pointer', fontSize: '0.85rem' }}>
                          <MessageCircle size={16} />
                          {post.comments?.length || 0}
                        </button>
                      </div>
                      {expandedComments[post.id] && (
                        <div style={{ marginTop: '16px' }}>
                          <InlineComments post={post} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ===== REVIEWS TAB ===== */}
        {activeTab === 'reviews' && (
          <div>
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="interactive-press"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border-strong)',
                color: 'var(--ink-primary)',
                padding: '7px 14px',
                borderRadius: '999px',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
                marginBottom: '16px',
              }}
            >
              <ChevronLeft size={14} /> Back to Overview
            </button>
            <ReviewsList
              communityId={communityId}
              canReview={Boolean(user?.id && (user?.isAdmin || isDirectoryMode || isVerifiedCommunityAttendee(user.id, communityId, events, eventRsvps)))}
              onAddReview={() => {
                if (!user?.id) {
                  toast.info('Please sign in', 'Sign in to leave a review.');
                  navigate.push(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
                  return;
                }
                const attended = isDirectoryMode || user?.isAdmin || isVerifiedCommunityAttendee(user.id, communityId, events, eventRsvps);
                if (!attended) {
                  toast.info('Verified Attendees Only', 'Attend a session first — this keeps community reviews 100% genuine.');
                  return;
                }
                setShowReviewForm(true);
              }}
            />
          </div>
        )}

        {/* ===== OVERVIEW / ABOUT TAB ===== */}
        {(activeTab === 'overview' || activeTab === 'about') && (
          <>
            {/* Active Poll Highlight on Overview */}
            {renderPollsSection(1)}

            {/* 1. Featured Next Upcoming Event (Action First) */}
            {nextEvent && (
              <div className="community-featured-event-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', gap: '8px' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--teal-300)', textTransform: 'uppercase', letterSpacing: '0.09em', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Calendar size={13} /> Next Meetup
                  </span>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '3px 9px', borderRadius: '99px', background: 'var(--brand-accent-soft)', color: 'var(--teal-300)', border: '1px solid rgba(200, 90, 50, 0.25)' }}>
                    {nextEvent.price && Number(nextEvent.price) > 0 ? `£${nextEvent.price}` : 'Free RSVP'}
                  </span>
                </div>

                <h3 className="featured-event-title" style={{ margin: '0 0 10px 0', fontSize: '1.35rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', fontWeight: 700, lineHeight: 1.2 }}>
                  {nextEvent.title}
                </h3>
                {getCoHostOtherNames(nextEvent) && (
                  <div style={{ marginBottom: '10px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.73rem', fontWeight: 700, padding: '3px 10px', borderRadius: '99px', background: 'var(--brand-accent-soft)', color: 'var(--brand-accent)', border: '1px solid rgba(235, 87, 56, 0.3)' }}>
                      🤝 Co-hosting with {getCoHostOtherNames(nextEvent)}
                    </span>
                  </div>
                )}

                <div className="featured-event-meta" style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 18px', fontSize: '0.85rem', color: 'var(--ink-secondary)', marginBottom: '16px' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Clock size={14} color="var(--brand-accent)" />
                    <span><strong>{formatEventDate(nextEvent.date) || nextEvent.date}</strong> · {nextEvent.time}</span>
                  </div>
                  {nextEvent.location && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <MapPin size={14} color="var(--ink-muted)" />
                      <span>{cleanLocationName(nextEvent.location)}</span>
                    </div>
                  )}
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Users size={14} color="var(--ink-muted)" />
                    <span>{eventRsvps[nextEvent.id]?.length || 0} going</span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => navigate.push(getEventPath(nextEvent, events))}
                    className="btn btn-primary interactive-press"
                    style={{
                      flex: 1, minWidth: '170px', padding: '12px 18px', borderRadius: '12px',
                      fontWeight: 700, fontSize: '0.9rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                    }}
                  >
                    RSVP &amp; View Details <ChevronRight size={16} />
                  </button>
                  {(community?.allow_carpool !== false && community?.allowCarpool !== false && nextEvent?.allowCarpool !== false && nextEvent?.allow_carpool !== false && !nextEvent?.description?.includes('[Carpool: disabled]')) && (
                    <button
                      onClick={() => navigate.push(`/events/${nextEvent.id}#carpool`)}
                      className="btn btn-outline interactive-press"
                      style={{
                        padding: '12px 16px', borderRadius: '12px', fontSize: '0.85rem', fontWeight: 600,
                        display: 'inline-flex', alignItems: 'center', gap: '6px'
                      }}
                    >
                      🚗 Carpool
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Leader Editing Prompt */}
            {isLeader && (
              <div style={{ marginBottom: '24px', padding: '14px 16px', background: 'var(--surface-card)', border: '1px dashed var(--brand-accent)', borderRadius: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <Sparkles size={18} color="var(--brand-accent)" />
                  <div>
                    <div style={{ color: 'var(--ink-primary)', fontWeight: 700, fontSize: '0.9rem' }}>Edit Community Profile</div>
                    <div style={{ color: 'var(--ink-muted)', fontSize: '0.8rem' }}>Update your story, cover photo, pricing, or links.</div>
                  </div>
                </div>
                <button onClick={() => navigate.push(`/dashboard?community=${community.id}&tab=settings`)} className="btn btn-outline interactive-press" style={{ padding: '7px 14px', borderRadius: '10px', fontSize: '0.82rem' }}>
                  Edit Settings
                </button>
              </div>
            )}

            {/* 2. About & Editorial Story */}
            <div style={{ marginBottom: '28px' }}>
              <h3 style={{ fontSize: '1.35rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', margin: '0 0 12px 0' }}>What we're about</h3>

              {/* Calm Hairline Tags */}
              {(community.category || community.tags?.length > 0) && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
                  {community.category && (
                    <span style={{ padding: '4px 10px', borderRadius: '99px', background: 'var(--brand-accent-soft)', color: 'var(--teal-300)', fontSize: '0.76rem', fontWeight: 600, border: '1px solid rgba(200, 90, 50, 0.22)' }}>
                      {community.category}
                    </span>
                  )}
                  {community.tags?.filter(t => t !== community.category).slice(0, 4).map((tag, idx) => (
                    <span key={idx} style={{ padding: '4px 10px', borderRadius: '99px', background: 'var(--surface-card)', color: 'var(--ink-secondary)', fontSize: '0.76rem', fontWeight: 600, border: '1px solid var(--hairline-border-strong)' }}>
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              <div style={{
                position: 'relative',
                lineHeight: 1.75,
                color: 'var(--ink-secondary)',
                fontSize: '0.98rem',
                maxHeight: showFullDesc ? 'none' : '155px',
                overflow: 'hidden',
                transition: 'max-height 0.3s ease'
              }}>
                {community.description?.split('\n').map((line, i) => (
                  <p key={i} style={{ margin: '0 0 12px 0', minHeight: line.trim() === '' ? '10px' : 'auto' }}>{line}</p>
                ))}

                {!showFullDesc && (
                  <div style={{
                    position: 'absolute', bottom: 0, left: 0, right: 0, height: '72px',
                    background: 'linear-gradient(to bottom, transparent, var(--surface-canvas))',
                    pointerEvents: 'none'
                  }} />
                )}
              </div>

              <button
                onClick={() => setShowFullDesc(!showFullDesc)}
                className="interactive-press community-show-more-btn"
                style={{
                  marginTop: '10px', padding: '8px 16px', borderRadius: '99px',
                  background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--teal-300)', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer',
                  display: 'inline-flex', alignItems: 'center', gap: '6px'
                }}
              >
                {showFullDesc ? 'Read Less' : 'Read Full Story'}
              </button>
            </div>

            {/* 3. Hairline Editorial Fact Strip (replaces 4 chunky icon-box cards) */}
            <div className="community-fact-strip">
              <div className="community-fact-cell">
                <div className="community-fact-label">Who It's For</div>
                <div className="community-fact-value">{community.target_audience || 'All abilities welcome'}</div>
              </div>
              <div className="community-fact-cell">
                <div className="community-fact-label">Cost</div>
                <div className="community-fact-value">
                  {Number(community.subscription_price || 0) > 0
                    ? `£${Number(community.subscription_price).toFixed(2).replace(/\.00$/, '')}/month`
                    : (community.cost || community.metrics?.cost || 'Free to join')}
                </div>
              </div>
              <div className="community-fact-cell">
                <div className="community-fact-label">Cadence</div>
                <div className="community-fact-value">{community.activity_level === 'Very Active' ? 'Weekly' : community.activity_level === 'Active' ? 'Fortnightly' : 'Monthly'}</div>
              </div>
              <div className="community-fact-cell">
                <div className="community-fact-label">Location</div>
                <div className="community-fact-value">{cleanLocationName(community.location_name) || 'Tunbridge Wells'}</div>
              </div>
            </div>

            {/* 3b. Newcomer Rhythm — What a typical meetup feels like */}
            {(() => {
              const cat = `${community.category || ''} ${(community.tags || []).join(' ')} ${community.name || ''}`.toLowerCase();
              const isWalkOrRun = /walk|run|trail|hike|ramble|fitness|sport/.test(cat);
              const isWellness = /wellness|yoga|breath|mindful|meditat|support|peer/.test(cat);
              const middleTitle = isWalkOrRun
                ? 'Relaxed, inclusive pace'
                : isWellness
                  ? 'Guided & pressure-free'
                  : 'Easy, friendly session';
              const middleDesc = isWalkOrRun
                ? 'Chatty, all-abilities pace with regular pauses — nobody gets left behind.'
                : isWellness
                  ? 'Participate at your own comfort level — no experience or pressure required.'
                  : 'Welcoming local activity designed so anyone can jump straight in.';
              return (
                <div style={{
                  marginTop: '20px',
                  marginBottom: '28px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border)',
                  borderRadius: '16px',
                  padding: '18px',
                }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--brand-accent)', marginBottom: '12px' }}>
                    First time? What a typical meetup feels like
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '12px' }}>
                    {[
                      {
                        step: '1',
                        title: 'Warm welcome at the pin',
                        desc: 'Most newcomers arrive solo — the host greets you and introduces you to the group.',
                      },
                      {
                        step: '2',
                        title: middleTitle,
                        desc: middleDesc,
                      },
                      {
                        step: '3',
                        title: 'Optional coffee or chat',
                        desc: 'Stay for a relaxed catch-up afterwards, or head off whenever suits your day.',
                      },
                    ].map((item) => (
                      <div key={item.step} style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                        <span style={{
                          width: '24px',
                          height: '24px',
                          borderRadius: '50%',
                          background: 'var(--brand-accent-soft)',
                          color: 'var(--brand-accent)',
                          border: '1px solid rgba(235, 87, 56, 0.28)',
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          marginTop: '1px',
                        }}>
                          {item.step}
                        </span>
                        <div>
                          <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '2px' }}>
                            {item.title}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                            {item.desc}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Welcome Video / Community Film */}
            {(() => {
              const video = parseWelcomeVideo(community.welcome_video_url);
              if (video) {
                return (
                  <div style={{ marginBottom: '32px' }}>
                    <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', margin: '0 0 12px 0' }}>
                      Watch Our Story
                    </h3>
                    <div
                      style={{
                        position: 'relative',
                        width: '100%',
                        aspectRatio: '16 / 9',
                        borderRadius: '18px',
                        overflow: 'hidden',
                        border: '1px solid var(--hairline-border-strong)',
                        background: '#000000',
                        boxShadow: '0 10px 28px rgba(0,0,0,0.16)',
                      }}
                    >
                      {video.type === 'video' ? (
                        <video
                          src={video.src}
                          controls
                          playsInline
                          poster={community.cover_image || community.image || undefined}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      ) : (
                        <iframe
                          src={video.src}
                          title={`${community.name} Welcome Film`}
                          frameBorder="0"
                          loading="lazy"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          style={{ width: '100%', height: '100%', display: 'block', border: 'none' }}
                        />
                      )}
                    </div>
                  </div>
                );
              }
              if (isLeader) {
                return (
                  <div onClick={() => navigate.push(`/dashboard?community=${community.id}&tab=settings`)} className="interactive-press" style={{ marginBottom: '28px', borderRadius: '14px', padding: '18px', textAlign: 'center', border: '1px dashed var(--hairline-border-strong)', background: 'var(--surface-card)', cursor: 'pointer' }}>
                    <Camera size={20} color="var(--ink-muted)" style={{ margin: '0 auto 6px' }} />
                    <div style={{ color: 'var(--ink-primary)', fontWeight: 600, fontSize: '0.9rem' }}>Add a Welcome Video</div>
                    <div style={{ color: 'var(--ink-muted)', fontSize: '0.8rem' }}>Introduce yourself and welcome new members.</div>
                  </div>
                );
              }
              return null;
            })()}

            {/* 4. Community Moments (Gallery Peek) */}
            {galleryPhotos.length > 0 && (
              <div style={{ marginBottom: '32px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '14px' }}>
                  <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', margin: 0 }}>
                    Community Moments
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('feed');
                      setTimeout(() => {
                        document.getElementById('community-photos-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 120);
                    }}
                    className="interactive-press"
                    style={{ background: 'none', border: 'none', color: 'var(--teal-300)', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    View All →
                  </button>
                </div>
                {(() => {
                  const previewPhotos = galleryPhotos.slice(0, 4);
                  const remainingCount = Math.max(0, galleryPhotos.length - 4);
                  const openFullGallery = () => {
                    setActiveTab('feed');
                    setTimeout(() => {
                      document.getElementById('community-photos-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 120);
                  };
                  const cols = previewPhotos.length >= 4 ? 3 : previewPhotos.length === 3 ? 2 : previewPhotos.length;
                  return (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: `repeat(${cols}, 1fr)`,
                        gap: '8px',
                        borderRadius: '18px',
                        overflow: 'hidden',
                      }}
                    >
                      {previewPhotos.map((photo, i) => {
                        const isLead = previewPhotos.length >= 3 && i === 0;
                        const isLastWithMore = i === previewPhotos.length - 1 && remainingCount > 0;
                        const src = typeof photo === 'string' ? photo : photo.url;
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={openFullGallery}
                            className="interactive-press"
                            style={{
                              position: 'relative',
                              padding: 0,
                              border: 'none',
                              background: 'var(--surface-elevated)',
                              cursor: 'pointer',
                              overflow: 'hidden',
                              display: 'block',
                              width: '100%',
                              gridColumn: isLead ? `span ${cols}` : 'span 1',
                              aspectRatio: isLead ? '16 / 9' : '4 / 3',
                            }}
                          >
                            <img
                              src={src}
                              alt={`Community moment ${i + 1}`}
                              loading="lazy"
                              style={{
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                                objectPosition: 'center',
                                display: 'block',
                              }}
                            />
                            {isLastWithMore && (
                              <div
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  background: 'rgba(12, 14, 18, 0.56)',
                                  backdropFilter: 'blur(2px)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  color: '#FFFFFF',
                                  fontFamily: 'var(--font-heading)',
                                  fontSize: '1.05rem',
                                  fontWeight: 800,
                                }}
                              >
                                +{remainingCount} more
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 5. What Members Say (Shown when reviews exist, or compact prompt for existing members) */}
            {topReviews.length > 0 ? (
              <div style={{ marginBottom: '32px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
                  <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', margin: 0 }}>
                    What members say
                  </h3>
                  {Boolean(user?.id && (user?.isAdmin || isDirectoryMode || isVerifiedCommunityAttendee(user.id, communityId, events, eventRsvps))) ? (
                    <button
                      type="button"
                      onClick={() => setShowReviewForm(true)}
                      className="btn btn-outline interactive-press"
                      style={{ padding: '6px 14px', fontSize: '0.8rem', borderRadius: '99px' }}
                    >
                      Leave a Review
                    </button>
                  ) : (
                    <span style={{ fontSize: '0.73rem', fontWeight: 700, padding: '5px 10px', borderRadius: '99px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', color: 'var(--ink-muted)' }}>
                      ✓ Attendees only
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {topReviews.map((review) => {
                    const author = users.find(u => u.id === review.user_id) || { name: 'Community Member' };
                    const { body, tags } = parseReviewContent(review.comment || review.content || '');
                    const isVerified = isVerifiedCommunityAttendee(review.user_id, communityId, events, eventRsvps);
                    return (
                      <div key={review.id} className="review-card" style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px', padding: '18px' }}>
                        {body && (
                          <p style={{ margin: '0 0 12px 0', color: 'var(--ink-primary)', fontSize: '0.96rem', lineHeight: 1.6, fontFamily: 'var(--font-heading)', fontStyle: 'italic' }}>&ldquo;{body}&rdquo;</p>
                        )}
                        {tags.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
                            {tags.map((t) => (
                              <span key={t} style={{ fontSize: '0.7rem', fontWeight: 700, padding: '3px 8px', borderRadius: '99px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.25)', color: '#10b981' }}>
                                ✓ {t}
                              </span>
                            ))}
                          </div>
                        )}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '9px', flexWrap: 'wrap' }}>
                            <img src={resolveUserAvatar(author, author.name)} alt={author.name} style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }} />
                            <span className="review-author-name" style={{ fontWeight: 600, color: 'var(--ink-secondary)', fontSize: '0.84rem' }}>{author.name}</span>
                            {isVerified && (
                              <span style={{ fontSize: '0.66rem', fontWeight: 800, padding: '2px 7px', borderRadius: '99px', background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
                                ✓ Verified Attendee
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', gap: '2px' }}>
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star key={i} size={12} weight={i < review.rating ? 'fill' : 'duotone'} color={i < review.rating ? 'var(--amber-400)' : 'var(--slate-600)'} />
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {communityReviews.length > 3 && (
                    <button onClick={() => setActiveTab('reviews')} className="interactive-press" style={{ background: 'none', border: 'none', color: 'var(--teal-300)', fontSize: '0.86rem', fontWeight: 700, cursor: 'pointer', padding: '6px 0', textAlign: 'left' }}>
                      Read all {communityReviews.length} reviews →
                    </button>
                  )}
                </div>
              </div>
            ) : Boolean(user?.id && (user?.isAdmin || isDirectoryMode || isVerifiedCommunityAttendee(user.id, communityId, events, eventRsvps))) ? (
              <div style={{
                marginBottom: '28px',
                padding: '14px 16px',
                borderRadius: '14px',
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
              }}>
                <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                  <strong style={{ color: 'var(--ink-primary)' }}>Been to a meetup?</strong> Share a quick note so newcomers know what to expect.
                </div>
                <button
                  type="button"
                  onClick={() => setShowReviewForm(true)}
                  className="btn btn-outline interactive-press"
                  style={{ padding: '6px 14px', fontSize: '0.8rem', borderRadius: '99px', whiteSpace: 'nowrap' }}
                >
                  Leave First Review
                </button>
              </div>
            ) : null}

            {/* 6. Meet Your Host & Co-Hosts (Single Refined Host Card — replaces 3 duplicate host boxes) */}
            <div className="community-spotlight-card" style={{ marginBottom: '32px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '18px', padding: '22px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap' }}>
                <img
                  src={resolveUserAvatar(leaderUser, community.name)}
                  alt="Organiser"
                  onClick={() => leaderUser && navigate.push(`/profile/${leaderUser.id}`)}
                  style={{ width: '64px', height: '64px', borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--brand-accent)', cursor: leaderUser ? 'pointer' : 'default', flexShrink: 0 }}
                />
                <div style={{ flex: 1, minWidth: '200px' }}>
                  <div className="spotlight-role" style={{ fontSize: '0.7rem', color: 'var(--teal-300)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', marginBottom: '3px' }}>Community Host</div>
                  <div className="spotlight-leader-name" style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '1.25rem', fontFamily: 'var(--font-heading)', marginBottom: '6px' }}>{leaderUser?.name || 'Community Team'}</div>
                  <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', margin: '0 0 14px 0', lineHeight: 1.55 }}>
                    {leaderUser?.bio || `Hey! I host ${community.name}. Drop me a message anytime if you have questions before coming along.`}
                  </p>
                  <button
                    onClick={() => leaderUser && navigate.push(`/chat/dm/${leaderUser.id}`)}
                    className="btn btn-outline interactive-press"
                    style={{ padding: '9px 16px', borderRadius: '10px', fontSize: '0.85rem', display: 'inline-flex', gap: '6px', alignItems: 'center', fontWeight: 600 }}
                  >
                    <MessageCircle size={15} /> Message {leaderUser?.name?.split(' ')[0] || 'Host'}
                  </button>
                </div>
              </div>

              {coHostUsers.length > 0 && (
                <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--hairline-border)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '10px' }}>
                    Co-Hosts ({coHostUsers.length})
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                    {coHostUsers.map(coHost => (
                      <div
                        key={coHost.id}
                        onClick={() => navigate.push(`/profile/${coHost.id}`)}
                        className="interactive-press"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '6px 12px 6px 6px', borderRadius: '99px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', cursor: 'pointer' }}
                      >
                        <img
                          src={resolveUserAvatar(coHost, 'Co-Host')}
                          alt={coHost.name}
                          style={{ width: '26px', height: '26px', borderRadius: '50%', objectFit: 'cover' }}
                        />
                        <span style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--ink-primary)' }}>{coHost.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 7. More Upcoming Events */}
            {upcomingEvents.length > 1 && (
              <div style={{ marginBottom: '32px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '14px' }}>
                  <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', margin: 0 }}>
                    Upcoming Schedule
                  </h3>
                  <button onClick={() => setActiveTab('events')} className="interactive-press" style={{ background: 'none', border: 'none', color: 'var(--teal-300)', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}>See all {upcomingEvents.length} →</button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {upcomingEvents.slice(1, 4).map(evt => (
                    <div
                      key={evt.id}
                      onClick={() => navigate.push(getEventPath(evt, events))}
                      className="interactive-press community-event-card"
                      style={{ borderRadius: '14px', overflow: 'hidden', border: '1px solid var(--hairline-border)', background: 'var(--surface-card)', cursor: 'pointer', display: 'flex' }}
                    >
                      {evt.image && (
                        <div style={{ width: '88px', flexShrink: 0, background: `url(${evt.image})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
                      )}
                      <div style={{ padding: '14px', flex: 1 }}>
                        <div style={{ fontSize: '0.76rem', color: 'var(--teal-300)', fontWeight: 700, marginBottom: '4px' }}>
                          {formatEventDate(evt.date) || evt.date} · {evt.time}
                        </div>
                        <div className="event-title" style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--ink-primary)', marginBottom: '4px', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                          {evt.title}
                          {getCoHostOtherNames(evt) && (
                            <span style={{ fontSize: '0.68rem', background: 'var(--brand-accent-soft)', color: 'var(--brand-accent)', border: '1px solid rgba(235, 87, 56, 0.3)', padding: '2px 8px', borderRadius: '99px', fontWeight: 700 }}>
                              🤝 Co-hosting with {getCoHostOtherNames(evt)}
                            </span>
                          )}
                        </div>
                        <div className="event-meta" style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}><MapPin size={13} /> {cleanLocationName(evt.location)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 8. Unified Connect & Links (Socials + Email + Website in one calm list) */}
            {(community.whatsapp_group || community.instagram_handle || community.instagram || community.contact_email || community.website || (community.external_links && community.external_links.length > 0)) && (
              <div style={{ marginBottom: '32px' }}>
                <h3 style={{ fontSize: '1.2rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', margin: '0 0 14px 0' }}>
                  Connect &amp; Links
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {community.whatsapp_group && (
                    <a
                      href={community.whatsapp_group.startsWith('http') ? community.whatsapp_group : `https://${community.whatsapp_group}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="interactive-press community-link-row"
                    >
                      <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--brand-secondary-soft)', color: 'var(--brand-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <MessageCircle size={18} />
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>WhatsApp Group Chat</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>Quick updates and member chat</div>
                      </div>
                      <ExternalLink size={16} color="var(--ink-muted)" />
                    </a>
                  )}

                  {(community.instagram_handle || community.instagram) && (
                    <a
                      href={(community.instagram_handle || community.instagram).startsWith('http') ? (community.instagram_handle || community.instagram) : `https://instagram.com/${(community.instagram_handle || community.instagram).replace('@', '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="interactive-press community-link-row"
                    >
                      <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--brand-accent-soft)', color: 'var(--brand-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Camera size={18} />
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>Instagram</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                          {(community.instagram_handle || community.instagram).startsWith('@') ? (community.instagram_handle || community.instagram) : `@${(community.instagram_handle || community.instagram).replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')}`}
                        </div>
                      </div>
                      <ExternalLink size={16} color="var(--ink-muted)" />
                    </a>
                  )}

                  {community.website && (
                    <a
                      href={community.website.startsWith('http') ? community.website : `https://${community.website}`}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="interactive-press community-link-row"
                    >
                      <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--surface-elevated)', color: 'var(--ink-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Globe size={18} />
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>Website</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>{community.website.replace(/^https?:\/\/(www\.)?/i, '')}</div>
                      </div>
                      <ExternalLink size={16} color="var(--ink-muted)" />
                    </a>
                  )}

                  {community.contact_email && (
                    <a
                      href={`mailto:${community.contact_email}`}
                      className="interactive-press community-link-row"
                    >
                      <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--surface-elevated)', color: 'var(--ink-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Mail size={18} />
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>Email Organiser</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>{community.contact_email}</div>
                      </div>
                      <ChevronRight size={16} color="var(--ink-muted)" />
                    </a>
                  )}

                  {community.external_links && community.external_links.map((link, idx) => {
                    let IconComponent = Globe;
                    const titleLower = (link.title || '').toLowerCase();
                    const urlLower = (link.url || '').toLowerCase();
                    if (titleLower.includes('strava') || urlLower.includes('strava')) IconComponent = Activity;
                    if (titleLower.includes('whatsapp') || urlLower.includes('whatsapp')) IconComponent = MessageCircle;
                    let displayUrl = link.url;
                    try { displayUrl = new URL(link.url).hostname.replace('www.', ''); } catch (e) {}

                    return (
                      <a key={idx} href={link.url} target="_blank" rel="noopener noreferrer" className="interactive-press community-link-row">
                        <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--surface-elevated)', color: 'var(--ink-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <IconComponent size={18} />
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 600, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>{link.title}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>{displayUrl}</div>
                        </div>
                        <ExternalLink size={16} color="var(--ink-muted)" />
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Community Supporters */}
            {(() => {
              const seenSponsorIds = new Set();
              const parentCommId = community?.parent_community_id || community?.parentCommunityId || null;
              const supporters = sponsorshipAssignments
                .filter(
                  (a) =>
                    a.target_type === 'community' &&
                    (a.target_id === communityId || (parentCommId && a.target_id === parentCommId))
                )
                .map((a) => {
                  const found = sponsors.find((s) => s.id === a.sponsor_id);
                  return found ? { ...found, _targetType: a.target_type } : null;
                })
                .filter((s) => {
                  if (!s || seenSponsorIds.has(s.id)) return false;
                  seenSponsorIds.add(s.id);
                  return true;
                });

              if (supporters.length > 0) {
                return (
                  <div style={{ marginBottom: '32px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                      <h3 style={{ fontSize: '1.15rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', margin: 0 }}>Community Supporters</h3>
                      <span style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-muted)', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', padding: '3px 8px', borderRadius: '99px' }}>
                        Local Partners
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '10px' }}>
                      {supporters.map(sponsor => {
                        const roleLabel =
                          sponsor._targetType === 'region' || sponsor._targetType === 'global'
                            ? 'Town Spotlight'
                            : sponsor.tier === 'Headline'
                              ? 'Club Headline Partner'
                              : 'Club Supporter';
                        return (
                        <div key={sponsor.id} onClick={() => navigate.push(`/sponsors/${sponsor.id}`)} className="interactive-press community-supporter-card" style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '14px', padding: '14px', display: 'flex', alignItems: 'center', gap: '14px', cursor: 'pointer' }}>
                          <div style={{ width: '54px', height: '54px', borderRadius: '12px', background: '#FFFFFF', overflow: 'hidden', flexShrink: 0, border: '1px solid var(--hairline-border)' }}>
                            <img src={sponsor.logo} alt={sponsor.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          </div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '0.7rem', color: 'var(--brand-accent)', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.06em', marginBottom: '2px' }}>{roleLabel}</div>
                            <div className="supporter-name" style={{ fontSize: '1rem', color: 'var(--ink-primary)', fontWeight: 700 }}>{sponsor.name}</div>
                            {sponsor.perk ? (
                              <div style={{ fontSize: '0.78rem', color: '#d97706', fontWeight: 600, marginTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                🎁 {sponsor.perk}
                              </div>
                            ) : sponsor.tagline ? (
                              <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>{sponsor.tagline}</div>
                            ) : null}
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  </div>
                );
              }
              return null;
            })()}

            {/* Promoted Experiences hidden while multi-supplier catalog is paused */}

            {/* 9. Quiet Ecosystem Footer (Partner, Sister Groups & Chapters tucked below hairline divider) */}
            {/* Optional Activated Community Modules (Waiver, First-Timer Guide, Team, Support/Donate, Safeguarding) */}
            <CommunityModulesSection
              community={community}
              leaderUser={leaderUser}
              coHostUsers={coHostUsers}
              onOpenProfile={(uid) => navigate.push(`/profile/${uid}`)}
            />

            <div className="community-ecosystem-section">
              {community.id !== 'more-leaders-network' && (
                <div style={{ marginBottom: '24px' }}>
                  <TownCrossPollination currentCommunity={community} />
                </div>
              )}

              {(community.id !== 'more-leaders-network' && community.allow_chapters !== false && community.allowChapters !== false) && (
                <div style={{ marginBottom: '24px' }}>
                  <TownChaptersBlueprint community={community} />
                </div>
              )}

              {/* Claim or Remove Organiser Card (Public Directory Listings) */}
              {isDirectoryMode && (
                <div style={{
                  marginBottom: '24px',
                  padding: '20px',
                  borderRadius: '16px',
                  background: 'rgba(56, 189, 248, 0.06)',
                  border: '1px solid rgba(56, 189, 248, 0.28)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                    <div style={{ maxWidth: '480px' }}>
                      <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '4px' }}>
                        Public Directory Listing
                      </div>
                      <div style={{ fontSize: '1rem', fontWeight: 700, fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', marginBottom: '4px' }}>
                        Are you the organiser of {community?.name}?
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                        Claim this free page to manage events, chat, RSVPs &amp; local club sponsors directly — or ask us to remove this listing anytime.
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setClaimActionMode('claim');
                          setClaimSubmittedType(null);
                          setClaimContactName(user?.name || '');
                          setClaimContactEmail(user?.email || '');
                        }}
                        className="btn btn-primary interactive-press"
                        style={{ fontSize: '0.8rem', padding: '9px 14px', borderRadius: '10px', fontWeight: 700, color: '#FFFFFF' }}
                      >
                        Claim This Free Page
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setClaimActionMode('remove');
                          setClaimSubmittedType(null);
                          setClaimContactName(user?.name || '');
                          setClaimContactEmail(user?.email || '');
                        }}
                        className="btn btn-outline interactive-press"
                        style={{ fontSize: '0.8rem', padding: '9px 12px', borderRadius: '10px', fontWeight: 600 }}
                      >
                        Request Removal
                      </button>
                    </div>
                  </div>

                  {claimSubmittedType && (
                    <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.35)', fontSize: '0.82rem', color: 'var(--ink-primary)', fontWeight: 600 }}>
                      ✓ {claimSubmittedType === 'remove'
                        ? 'Removal request received — our team will unlist this page promptly.'
                        : 'Claim request sent! Our team will verify and send your private 1-click handover link shortly.'}
                    </div>
                  )}

                  {claimActionMode && !claimSubmittedType && (
                    <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                        {claimActionMode === 'remove' ? `Request removal of ${community?.name}` : `Claim ownership of ${community?.name}`}
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px' }}>
                        <input
                          type="text"
                          value={claimContactName}
                          onChange={(e) => setClaimContactName(e.target.value)}
                          placeholder="Your name"
                          style={{ padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontSize: '0.84rem' }}
                        />
                        <input
                          type="email"
                          value={claimContactEmail}
                          onChange={(e) => setClaimContactEmail(e.target.value)}
                          placeholder="Your email (for handover / confirmation)"
                          style={{ padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontSize: '0.84rem' }}
                        />
                      </div>
                      <input
                        type="text"
                        value={claimNote}
                        onChange={(e) => setClaimNote(e.target.value)}
                        placeholder={claimActionMode === 'remove' ? 'Optional note (e.g. group is private / at capacity)' : 'Link to your website/Instagram or role in the club'}
                        style={{ padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', fontSize: '0.84rem' }}
                      />
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          disabled={isSubmittingClaim}
                          onClick={async () => {
                            setIsSubmittingClaim(true);
                            try {
                              await requestCommunityClaimOrRemoval(community.id, {
                                actionType: claimActionMode,
                                contactName: claimContactName,
                                contactEmail: claimContactEmail,
                                note: claimNote,
                              });
                              setClaimSubmittedType(claimActionMode);
                              setClaimActionMode(null);
                              setClaimNote('');
                              toast.success(
                                claimActionMode === 'remove' ? 'Removal Request Sent' : 'Claim Request Sent! 🏛️',
                                'Our team has been notified immediately.'
                              );
                            } catch (err) {
                              toast.error('Could not submit', err?.message || 'Please check your email address and try again.');
                            } finally {
                              setIsSubmittingClaim(false);
                            }
                          }}
                          className="btn btn-primary interactive-press"
                          style={{ padding: '8px 14px', borderRadius: '9px', fontSize: '0.8rem', fontWeight: 700, color: '#FFFFFF' }}
                        >
                          {isSubmittingClaim ? 'Sending...' : claimActionMode === 'remove' ? 'Submit Removal Request' : 'Send Claim Request'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setClaimActionMode(null)}
                          className="btn btn-outline interactive-press"
                          style={{ padding: '8px 12px', borderRadius: '9px', fontSize: '0.8rem' }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(!isDirectoryMode && community.id !== 'more-leaders-network' && community.accepts_pitches !== false) && (
                <div style={{
                  marginBottom: '24px',
                  padding: '20px',
                  borderRadius: '16px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px',
                  flexWrap: 'wrap'
                }}>
                  <div style={{ maxWidth: '460px' }}>
                    <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--brand-accent)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '4px' }}>
                      Work With {community?.name}
                    </div>
                    <div style={{ fontSize: '0.98rem', fontWeight: 700, fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', marginBottom: '4px' }}>
                      Local business, venue, or instructor?
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', lineHeight: 1.45 }}>
                      Back {community?.name} as a local partner, offer a member perk, or pitch a guest workshop.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setPartnerModalTab('sponsor');
                        setShowPartnerModal(true);
                      }}
                      className="btn btn-outline interactive-press"
                      style={{ fontSize: '0.8rem', padding: '8px 14px', borderRadius: '10px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Store size={14} /> Sponsor this club
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPartnerModalTab('session');
                        setShowPartnerModal(true);
                      }}
                      className="btn btn-outline interactive-press"
                      style={{ fontSize: '0.8rem', padding: '8px 14px', borderRadius: '10px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Calendar size={14} /> Pitch a workshop
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Community Guidelines */}
            <div style={{ marginBottom: '24px' }}>
              <button
                onClick={() => setShowRules(!showRules)}
                className="interactive-press"
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '14px 16px', background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border)', borderRadius: '14px',
                  color: 'var(--ink-primary)', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600,
                }}
              >
                <span>📋 Community Guidelines</span>
                {showRules ? <ChevronUp size={18} color="var(--ink-muted)" /> : <ChevronDown size={18} color="var(--ink-muted)" />}
              </button>
              {showRules && (
                <div style={{
                  padding: '16px', marginTop: '8px',
                  background: 'var(--surface-card)', borderRadius: '14px',
                  border: '1px solid var(--hairline-border)',
                  fontSize: '0.9rem', color: 'var(--ink-secondary)', lineHeight: 1.6,
                }}>
                  {/* Display guidelines */}
                  {!editingGuidelines ? (
                    <>
                      <ol style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {(community.guidelines && community.guidelines.length > 0 ? community.guidelines : [
                          'Be respectful and inclusive to all members.',
                          'No spam, self-promotion, or irrelevant content.',
                          'Keep conversations positive and constructive.',
                          'Attend events you RSVP to, or cancel in advance.',
                          "Follow the leader's guidance during group activities."
                        ]).map((g, i) => (
                          <li key={i}>{g}</li>
                        ))}
                      </ol>
                      {isLeader && (
                        <button
                          onClick={() => {
                            setGuidelinesDraft(community.guidelines && community.guidelines.length > 0 ? [...community.guidelines] : [
                              'Be respectful and inclusive to all members.',
                              'No spam, self-promotion, or irrelevant content.',
                              'Keep conversations positive and constructive.',
                              'Attend events you RSVP to, or cancel in advance.',
                              "Follow the leader's guidance during group activities."
                            ]);
                            setEditingGuidelines(true);
                          }}
                          className="interactive-press"
                          style={{ marginTop: '14px', padding: '8px 16px', background: 'rgba(235, 87, 56,0.1)', border: '1px solid rgba(235, 87, 56,0.3)', borderRadius: '8px', color: 'var(--teal-400)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                        >
                          ✏️ Edit Guidelines
                        </button>
                      )}
                    </>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {guidelinesDraft.map((g, i) => (
                        <div key={i} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <span style={{ color: 'var(--slate-500)', fontSize: '0.8rem', minWidth: '20px' }}>{i + 1}.</span>
                          <input
                            value={g}
                            onChange={e => setGuidelinesDraft(prev => prev.map((item, idx) => idx === i ? e.target.value : item))}
                            style={{ flex: 1, padding: '8px 12px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: 'var(--white)', fontSize: '0.85rem' }}
                          />
                          <button
                            onClick={() => setGuidelinesDraft(prev => prev.filter((_, idx) => idx !== i))}
                            style={{ background: 'none', border: 'none', color: 'var(--rose-400)', cursor: 'pointer', padding: '4px', fontSize: '1rem' }}
                          >✕</button>
                        </div>
                      ))}
                      <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                        <input
                          value={newGuideline}
                          onChange={e => setNewGuideline(e.target.value)}
                          placeholder="Add a new guideline..."
                          onKeyDown={e => { if (e.key === 'Enter' && newGuideline.trim()) { setGuidelinesDraft(prev => [...prev, newGuideline.trim()]); setNewGuideline(''); } }}
                          style={{ flex: 1, padding: '8px 12px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: 'var(--white)', fontSize: '0.85rem' }}
                        />
                        <button
                          onClick={() => { if (newGuideline.trim()) { setGuidelinesDraft(prev => [...prev, newGuideline.trim()]); setNewGuideline(''); } }}
                          style={{ padding: '8px 12px', background: 'rgba(235, 87, 56,0.15)', border: '1px solid rgba(235, 87, 56,0.3)', borderRadius: '8px', color: 'var(--teal-400)', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem' }}
                        >+ Add</button>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                        <button
                          onClick={async () => {
                            try {
                              await updateCommunity(community.id, { guidelines: guidelinesDraft });
                              toast.success('Guidelines saved!', 'Your community guidelines have been updated.');
                              setEditingGuidelines(false);
                            } catch (err) {
                              toast.error('Could not save', 'Please try again.');
                            }
                          }}
                          className="btn btn-primary interactive-press"
                          style={{ flex: 1, padding: '10px', borderRadius: '8px', fontSize: '0.85rem' }}
                        >Save Guidelines</button>
                        <button
                          onClick={() => setEditingGuidelines(false)}
                          className="interactive-press"
                          style={{ padding: '10px 16px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: 'var(--slate-300)', cursor: 'pointer', fontSize: '0.85rem' }}
                        >Cancel</button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          
            {/* Report / Flag Community — tucked calmly at bottom with clear text label */}
            <div style={{ marginTop: '8px', marginBottom: '28px', paddingTop: '16px', borderTop: '1px solid var(--hairline-border)', display: 'flex', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={async () => {
                  if (!user?.id) {
                    navigate.push(`/login?redirect=/community/${community.id}`);
                    return;
                  }
                  const confirmed = await confirm({
                    title: 'Report this community?',
                    description: 'Our moderation team will review this community confidentially.',
                    confirmLabel: 'Submit report',
                    tone: 'warning',
                  });
                  if (confirmed) {
                    try {
                      const [{ flagCommunityAction }, { supabase }] = await Promise.all([
                        import('../../../src/lib/actions'),
                        import('../../../src/lib/supabaseClient')
                      ]);
                      const { data: sessionData } = await supabase.auth.getSession();
                      await flagCommunityAction(community.id, 'Flagged by user', sessionData?.session?.access_token);
                      toast.success('Community Reported', 'Our moderation team will review this community.');
                    } catch (err) {
                      toast.error('Error', err.message || 'Could not report community.');
                    }
                  }
                }}
                className="interactive-press"
                style={{
                  background: 'none',
                  border: 'none',
                  padding: '8px 14px',
                  borderRadius: '99px',
                  color: 'var(--ink-muted)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Flag size={13} /> Report or flag this community
              </button>
            </div>
          </>
        )}

        {/* ===== EVENTS TAB ===== */}
        {activeTab === 'events' && (
          !canViewInnerContent ? (
            <div style={{ padding: '36px 24px', textAlign: 'center', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '18px' }}>
              <Shield size={28} color="var(--brand-accent)" style={{ marginBottom: '10px' }} />
              <h3 style={{ margin: '0 0 6px', fontFamily: 'var(--font-heading)', fontSize: '1.15rem', color: 'var(--ink-primary)' }}>
                Members-Only Events
              </h3>
              <p style={{ margin: '0 0 16px', fontSize: '0.86rem', color: 'var(--ink-secondary)', maxWidth: '380px', marginInline: 'auto' }}>
                {isPendingMembership
                  ? `Your request to join ${community.name} is awaiting approval from the organiser.`
                  : `Request to join ${community.name} to view upcoming events, exact locations, and group chat.`}
              </p>
              {!isPendingMembership && (
                <button type="button" onClick={handleJoinLeave} className="btn btn-primary interactive-press" style={{ padding: '10px 20px', borderRadius: '999px', color: '#FFFFFF', fontWeight: 700 }}>
                  Request to Join
                </button>
              )}
            </div>
          ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', margin: '0 0 16px 0' }}>
              <h3 style={{ fontSize: '1.3rem', fontFamily: 'var(--font-heading)', color: 'var(--white)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Calendar size={20} color="var(--teal-400)" /> Upcoming Events ({upcomingEvents.length})
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {isLeader && (
                  <button 
                    onClick={() => navigate.push(`/dashboard?community=${community.id}&tab=events`)}
                    className="btn btn-primary interactive-press"
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      padding: '6px 14px', borderRadius: '99px',
                      fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer'
                    }}
                  >
                    <Plus size={14} /> Schedule Event
                  </button>
                )}
                <button 
                  onClick={() => setShowCalendarModal(true)}
                  className="interactive-press"
                  style={{
                    display: 'flex', alignItems: 'center', gap: '6px',
                    background: 'rgba(235, 87, 56,0.1)', border: '1px solid rgba(235, 87, 56,0.3)',
                    color: 'var(--teal-400)', padding: '6px 14px', borderRadius: '99px',
                    fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer'
                  }}
                >
                  <Calendar size={14} /> Subscribe
                </button>
              </div>
            </div>
            {upcomingEvents.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '24px' }}>
                {upcomingEvents.map(event => {
                  const rsvps = eventRsvps[event.id] || [];
                  return (
                    <div key={event.id} onClick={() => navigate.push(getEventPath(event, events))} className="interactive-press community-event-card" style={{ borderRadius: '16px', overflow: 'hidden', border: '1px solid var(--hairline-border)', background: 'var(--surface-card)', cursor: 'pointer' }}>
                      {event.image && (
                        <div style={{ height: '140px', background: `url(${event.image})`, backgroundSize: 'cover', backgroundPosition: 'center', position: 'relative' }}>
                          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, transparent 50%, rgba(0,0,0,0.6))' }}></div>
                          <div style={{ position: 'absolute', bottom: '10px', left: '12px', background: 'rgba(235, 87, 56,0.9)', padding: '4px 10px', borderRadius: '6px', fontSize: '0.7rem', fontWeight: 700, color: 'var(--white)' }}>
                            {formatEventDate(event.date) || event.date}
                          </div>
                        </div>
                      )}
                      <div style={{ padding: '16px' }}>
                        <div style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--ink-primary)', marginBottom: '6px', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                          {event.title}
                          {getCoHostOtherNames(event) && (
                            <span style={{ fontSize: '0.7rem', background: 'var(--brand-accent-soft)', color: 'var(--brand-accent)', border: '1px solid rgba(235, 87, 56, 0.3)', padding: '2px 9px', borderRadius: '99px', fontWeight: 700 }}>
                              🤝 Co-hosting with {getCoHostOtherNames(event)}
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: '16px', fontSize: '0.8rem', color: 'var(--slate-400)', marginBottom: '8px' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Clock size={14} /> {event.time}</span>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><MapPin size={14} /> {cleanLocationName(event.location)}</span>
                        </div>
                        {event.description && (
                          <p style={{ margin: '0 0 10px 0', fontSize: '0.85rem', color: 'var(--slate-400)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.4 }}>{event.description}</p>
                        )}
                        {rsvps.length > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: 'var(--slate-400)' }}>
                            <div style={{ display: 'flex' }}>
                              {rsvps.slice(0, 3).map((r, i) => {
                                const ru = users.find(u => u.id === r.userId);
                                return <img key={i} src={resolveUserAvatar(ru)} alt="" style={{ width: '22px', height: '22px', borderRadius: '50%', border: '2px solid var(--slate-950)', marginLeft: i > 0 ? '-6px' : 0, objectFit: 'cover' }} />;
                              })}
                            </div>
                            {rsvps.length} going
                          </div>
                        )}
                        <button 
                          onClick={(e) => { e.stopPropagation(); downloadIcs(event, community.name); }} 
                          className="btn btn-outline interactive-press" 
                          style={{ marginTop: '12px', width: '100%', padding: '10px', borderRadius: '10px', fontSize: '0.85rem', display: 'flex', gap: '6px', justifyContent: 'center' }}>
                          <Calendar size={14} /> Add to Calendar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ padding: '36px 20px', textAlign: 'center', background: 'rgba(255,255,255,0.02)', borderRadius: '16px', border: '1px dashed rgba(255,255,255,0.08)', marginBottom: '24px' }}>
                <div style={{ fontSize: '2rem', marginBottom: '8px' }}>📅</div>
                <div style={{ color: 'var(--white)', fontWeight: 600, fontSize: '1rem', marginBottom: '4px' }}>No Upcoming Events</div>
                <p style={{ color: 'var(--slate-400)', fontSize: '0.85rem', margin: '0 0 16px 0' }}>There are no upcoming meetups currently scheduled for this community.</p>
                {isLeader && (
                  <button onClick={() => navigate.push(`/dashboard?community=${community.id}&tab=events`)} className="btn btn-primary interactive-press" style={{ padding: '8px 18px', fontSize: '0.85rem', borderRadius: '10px' }}>
                    + Schedule an Event
                  </button>
                )}
              </div>
            )}

            {/* Past & Archived Events */}
            {pastEvents.length > 0 && (
              <div style={{ marginTop: '28px', paddingTop: '20px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <input
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  ref={pastEventPhotoInputRef}
                  onChange={handleUploadPastEventPhoto}
                  style={{ display: 'none' }}
                />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <h4 style={{ fontSize: '1.15rem', fontFamily: 'var(--font-heading)', color: 'var(--slate-300)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Archive size={18} color="var(--slate-400)" /> Past Events ({pastEvents.length})
                  </h4>
                  <span style={{ fontSize: '0.7rem', color: 'var(--slate-400)', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', padding: '2px 8px', borderRadius: '12px', fontWeight: 600 }}>Archived</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {pastEvents.map(event => {
                    const rsvps = eventRsvps[event.id] || [];
                    return (
                      <div key={event.id} onClick={() => navigate.push(getEventPath(event, events))} className="interactive-press community-event-card" style={{ borderRadius: '16px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.05)', background: 'rgba(255,255,255,0.015)', opacity: 0.85, cursor: 'pointer' }}>
                        {event.image && (
                          <div style={{ height: '120px', background: `url(${event.image})`, backgroundSize: 'cover', backgroundPosition: 'center', position: 'relative', filter: 'saturate(0.8)' }}>
                            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, transparent 40%, rgba(27, 27, 27,0.8))' }}></div>
                            <div style={{ position: 'absolute', top: '10px', right: '10px', background: 'rgba(51,65,85,0.85)', backdropFilter: 'blur(6px)', border: '1px solid rgba(255,255,255,0.1)', padding: '3px 8px', borderRadius: '6px', fontSize: '0.65rem', fontWeight: 700, color: 'var(--slate-300)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                              Archived
                            </div>
                            <div style={{ position: 'absolute', bottom: '10px', left: '12px', background: 'rgba(51,65,85,0.9)', padding: '4px 10px', borderRadius: '6px', fontSize: '0.7rem', fontWeight: 700, color: 'var(--slate-200)' }}>
                              {formatEventDate(event.date) || event.date}
                            </div>
                          </div>
                        )}
                        <div style={{ padding: '16px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
                            <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                              {event.title}
                              {getCoHostOtherNames(event) && (
                                <span style={{ fontSize: '0.68rem', background: 'var(--brand-accent-soft)', color: 'var(--brand-accent)', border: '1px solid rgba(235, 87, 56, 0.28)', padding: '2px 8px', borderRadius: '99px', fontWeight: 700 }}>
                                  🤝 Co-hosted with {getCoHostOtherNames(event)}
                                </span>
                              )}
                            </div>
                            {!event.image && (
                              <span style={{ fontSize: '0.65rem', background: 'rgba(51,65,85,0.6)', color: 'var(--slate-400)', padding: '2px 6px', borderRadius: '4px', fontWeight: 600, textTransform: 'uppercase' }}>Past Event</span>
                            )}
                          </div>
                          <div style={{ display: 'flex', gap: '16px', fontSize: '0.8rem', color: 'var(--slate-400)', marginBottom: '8px' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Clock size={14} /> {event.time}</span>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><MapPin size={14} /> {cleanLocationName(event.location)}</span>
                          </div>
                          {event.description && (
                            <p style={{ margin: '0 0 10px 0', fontSize: '0.85rem', color: 'var(--slate-400)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.4 }}>{event.description}</p>
                          )}
                          {rsvps.length > 0 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: 'var(--slate-400)' }}>
                              <div style={{ display: 'flex' }}>
                                {rsvps.slice(0, 3).map((r, i) => {
                                  const ru = users.find(u => u.id === r.userId);
                                  return <img key={i} src={resolveUserAvatar(ru)} alt="" style={{ width: '22px', height: '22px', borderRadius: '50%', border: '2px solid var(--slate-950)', marginLeft: i > 0 ? '-6px' : 0, objectFit: 'cover' }} />;
                                })}
                              </div>
                              {rsvps.length} attended
                            </div>
                          )}
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
                            {(isMember || isLeader || !user?.id) && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!user?.id) {
                                    navigate.push(`/login?redirect=/community/${communityId}`);
                                    return;
                                  }
                                  if (uploadingPastEventId) return;
                                  setTargetPastEventId(event.id);
                                  setTimeout(() => pastEventPhotoInputRef.current?.click(), 0);
                                }}
                                disabled={uploadingPastEventId === event.id}
                                className="btn btn-outline interactive-press"
                                style={{ flex: 1, minWidth: '120px', padding: '9px 12px', borderRadius: '10px', fontSize: '0.82rem', display: 'flex', gap: '6px', justifyContent: 'center', alignItems: 'center', color: 'var(--teal-300)', borderColor: 'rgba(235, 87, 56,0.35)' }}
                              >
                                <Camera size={14} /> {uploadingPastEventId === event.id ? 'Uploading...' : `Add Photo${event.galleryImages?.length ? ` (${event.galleryImages.length})` : ''}`}
                              </button>
                            )}
                            {isLeader && (
                              <>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigate.push(`/dashboard?community=${community.id}&duplicateEvent=${event.id}`);
                                  }}
                                  className="btn btn-outline interactive-press"
                                  style={{ flex: 1, minWidth: '120px', padding: '9px 12px', borderRadius: '10px', fontSize: '0.82rem', display: 'flex', gap: '6px', justifyContent: 'center', alignItems: 'center', color: 'var(--ink-primary)', borderColor: 'var(--hairline-border-strong)' }}
                                >
                                  <Copy size={14} /> Duplicate Event
                                </button>
                                {extractEventPhotoUrls(event).length > 0 && (
                                  <button 
                                    onClick={(e) => { e.stopPropagation(); handleGenerateFomoReel(event); }} 
                                    className="btn interactive-press" 
                                    style={{ flex: 1, minWidth: '140px', padding: '9px 12px', borderRadius: '10px', fontSize: '0.82rem', display: 'flex', gap: '6px', justifyContent: 'center', alignItems: 'center', background: 'linear-gradient(135deg, var(--teal-500), var(--teal-600))', color: 'var(--white)', border: 'none', fontWeight: 600 }}>
                                    <Sparkles size={14} /> Post Event Recap
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
          )
        )}

        {/* ===== PHOTOS SECTION (SHOWN ON CHAT & PHOTOS TAB) ===== */}
        {(activeTab === 'feed' || activeTab === 'photos') && canViewInnerContent && (
          <div id="community-photos-section" style={{ marginTop: '24px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '18px', padding: '16px', maxWidth: '100%', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
              <h3 style={{ fontSize: '1.15rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', margin: 0 }}>
                📸 Photos &amp; Moments
              </h3>
              {(isMember || isLeader) && (
                <>
                  <input type="file" ref={fileInputRef} accept="image/*,video/*" multiple style={{ display: 'none' }} onChange={handleUploadPhoto} />
                  <button onClick={() => !isUploadingPhoto && fileInputRef.current?.click()} disabled={isUploadingPhoto} className="btn btn-outline interactive-press" style={{ padding: '7px 12px', borderRadius: '99px', fontSize: '0.78rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Camera size={14} /> {isUploadingPhoto ? 'Uploading...' : '+ Add Photos / Videos'}
                  </button>
                </>
              )}
            </div>
            {galleryPhotos.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px', width: '100%' }}>
                {galleryPhotos.map((photo, idx) => (
                  <div key={idx} style={{ borderRadius: '12px', overflow: 'hidden', aspectRatio: idx === 0 ? '16/10' : '1/1', gridColumn: idx === 0 ? 'span 2' : 'span 1', position: 'relative', minWidth: 0, background: '#000' }}>
                    {isVideoUrl(photo.url) ? (
                      <video src={photo.url} controls playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    ) : (
                      <img src={photo.url} alt={`Gallery ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    )}
                    {photo.uploaderId !== 'stock' && (isLeader || photo.uploaderId === user?.id) && (
                      <button 
                        onClick={(e) => handleDeletePhoto(idx, e)}
                        style={{ position: 'absolute', top: '8px', right: '8px', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '50%', padding: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Trash2 size={14} color="#ef4444" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ padding: '28px 16px', textAlign: 'center', background: 'var(--surface-elevated)', borderRadius: '14px', border: '1px dashed var(--hairline-border)' }}>
                <div style={{ fontSize: '1.75rem', marginBottom: '8px' }}>📸</div>
                <div style={{ color: 'var(--ink-primary)', fontWeight: 700, fontSize: '0.92rem', marginBottom: '4px' }}>No community photos yet</div>
                <p style={{ color: 'var(--ink-muted)', fontSize: '0.82rem', margin: 0 }}>Photos from meetups and events will appear here once uploaded.</p>
              </div>
            )}
          </div>
        )}

        {/* ===== MEMBERS TAB ===== */}
        {(activeTab === 'members' || activeTab === 'services' || activeTab === 'suggestions') && (
          !canViewInnerContent ? (
            <div style={{ padding: '36px 24px', textAlign: 'center', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '18px' }}>
              <Shield size={28} color="var(--brand-accent)" style={{ marginBottom: '10px' }} />
              <h3 style={{ margin: '0 0 6px', fontFamily: 'var(--font-heading)', fontSize: '1.15rem', color: 'var(--ink-primary)' }}>
                Members-Only Directory
              </h3>
              <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                {isPendingMembership ? 'Your join request is awaiting leader approval.' : `Request to join ${community.name} to see fellow members.`}
              </p>
            </div>
          ) : (
            <MemberDirectory communityId={communityId} />
          )
        )}

        {/* ===== SERVICES TAB ===== */}
        {activeTab === 'services' && (
          <>
            <h3 style={{ fontSize: '1.3rem', fontFamily: 'var(--font-heading)', color: 'var(--white)', margin: '0 0 16px 0' }}>
              Services & Perks
            </h3>
            
            {isLeader && (
              <div style={{ marginBottom: '24px' }}>
                <h4 style={{ fontSize: '1rem', color: 'var(--slate-300)', marginBottom: '12px' }}>Pending Pitches</h4>
                {services.filter(s => s.communityId === communityId && s.status === 'pending').length === 0 ? (
                  <div style={{ padding: '16px', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', border: '1px dashed rgba(255,255,255,0.1)', color: 'var(--slate-500)', fontSize: '0.85rem' }}>
                    No pending pitches to review.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {services.filter(s => s.communityId === communityId && s.status === 'pending').map(srv => {
                      const srvUser = users.find(u => u.id === srv.userId) || { name: 'Member', avatar: '/images/default-avatar.svg' };
                      return (
                        <div key={srv.id} style={{ background: 'var(--slate-800)', border: '1px solid var(--amber-500)', borderRadius: '12px', padding: '16px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div>
                              <div style={{ fontWeight: 700, color: 'var(--white)', fontSize: '1.05rem' }}>{srv.title}</div>
                              <div style={{ fontSize: '0.8rem', color: 'var(--slate-400)', marginBottom: '8px' }}>By {srvUser.name} • {srv.category}</div>

                              {srv.isPremium ? (
                                <div style={{ 
                                  background: 'rgba(245, 158, 11, 0.1)', 
                                  border: '1px solid rgba(245, 158, 11, 0.3)', 
                                  borderRadius: '8px', 
                                  padding: '6px 10px', 
                                  fontSize: '0.78rem', 
                                  color: '#fbbf24', 
                                  fontWeight: 700, 
                                  marginBottom: '10px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: '6px'
                                }}>
                                  <span>💰 £15.00/mo Sponsor Offer</span>
                                  <span style={{ color: '#34d399' }}>You earn £12.00/mo for club fund (80%)</span>
                                </div>
                              ) : (
                                <div style={{ 
                                  background: 'rgba(56, 189, 248, 0.08)', 
                                  border: '1px solid rgba(56, 189, 248, 0.25)', 
                                  borderRadius: '8px', 
                                  padding: '5px 8px', 
                                  fontSize: '0.75rem', 
                                  color: '#7dd3fc', 
                                  marginBottom: '10px',
                                  display: 'inline-block'
                                }}>
                                  Community Perk Offer (Free listing)
                                </div>
                              )}

                              <p style={{ margin: '0 0 12px 0', fontSize: '0.9rem', color: 'var(--slate-300)', lineHeight: 1.4 }}>{srv.description}</p>
                              {srv.perk && (
                                <div style={{ background: 'rgba(234,179,8,0.1)', padding: '8px 12px', borderRadius: '8px', color: 'var(--amber-300)', fontSize: '0.85rem', marginBottom: '12px' }}>
                                  🎁 Exclusive Member Perk: {srv.perk}
                                </div>
                              )}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button onClick={() => updateServiceStatus(srv.id, 'approved')} className="btn interactive-press" style={{ flex: 1, padding: '9px', borderRadius: '10px', background: srv.isPremium ? 'linear-gradient(135deg, #10b981 0%, #EB5738 100%)' : 'var(--teal-500)', color: '#090d16', border: 'none', fontWeight: 700, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px' }}>
                              <Check size={16} /> {srv.isPremium ? 'Accept Sponsor (£12/mo)' : 'Approve Perk'}
                            </button>
                            <button onClick={() => updateServiceStatus(srv.id, 'rejected')} className="btn interactive-press" style={{ flex: 1, padding: '9px', borderRadius: '10px', background: 'rgba(255,255,255,0.05)', color: 'var(--slate-300)', border: '1px solid rgba(255,255,255,0.1)', fontWeight: 600, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px' }}>
                              <X size={16} /> Decline (Quietly)
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {services.filter(s => s.communityId === communityId && s.status === 'approved').length === 0 ? (
                <div style={{ padding: '40px 20px', textAlign: 'center', background: 'rgba(255,255,255,0.02)', borderRadius: '16px', border: '1px dashed rgba(255,255,255,0.1)' }}>
                  <div style={{ fontSize: '2rem', marginBottom: '12px' }}>💼</div>
                  <p style={{ color: 'var(--slate-400)', margin: 0 }}>No services listed yet.</p>
                </div>
              ) : (
                services.filter(s => s.communityId === communityId && s.status === 'approved')
                .sort((a, b) => (b.isPremium === a.isPremium ? 0 : b.isPremium ? 1 : -1))
                .map(srv => {
                  const srvUser = users.find(u => u.id === srv.userId) || { name: 'Member', avatar: '/images/default-avatar.svg' };
                  return (
                    <div key={srv.id} style={{ 
                      background: srv.isPremium ? 'linear-gradient(to bottom right, rgba(234,179,8,0.05), rgba(0,0,0,0))' : 'rgba(255,255,255,0.02)', 
                      border: `1px solid ${srv.isPremium ? 'rgba(234,179,8,0.3)' : 'rgba(255,255,255,0.06)'}`, 
                      borderRadius: '16px', 
                      padding: '20px'
                    }}>
                      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', marginBottom: '12px' }}>
                        <img src={srvUser.avatar} alt={srvUser.name} style={{ width: '48px', height: '48px', borderRadius: '12px', objectFit: 'cover' }} />
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div style={{ fontWeight: 700, color: 'var(--white)', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                              {srv.title}
                              {srv.isPremium && <span style={{ fontSize: '0.65rem', background: 'var(--amber-500)', color: 'var(--white)', padding: '2px 6px', borderRadius: '6px', fontWeight: 700, textTransform: 'uppercase' }}>Featured</span>}
                            </div>
                          </div>
                          <div style={{ fontSize: '0.85rem', color: 'var(--slate-400)' }}>{srv.category} • {srvUser.name}</div>
                        </div>
                      </div>
                      
                      <p style={{ margin: '0 0 16px 0', color: 'var(--slate-200)', fontSize: '0.95rem', lineHeight: 1.5 }}>
                        {srv.description}
                      </p>
                      
                      {srv.perk && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(234,179,8,0.1)', padding: '12px', borderRadius: '12px', color: 'var(--amber-300)', fontSize: '0.9rem', fontWeight: 600 }}>
                          <Sparkles size={16} />
                          {srv.perk}
                        </div>
                      )}
                      
                      <button onClick={() => navigate.push(`/chat/dm/${srvUser.id}`)} className="btn btn-outline interactive-press" style={{ width: '100%', marginTop: '16px', padding: '10px', borderRadius: '10px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', fontSize: '0.9rem' }}>
                        <MessageCircle size={16} /> Message to Enquire
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {isMember && (
              <button 
                onClick={() => {
                  setPartnerModalTab('sponsor');
                  setShowPartnerModal(true);
                }}
                className="btn btn-primary interactive-press" 
                style={{ width: '100%', marginTop: '24px', padding: '16px', borderRadius: '14px', fontSize: '1.05rem', fontWeight: 700, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', boxShadow: '0 8px 24px rgba(235, 87, 56,0.2)' }}
              >
                <Store size={18} /> Sponsor This Club
              </button>
            )}
          </>
        )}

      </div>
          </div>

          {/* Right Sticky Sidebar (Desktop only) */}
          <div className="community-sticky-sidebar">
            {/* More Community Pass Card */}
            <div className="community-pass-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <img src="/logo.png" className="theme-invert" alt="More Community" style={{ height: '18px' }} />
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--teal-400)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Community Pass
                  </span>
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '2px 8px', borderRadius: '99px', background: 'var(--brand-accent-soft)', color: 'var(--teal-300)' }}>
                  {Number(community.subscription_price || 0) > 0 ? `£${community.subscription_price}/mo` : 'Free to Join'}
                </span>
              </div>

              <h3 style={{ margin: '0 0 6px 0', fontSize: '1.25rem', fontFamily: 'var(--font-heading)', color: 'var(--white)', fontWeight: 800 }}>
                {community.name}
              </h3>
              <p style={{ margin: '0 0 16px 0', fontSize: '0.84rem', color: 'var(--slate-400)', lineHeight: 1.4 }}>
                Join {community.members || memberList.length || 1} local {(community.members || memberList.length || 1) === 1 ? 'member' : 'members'} for events, meetups, and group chats.
              </p>

              {/* Main Action Button */}
              {isMember ? (
                <div style={{ marginBottom: '12px' }}>
                  <div className="community-member-status-badge" style={{ width: '100%', padding: '12px', fontSize: '0.92rem', fontWeight: 700, borderRadius: '12px', border: '1px solid rgba(242, 114, 87,0.3)', color: 'var(--teal-300)', background: 'var(--brand-accent-soft)', textAlign: 'center', marginBottom: '8px' }}>
                    ✓ You're a Member
                  </div>
                  {community.whatsapp_group && (
                    <a
                      href={community.whatsapp_group.startsWith('http') ? community.whatsapp_group : `https://${community.whatsapp_group}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="interactive-press"
                      style={{
                        width: '100%', padding: '12px', borderRadius: '12px',
                        background: 'var(--brand-secondary)', color: '#FFFFFF', fontWeight: 700, fontSize: '0.9rem',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                        textDecoration: 'none', marginBottom: '8px'
                      }}
                    >
                      <MessageCircle size={18} /> Open WhatsApp Chat
                    </a>
                  )}
                  <button
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleJoinLeave(); }}
                    style={{ background: 'none', border: 'none', color: 'var(--slate-500)', fontSize: '0.78rem', cursor: 'pointer', textDecoration: 'underline', width: '100%', textAlign: 'center' }}
                  >
                    Leave Community
                  </button>
                </div>
              ) : isPendingMembership ? (
                <div style={{ marginBottom: '12px' }}>
                  <div style={{ width: '100%', padding: '13px', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.14)', border: '1px solid rgba(245, 158, 11, 0.4)', color: '#d97706', fontSize: '0.9rem', fontWeight: 800, textAlign: 'center', marginBottom: '8px' }}>
                    ⏳ Join Request Pending Approval
                  </div>
                  <button
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); confirmLeave(); }}
                    style={{ background: 'none', border: 'none', color: 'var(--ink-muted)', fontSize: '0.76rem', cursor: 'pointer', textDecoration: 'underline', width: '100%', textAlign: 'center' }}
                  >
                    Cancel Request
                  </button>
                </div>
              ) : (
                <div style={{ marginBottom: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {isDirectoryMode && directoryExternalUrl && (
                    <a
                      href={directoryExternalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackDirectoryClick?.(community.id)}
                      className="btn btn-primary interactive-press"
                      style={{ width: '100%', padding: '14px', borderRadius: '12px', fontSize: '0.96rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', textDecoration: 'none', color: '#FFFFFF', boxSizing: 'border-box' }}
                    >
                      <ExternalLink size={16} /> Visit Official Website / Join
                    </a>
                  )}
                  <button
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleJoinLeave(); }}
                    className={isDirectoryMode && directoryExternalUrl ? 'btn btn-outline interactive-press' : 'btn btn-primary interactive-press'}
                    style={{ width: '100%', padding: isDirectoryMode && directoryExternalUrl ? '11px 14px' : '14px', borderRadius: '12px', fontSize: isDirectoryMode && directoryExternalUrl ? '0.88rem' : '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', boxShadow: isDirectoryMode && directoryExternalUrl ? 'none' : '0 6px 20px rgba(235, 87, 56,0.3)' }}
                  >
                    {isDirectoryMode
                      ? (!user?.id ? 'Sign In to Follow / Save' : "I'm Interested / Follow")
                      : requiresJoinApproval
                        ? (!user?.id ? 'Sign In to Request Access' : 'Request to Join')
                        : Number(community.subscription_price || 0) > 0
                          ? (!user?.id ? `Sign In to Join (£${community.subscription_price}/mo)` : `Join Community — £${community.subscription_price}/mo`)
                          : (!user?.id ? 'Sign In to Join (Free)' : "Join Community — it's free")}
                  </button>
                </div>
              )}

              {/* Quick Next Event Widget */}
              {nextEvent && canViewInnerContent && (
                <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--teal-400)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '6px' }}>
                    Next Event
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--white)', marginBottom: '4px' }}>
                    {nextEvent.title}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--slate-400)', marginBottom: '10px' }}>
                    {formatEventDate(nextEvent.date) || nextEvent.date} at {nextEvent.time}
                  </div>
                  <button
                    onClick={() => navigate.push(getEventPath(nextEvent, events))}
                    className="interactive-press"
                    style={{
                      width: '100%', padding: '9px 12px', borderRadius: '10px',
                      background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                      color: 'var(--slate-200)', fontSize: '0.82rem', fontWeight: 600,
                      cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                    }}
                  >
                    <Calendar size={14} /> RSVP &amp; View Details
                  </button>
                </div>
              )}

              {/* Accurate Community Trust & Reassurance Footer */}
              <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <Shield size={18} color="var(--teal-400)" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div style={{ flex: 1 }}>
                  {hasValidRecordedInsurance(community) ? (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 700, color: 'var(--white)' }}>
                        <span>Insured Local Host</span>
                        <InfoExplainer explainerKey="page_community" size={13} />
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)', lineHeight: 1.35, marginTop: '2px' }}>
                        Host has recorded independent UK Public Liability cover ({community.insurance_tier}) alongside community safety guidelines.
                      </div>
                    </>
                  ) : community.verified ? (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 700, color: 'var(--white)' }}>
                        <span>Verified Local Community</span>
                        <InfoExplainer explainerKey="page_community" size={13} />
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)', lineHeight: 1.35, marginTop: '2px' }}>
                        Vetted local organiser &amp; community guidelines. Most newcomers arrive solo — leave anytime.
                      </div>
                    </>
                  ) : (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 700, color: 'var(--white)' }}>
                        <span>{Number(community.subscription_price || 0) > 0 ? 'Welcoming Local Club' : 'Free & Welcoming Local Club'}</span>
                        <InfoExplainer explainerKey="page_community" size={13} />
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)', lineHeight: 1.35, marginTop: '2px' }}>
                        Most newcomers arrive solo. Mute notifications or leave anytime — zero lock-in.
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      {isServiceModalOpen && (
        <CreateServiceModal isOpen={true} communityId={communityId} onClose={() => setIsServiceModalOpen(false)} />
      )}

      <CreateIdeaModal 
        isOpen={showIdeaModal} 
        onClose={() => setShowIdeaModal(false)} 
        communityId={communityId} 
      />

      <CommunityPartnerModal
        isOpen={showPartnerModal}
        onClose={() => setShowPartnerModal(false)}
        community={community}
        initialTab={partnerModalTab}
        lockedMode={true}
      />
      
      {showReviewForm && (
        <ReviewForm communityId={communityId} onClose={() => setShowReviewForm(false)} />
      )}

      {/* Join Community Guidelines Agreement Modal */}
      {showJoinGuidelinesModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(18, 18, 18,0.85)', backdropFilter: 'blur(12px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: 'var(--slate-900)', borderRadius: '24px', padding: '28px 24px', width: '100%', maxWidth: '440px', border: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', gap: '16px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(235, 87, 56,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--teal-400)' }}>
                  <Shield size={22} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--white)', fontFamily: 'var(--font-heading)' }}>
                    Community Guidelines
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--teal-300)' }}>
                    Joining {community.name}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowJoinGuidelinesModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--slate-400)', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ margin: 0, color: 'var(--slate-300)', fontSize: '0.85rem', lineHeight: 1.5 }}>
              To ensure every member feels welcomed, respected, and safe, please review our group norms before joining:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: 'rgba(255,255,255,0.02)', padding: '14px', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.05)' }}>
              {(community.guidelines && community.guidelines.length > 0 ? community.guidelines : [
                'Be respectful, inclusive, and kind to all members at all times.',
                'No unsolicited commercial sales pitches, promotions, or spam.',
                'Attend events you RSVP to, or cancel at least 24 hours in advance.',
                'Respect member privacy and keep private group conversations confidential.'
              ]).map((rule, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 6px', borderRadius: '6px', background: 'rgba(235, 87, 56,0.15)', color: 'var(--teal-300)', marginTop: '2px', flexShrink: 0 }}>
                    #{idx + 1}
                  </span>
                  <span style={{ fontSize: '0.82rem', color: 'var(--slate-200)', lineHeight: 1.45, flex: 1 }}>
                    {rule}
                  </span>
                </div>
              ))}
            </div>

            {(community.require_approval || communityVisibilityMode === 'private') && !hasValidInviteLink && (
              <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)', color: '#fbbf24', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Info size={16} style={{ flexShrink: 0 }} />
                <span>This community reviews new members. A join request will be sent to the organiser for approval.</span>
              </div>
            )}

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', padding: '4px 2px' }}>
              <input
                type="checkbox"
                checked={guidelinesAgreed}
                onChange={e => setGuidelinesAgreed(e.target.checked)}
                style={{ width: '18px', height: '18px', marginTop: '2px', accentColor: 'var(--teal-500)', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '0.8rem', color: 'var(--slate-300)', lineHeight: 1.4 }}>
                I agree to adhere to these community guidelines and respect fellow members.
              </span>
            </label>

            <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={() => setShowJoinGuidelinesModal(false)}
                className="interactive-press"
                style={{ flex: 1, padding: '12px', borderRadius: '12px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--slate-300)', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!guidelinesAgreed || isJoining}
                onClick={confirmJoinWithGuidelines}
                className="btn btn-primary interactive-press"
                style={{ flex: 2, padding: '12px', borderRadius: '12px', fontSize: '0.9rem', fontWeight: 700, opacity: (!guidelinesAgreed || isJoining) ? 0.6 : 1, cursor: (!guidelinesAgreed || isJoining) ? 'not-allowed' : 'pointer' }}
              >
                {isJoining ? (requiresJoinApproval ? 'Sending Request...' : 'Joining...') : (requiresJoinApproval ? 'Agree & Request to Join' : 'Agree & Join')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showLeaveModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(18, 18, 18,0.85)', backdropFilter: 'blur(10px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: 'var(--slate-900)', borderRadius: '24px', padding: '32px 24px', width: '100%', maxWidth: '400px', border: '1px solid rgba(255,255,255,0.1)', textAlign: 'center' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(244,63,94,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px auto' }}>
              <Heart size={32} color="var(--rose-400)" style={{ animation: 'pulse 2s infinite' }} />
            </div>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '1.4rem', color: 'var(--white)', fontFamily: 'var(--font-heading)' }}>Leaving so soon?</h3>
            <p style={{ margin: '0 0 24px 0', color: 'var(--slate-400)', fontSize: '0.95rem', lineHeight: 1.5 }}>
              By leaving <strong>{community.name}</strong>, you'll miss out on future events, lively discussions, and real-life connections.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button 
                onClick={() => setShowLeaveModal(false)}
                className="btn btn-primary interactive-press" 
                style={{ padding: '14px', borderRadius: '14px', fontSize: '1rem', fontWeight: 600, boxShadow: '0 8px 24px rgba(235, 87, 56,0.2)' }}
              >
                Actually, I'll stay
              </button>
              <button 
                onClick={confirmLeave}
                className="interactive-press" 
                style={{ background: 'transparent', border: 'none', color: 'var(--slate-500)', padding: '14px', fontSize: '0.95rem', fontWeight: 500, cursor: 'pointer' }}
              >
                Yes, leave community
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Reel Viewer */}
      {showReelViewer !== null && (
        <ReelViewer 
          highlights={community.highlights || []}
          initialIndex={showReelViewer}
          onClose={() => setShowReelViewer(null)}
          isLeader={isLeader}
          onDeleteHighlight={async (id) => {
            const updated = (community.highlights || []).filter(h => h.id !== id);
            await updateCommunity(communityId, { highlights: updated });
            if (updated.length === 0) setShowReelViewer(null);
          }}
        />
      )}

      {/* Video Uploader */}
      {showUploader && (
        <VideoUploader 
          user={user}
          onCancel={() => setShowUploader(false)}
          onUploadComplete={async (url) => {
            await addCommunityHighlight(communityId, url, 'New Highlight');
            setShowUploader(false);
          }}
        />
      )}

      {/* Calendar Subscription Modal */}
      <BaseModal
        isOpen={showCalendarModal}
        onClose={() => setShowCalendarModal(false)}
        size="sm"
        closedby="any"
        title="Subscribe to Calendar"
        subtitle={`Sync ${community.name} meetups directly to your phone. Recurring events auto-update.`}
        icon={<Calendar size={20} />}
      >
        {(() => {
          const urls = getCalendarFeedUrls(community.id, community.calendar_token);
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <a
                href={urls.webcal}
                className="interactive-press"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  padding: '14px 16px',
                  borderRadius: '14px',
                  textDecoration: 'none',
                  color: 'var(--ink-primary)',
                }}
              >
                <span style={{ fontSize: '1.4rem' }}>🍏</span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>Apple Calendar (iPhone &amp; Mac)</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>One-tap subscribe with automatic updates</div>
                </div>
              </a>

              <a
                href={urls.google}
                target="_blank"
                rel="noopener noreferrer"
                className="interactive-press"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  padding: '14px 16px',
                  borderRadius: '14px',
                  textDecoration: 'none',
                  color: 'var(--ink-primary)',
                }}
              >
                <span style={{ fontSize: '1.4rem' }}>📅</span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>Google Calendar</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>Sync with your Google account</div>
                </div>
              </a>

              <button
                type="button"
                onClick={() => {
                  if (navigator.clipboard) {
                    navigator.clipboard.writeText(urls.http);
                    toast.success('Feed Link Copied!', 'Paste into Outlook or any calendar app.');
                  }
                }}
                className="interactive-press"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  background: 'var(--brand-accent-soft)',
                  border: '1px solid rgba(235, 87, 56, 0.3)',
                  padding: '14px 16px',
                  borderRadius: '14px',
                  color: 'var(--brand-accent)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  width: '100%',
                }}
              >
                <span style={{ fontSize: '1.4rem' }}>📋</span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>Copy .ICS Feed URL</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>For Outlook, Proton, or manual subscription</div>
                </div>
              </button>
            </div>
          );
        })()}
      </BaseModal>
      
      {/* Mobile Floating Bottom Action Dock */}
      <div className="community-mobile-dock">
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--brand-accent)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {Number(community.subscription_price || 0) > 0 ? `£${community.subscription_price}/mo` : 'Free to Join'}
          </div>
          <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--ink-primary)', maxWidth: '185px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {nextEvent ? `Next: ${formatEventDate(nextEvent.date) || nextEvent.date}` : community.name}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          {isMember ? (
            <>
              <button
                type="button"
                onClick={() => navigate.push(`/chat?communityId=${community.id}`)}
                className="interactive-press"
                style={{
                  padding: '9px 14px', borderRadius: '12px',
                  background: 'var(--brand-accent)', color: '#ffffff', fontWeight: 700, fontSize: '0.84rem',
                  display: 'inline-flex', alignItems: 'center', gap: '6px', border: 'none', cursor: 'pointer',
                }}
              >
                <MessageCircle size={15} /> Club Chat
              </button>
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleJoinLeave(); }}
                className="interactive-press"
                style={{
                  padding: '9px 11px', borderRadius: '12px',
                  background: 'var(--surface-elevated)', color: 'var(--ink-secondary)',
                  border: '1px solid var(--hairline-border-strong)', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer',
                }}
              >
                Leave
              </button>
            </>
          ) : (
            <button
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleJoinLeave(); }}
              className="btn btn-primary interactive-press"
              style={{
                padding: '11px 20px', borderRadius: '12px', fontSize: '0.92rem', fontWeight: 800,
                boxShadow: '0 4px 16px rgba(235, 87, 56,0.3)'
              }}
            >
              {isPendingMembership
                ? '⏳ Request Pending'
                : requiresJoinApproval
                  ? 'Request to Join'
                  : Number(community.subscription_price || 0) > 0
                    ? `Join — £${community.subscription_price}/mo`
                    : 'Join Community'}
            </button>
          )}
        </div>
      </div>
      {embeddedCheckout && (
        <StripeEmbeddedCheckoutModal
          isOpen={true}
          clientSecret={embeddedCheckout.clientSecret}
          stripeAccount={embeddedCheckout.stripeAccount}
          sessionId={embeddedCheckout.sessionId}
          returnUrl={embeddedCheckout.returnUrl}
          title={embeddedCheckout.title}
          subtitle="Complete your community membership securely inside More Community"
          onClose={() => setEmbeddedCheckout(null)}
        />
      )}

      {pitchExperienceTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pitch ${pitchExperienceTarget.title}`}
          onClick={() => setPitchExperienceTarget(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0, 0, 0, 0.72)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <form
            onSubmit={handleConfirmPitchExperience}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '420px',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '20px',
              padding: '22px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.15rem', color: 'var(--ink-primary)' }}>
              Pitch &ldquo;{pitchExperienceTarget.title}&rdquo;
            </h3>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
              Add a quick note to share this experience idea with the group feed.
            </p>
            <textarea
              rows={3}
              value={pitchExperienceMessage}
              onChange={(e) => setPitchExperienceMessage(e.target.value)}
              placeholder="I think this would be really fun for us!"
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '12px',
                border: '1px solid var(--hairline-border-strong)',
                background: 'var(--surface-elevated)',
                color: 'var(--ink-primary)',
                fontSize: '0.9rem',
                fontFamily: 'inherit',
                resize: 'vertical',
                boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setPitchExperienceTarget(null)}
                style={{ padding: '10px 16px', borderRadius: '11px', fontWeight: 700 }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ padding: '10px 18px', borderRadius: '11px', fontWeight: 700, color: '#FFFFFF' }}
              >
                Post to Feed
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog {...confirmDialogProps} />
    </div>
  );
}
