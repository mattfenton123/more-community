"use client";
import { supabase } from '../../src/lib/supabaseClient';
import { useState, useRef, useMemo, useEffect } from 'react';
import { WarningCircle as AlertCircle, Money as Banknote, Copy, Crop, Printer, ArrowSquareOut as ExternalLink, Question as HelpCircle, Users, CalendarBlank as Calendar, Camera, ChatCircle as MessageCircle, ChatText as MessageSquare, TrendUp as TrendingUp, MagnifyingGlass as Search, Plus, MapPin, Image as ImageIcon, CreditCard, CaretRight as ChevronRight, CaretLeft as ChevronLeft, DownloadSimple as Download, Pulse as Activity, Globe, Heart, CrownSimple as Crown, Info, X, MapTrifold as Map, Lightning as Zap, EnvelopeSimple as Mail, Trash as Trash2, UserCheck, Prohibit as Ban, CaretDown as ChevronDown, CaretUp as ChevronUp, GearSix as Settings, Megaphone, QrCode, ChartBar as BarChart3, Ticket, Scan as ScanLine, UserPlus, CurrencyDollar as DollarSign, CurrencyGbp as PoundSterling, DotsThreeVertical as MoreVertical, Clock, PencilSimple as Edit3, Check, CheckCircle as CheckCircle2, Eye, EyeSlash as EyeOff, Shield, Star, Sparkle as Sparkles, BookOpen, ListChecks, Bell, Archive, Microphone as Mic, MicrophoneSlash as MicOff, MagicWand as Wand2, Lightbulb, Car, ShareNetwork as Share2, Broadcast as Radio, Sun, Moon, PuzzlePiece, List } from '@phosphor-icons/react';
import AppHeader from '../../src/components/AppHeader';
import InfoExplainer from '../../src/components/InfoExplainer';
import { useRouter, useSearchParams } from 'next/navigation';
import { isEventUpcoming, isEventPast, isEventToday, parseEventDateTime, getWhatsAppShareUrl } from '../../src/lib/calendar';
import { getEventPath, SITE_ORIGIN } from '../../src/lib/eventLinks';
import { findCommunityByParam, getCommunityPath, getCommunitySlug } from '../../src/lib/communityLinks';
import { isCommunityPendingChapter, isCommunityDeclinedChapter } from '../../src/lib/communityVisibility';
import { hasValidRecordedInsurance } from '../../src/lib/insurance';
import { parseEventExtras, stripEventExtrasTags, applyEventExtrasTags, hasCommunityModule, getEnabledModules } from '../../src/lib/communityExtras';
import { useAppContext } from '../../src/context/AppContext';
import { useChat } from '../../src/context/ChatContext';
import { useToast } from '../../src/components/Toast';
import dynamic from 'next/dynamic';
import { getProfilePath } from '../../src/lib/profileLinks';

const SocialHub = dynamic(() => import('../../src/components/SocialHub'), { ssr: false });
const QRScanner = dynamic(() => import('../../src/components/QRScanner'), { ssr: false });
const CommunityOnboardingFlow = dynamic(() => import('../../src/views/CommunityOnboardingFlow'), { ssr: false });
const EventFlyerGenerator = dynamic(() => import('../../src/components/EventFlyerGenerator'), { ssr: false });
const RollCallModal = dynamic(() => import('../../src/components/RollCallModal'), { ssr: false });
const EventDayCommandCenter = dynamic(() => import('../../src/components/EventDayCommandCenter'), { ssr: false });
const CommunityRegionPicker = dynamic(() => import('../../src/components/CommunityRegionPicker'), { ssr: false });
const EventReminderModal = dynamic(() => import('../../src/components/EventReminderModal'), { ssr: false });
const NetworkEventPreviewModal = dynamic(() => import('../../src/components/NetworkEventPreviewModal'), { ssr: false });
const ProfileImageModal = dynamic(() => import('../../src/components/ProfileImageModal'), { ssr: false });
const LeaderShieldModal = dynamic(() => import('../../src/components/LeaderShieldModal'), { ssr: false });
const LeaderAICoPilot = dynamic(() => import('../../src/components/LeaderAICoPilot'), { ssr: false });
const EventStudioModal = dynamic(() => import('../../src/components/EventStudioModal'), { ssr: false });
const ConnectQRModal = dynamic(() => import('../../src/components/ConnectQRModal'), { ssr: false });
const ImageCropModal = dynamic(() => import('../../src/components/ImageCropModal'), { ssr: false });
const EventImporterModal = dynamic(() => import('../../src/components/dashboard/EventImporterModal'), { ssr: false });
const StripeConnectEmbeddedModal = dynamic(() => import('../../src/components/StripeConnectEmbeddedModal'), { ssr: false });
const LeaderProposalsInbox = dynamic(() => import('../../src/components/LeaderProposalsInbox'), { ssr: false });
const EventCrewPanel = dynamic(() => import('../../src/components/EventCrewPanel'), { ssr: false });
import BaseModal from '../../src/components/ui/BaseModal';
import ConfirmDialog from '../../src/components/ui/ConfirmDialog';

import { cleanLocationName, parseLocationCoords, encodeLocationWithCoords, geocodeLocation, normalizeCoords } from '../../src/lib/location';
import { formatEventDate } from '../../src/lib/recurrence';
import { COMMUNITY_TAG_CATEGORIES, ALL_COMMUNITY_TAGS } from '../../src/lib/constants';
import { PREMADE_GUIDELINE_PACKS, QUICK_INSPIRATION_RULES } from '../../src/lib/guidelinesPacks';
import { isAffiliateExperience, getHostPassEconomics } from '../../src/lib/experiencePricing';
import { resolveUserAvatar } from '../../src/lib/avatar';
import {
  parseDateParts,
  formatDisplayDate,
  daysUntil,
  getEngagementScore,
  CommunitySwitcher,
} from '../../src/components/dashboard/DashboardShared';
const OverviewTab = dynamic(() => import('../../src/components/dashboard/OverviewTab'), {
  ssr: false,
  loading: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div className="skeleton-shimmer" style={{ height: '140px', borderRadius: '18px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)' }} />
      <div className="skeleton-shimmer" style={{ height: '220px', borderRadius: '18px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)' }} />
    </div>
  ),
});
const FinanceTab = dynamic(() => import('../../src/components/dashboard/FinanceTab'), { ssr: false });
const PeopleTab = dynamic(() => import('../../src/components/dashboard/PeopleTab'), { ssr: false });
const EventsTab = dynamic(() => import('../../src/components/dashboard/EventsTab'), { ssr: false });
const SettingsTab = dynamic(() => import('../../src/components/dashboard/SettingsTab'), { ssr: false });
const ModulesTab = dynamic(() => import('../../src/components/dashboard/ModulesTab'), { ssr: false });
const LeaderGuideHelperModal = dynamic(() => import('../../src/components/dashboard/LeaderGuideHelperModal'), { ssr: false });

function stripInternalEventTags(rawDesc) {
  return stripEventExtrasTags(
    String(rawDesc || '')
      .replace(/\s*\[Host Approval Required\]/g, '')
      .replace(/\s*\[Emergency Contact Required\]/g, '')
      .replace(/\s*\[RSVP Question: [^\]]+\]/g, '')
      .replace(/\s*\[WhatsApp: [^\]]+\]/g, '')
      .replace(/\s*\[Venue Perk: [^\]]+\]/g, '')
      .replace(/\s*\[Carpool: disabled\]/g, '')
      .replace(/\s*\[Guests: disabled\]/g, '')
      .replace(/\s*\[ProposedByUid:[^\]]+\]/g, '')
      .trim()
  );
}

export default function LeaderDashboard({ initialCommunityId }) {
  const { user, communities, events, updateCommunity, deleteCommunity, approveChapter, declineChapter, unlinkChapter, reclaimChapterLeadership, toggleChapterPause, stepDownFromChapter, generateChapterHandoverCode, broadcastToChapters, pushSafetyModulesToChapters, sendVenueWeatherAlert, users, communityMemberships, createEvent, createEventsBatch, updateEvent, toggleEventCoHost, respondCoHostInvite, cancelEvent, deleteEvent, bulkUpdateEventSeries, addEventPhoto, uploadImage, eventRsvps, updateAttendeeStatus, whatsappSettings, setWhatsappSettings, promoteMember, removeMember, respondCommunityJoinRequest, checkInMember, broadcastNotification, sendEventReminder, experiences, setExperiences, isLoading, services = [], updateServiceStatus, refreshData, theme, setTheme } = useAppContext();
    const { messages } = useChat();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  
  // ─── State ──────────────────────────────────────────────────
  const [isEditing, setIsEditing] = useState(false);
  const [modalType, setModalType] = useState(null);
  const [chapterRoyaltyOverrides, setChapterRoyaltyOverrides] = useState({});
  const [hqBroadcastTitle, setHqBroadcastTitle] = useState('');
  const [hqBroadcastMsg, setHqBroadcastMsg] = useState('');
  const [isSendingHqBroadcast, setIsSendingHqBroadcast] = useState(false);
  const [confirmUnlinkId, setConfirmUnlinkId] = useState(null);
  const [confirmReclaimId, setConfirmReclaimId] = useState(null);
  const [chapterActionBusyId, setChapterActionBusyId] = useState(null);
  const [handoverBusyId, setHandoverBusyId] = useState(null);
  const [rollCallEvent, setRollCallEvent] = useState(null);
  const [waConfig, setWaConfig] = useState({ businessConnected: false, groupLink: '' });
  const [editForm, setEditForm] = useState({ 
    name: '', category: '', description: '', location_name: '', lat: null, lng: null, cost: 'Free', target_audience: '', activity_level: 'Active', tags: [], customTagInput: '', website: '', whatsapp_group: '', instagram_handle: '' 
  });
  const [editTagCategory, setEditTagCategory] = useState('All');
  const normalizeDashboardTab = (rawTab) => {
    const t = String(rawTab || '').trim().toLowerCase();
    if (!t || t === 'overview' || t === 'experiences') return 'overview';
    if (t === 'event-day' || t === 'eventday' || t === 'live') return 'event-day';
    if (t === 'events' || t === 'network') return 'events';
    if (t === 'people' || t === 'members' || t === 'crm') return 'people';
    if (t === 'social hub' || t === 'social' || t === 'broadcast' || t === 'announcements') return 'social hub';
    if (t === 'monetisation' || t === 'monetization' || t === 'finance' || t === 'billing' || t === 'treasury') return 'monetisation';
    if (t === 'modules' || t === 'addons' || t === 'add-ons') return 'modules';
    if (t === 'settings') return 'settings';
    return 'overview';
  };
  const [activeTab, setActiveTab] = useState(() => normalizeDashboardTab(searchParams?.get('tab')));
  const [focusModuleId, setFocusModuleId] = useState(null);
  const [showMobileMoreMenu, setShowMobileMoreMenu] = useState(false);
  const [showGuideHelper, setShowGuideHelper] = useState(false);
  const [guideHelperPrompt, setGuideHelperPrompt] = useState('');
  const [networkSearchQuery, setNetworkSearchQuery] = useState('');
  const [markupInfoExp, setMarkupInfoExp] = useState(null);
  const [showSubscriptionInfo, setShowSubscriptionInfo] = useState(false);
  const [showShieldModal, setShowShieldModal] = useState(false);
  const [showClubQRModal, setShowClubQRModal] = useState(false);
  const [showEventImporter, setShowEventImporter] = useState(false);
  const [justPublishedEvent, setJustPublishedEvent] = useState(null);
  const [coverCropDraft, setCoverCropDraft] = useState(null); // { src, fileName, directSave, revokeOnClose }
  const [eventSaveError, setEventSaveError] = useState('');
  const [openSettingsGroup, setOpenSettingsGroup] = useState(null); // All sections start collapsed for a clean overview
  const [eventsSubTab, setEventsSubTab] = useState(() => (searchParams?.get('tab') === 'network' ? 'network' : searchParams?.get('tab') === 'experiences' ? 'trips' : 'my-events')); // 'my-events' | 'calendar' | 'network' | 'trips'
  const [openEventMenuId, setOpenEventMenuId] = useState(null);
  const [showAICoPilot, setShowAICoPilot] = useState(false);
  const [showPastDateConfirm, setShowPastDateConfirm] = useState(false);
  const [activeCommunityId, setActiveCommunityId] = useState(
    initialCommunityId || searchParams?.get('community') || user?.ledCommunities?.[0] || null
  );
  
  useEffect(() => {
    const tab = searchParams?.get('tab');
    if (tab === 'network') {
      setActiveTab('events');
      setEventsSubTab('network');
    } else if (tab) {
      setActiveTab(normalizeDashboardTab(tab));
    }
    const comm = searchParams?.get('community');
    if (comm) setActiveCommunityId(comm);
    const section = searchParams?.get('section');
    if (section) {
      setOpenSettingsGroup(section);
    }
    if (searchParams?.get('shield') === 'success') {
      toast.success('Club Safety Vault Ready! 🛡️', 'Record your independent PLI details or download free RAMS safety packs anytime.');
    }
    if (searchParams?.get('create_event') === 'true') {
      const preTitle = searchParams.get('title') || '';
      const preDesc = searchParams.get('desc') || '';
      const preLoc = searchParams.get('location') || '';
      setEventForm(prev => ({
        ...prev,
        title: preTitle || prev.title,
        description: preDesc || prev.description,
        location: preLoc || prev.location
      }));
      setModalType('event');
    }
    if (searchParams?.get('open') === 'pitches') {
      setModalType('pitches-review');
    }
    const openFlyerId = searchParams?.get('open_flyer');
    if (openFlyerId && Array.isArray(events) && events.length > 0) {
      const targetEv = events.find((e) => e.id === openFlyerId);
      if (targetEv) {
        setActiveTab('events');
        setFlyerEvent(targetEv);
      }
    }
  }, [searchParams, events]);

  useEffect(() => {
    if (initialCommunityId) setActiveCommunityId(initialCommunityId);
  }, [initialCommunityId]);
  
  // ─── Derived Data ─────────────────────────────────────────
  const isUserLeaderOfCommunity = (comm) => {
    if (!user?.id || !comm) return false;
    if (user?.isAdmin) return true;
    if ((user?.ledCommunities || []).includes(comm.id)) return true;
    if (comm.leader_id === user.id || comm.creator_id === user.id || comm.creatorId === user.id) return true;
    return (communityMemberships[comm.id] || []).some(
      (m) =>
        (m.userId === user.id || m.user_id === user.id) &&
        (m.role === 'co-founder' || m.role === 'Leader' || m.role === 'Co-Leader' || m.role === 'Admin')
    );
  };

  const availableCommunities = user?.id
    ? (user?.isAdmin ? communities : communities.filter((comm) => isUserLeaderOfCommunity(comm)))
    : [];

  useEffect(() => {
    if (!activeCommunityId && availableCommunities.length > 0) {
      setActiveCommunityId(availableCommunities[0].id);
    }
  }, [availableCommunities, activeCommunityId]);

  const rawCommunityParam = activeCommunityId || availableCommunities[0]?.id || user?.ledCommunities?.[0] || (user?.isAdmin && communities.length > 0 ? communities[0].id : null);
  // Only allow selecting a community the signed-in user is actually authorized to lead (or admin)
  const community = findCommunityByParam(availableCommunities, rawCommunityParam) || availableCommunities[0] || null;
  const communityIdLed = community?.id || null;
  const requestedUnauthorisedCommunity = Boolean(
    !isLoading &&
    rawCommunityParam &&
    user?.id &&
    !findCommunityByParam(availableCommunities, rawCommunityParam)
  );

  useEffect(() => {
    if (!community || typeof window === 'undefined') return;
    const cleanSlug = getCommunitySlug(community, communities);
    const url = new URL(window.location.href);
    const currentParam = url.searchParams.get('community');
    if (currentParam && currentParam !== cleanSlug) {
      url.searchParams.set('community', cleanSlug);
      window.history.replaceState(null, '', url.pathname + url.search);
    }
  }, [community, communities]);
  const rawMembershipsList = community ? (communityMemberships[community.id] || []) : [];
  const pendingJoinRequests = rawMembershipsList.filter((m) => m.role === 'Pending');
  const memberList = rawMembershipsList.filter((m) => m.role !== 'Pending');
  const communityEvents = community ? events.filter(e => e.communityId === community.id || e.collabCommunityIds?.includes(community.id)).sort((a, b) => new Date(a.date) - new Date(b.date)) : [];
  const publishedEvents = communityEvents.filter(e => e.status !== 'cancelled' && e.status !== 'proposed');
  const communityMessages = community ? messages.filter(m => m.communityId === community.id) : [];

  // Auto-open Event Day Cockpit when the leader has a live event today (and no explicit ?tab= was requested)
  const hasAutoOpenedEventDayRef = useRef(false);
  useEffect(() => {
    if (hasAutoOpenedEventDayRef.current) return;
    if (searchParams?.get('tab')) {
      hasAutoOpenedEventDayRef.current = true;
      return;
    }
    if (!community?.id || publishedEvents.length === 0) return;
    const hasTodayEvent = publishedEvents.some((e) => isEventToday(e));
    if (hasTodayEvent) {
      hasAutoOpenedEventDayRef.current = true;
      setActiveTab('event-day');
    }
  }, [community?.id, publishedEvents, searchParams]);

  const isShieldActive = hasValidRecordedInsurance(community);

  const emptyEventForm = { 
    title: '', 
    description: '', 
    date: '', 
    time: '10:00', 
    location: '', 
    coords: (community?.lat != null && community?.lng != null) ? [Number(community.lat), Number(community.lng)] : null,
    maxCapacity: '', 
    ticketPrice: '',
    allowCash: false, 
    allowGuests: community?.allow_guests ?? community?.allowGuests ?? true,
    allowCarpool: community?.allow_carpool ?? community?.allowCarpool ?? true,
    collabCommunityIds: [],
    autoReminders: true, 
    autoFeedback: true,
    requireApproval: false,
    requireEmergencyContact: false,
    rsvpQuestion: '',
    whatsappGroup: '',
    image: '',
    scheduleMode: 'single',
    resolvedDates: [],
    recurrenceSummary: 'Single event'
  };
  const [eventForm, setEventForm] = useState(emptyEventForm);
  const [editingEventId, setEditingEventId] = useState(null);
  const [broadcastText, setBroadcastText] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [coverImageFile, setCoverImageFile] = useState(null);
  const [coverImagePreview, setCoverImagePreview] = useState(null);
  const coverFileInputRef = useRef(null);
  const bannerFileInputRef = useRef(null);
  const eventPhotoInputRef = useRef(null);
  const [photoTargetEventId, setPhotoTargetEventId] = useState(null);
  const [uploadingPhotoEventId, setUploadingPhotoEventId] = useState(null);
  const handledDuplicateParamRef = useRef(null);
  const [isUploading, setIsUploading] = useState(false);
  const [cancelConfirmId, setCancelConfirmId] = useState(null);
  const [memberToRemove, setMemberToRemove] = useState(null);
  const [isRemovingMember, setIsRemovingMember] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [expandedEventId, setExpandedEventId] = useState(null);
  const [flyerEvent, setFlyerEvent] = useState(null);
  const [crewModalEvent, setCrewModalEvent] = useState(null);
  const [reminderModalEvent, setReminderModalEvent] = useState(null);
  const [dashboardEventFilter, setDashboardEventFilter] = useState('upcoming');
  const [linkCopied, setLinkCopied] = useState(false);

  const handleOpenReminderModal = (event) => {
    setReminderModalEvent(event);
  };

  const [selectedNetworkEvent, setSelectedNetworkEvent] = useState(null);
  const networkChapters = useMemo(() => {
    if (!community) return [];
    const commParentId = community.parent_community_id || community.parentCommunityId || null;
    return communities.filter(c => {
      if (c.id === community.id) return false;
      const cParentId = c.parent_community_id || c.parentCommunityId || null;
      if (cParentId === community.id) return true;
      if (commParentId && (c.id === commParentId || cParentId === commParentId)) return true;
      return false;
    });
  }, [communities, community]);

  const pendingChapterApplications = useMemo(() => {
    return networkChapters.filter(c => {
      const cParentId = c.parent_community_id || c.parentCommunityId || null;
      return isCommunityPendingChapter(c) && cParentId === community?.id;
    });
  }, [networkChapters, community]);

  const activeSisterChapters = useMemo(() => {
    return networkChapters.filter(c => !isCommunityPendingChapter(c) && !isCommunityDeclinedChapter(c));
  }, [networkChapters]);

  const communityPitches = useMemo(() => {
    return (services || []).filter(s => s.communityId === community?.id);
  }, [services, community]);
  const pendingPitchesCount = useMemo(() => {
    return communityPitches.filter(s => s.status === 'pending').length;
  }, [communityPitches]);

  const pendingProposedEvents = useMemo(() => {
    return (events || []).filter(e => e.communityId === community?.id && e.status === 'proposed');
  }, [events, community]);

  // Co-host sign-offs requiring THIS community leader's approval (both incoming invites from other hosts & incoming requests on our own events)
  const pendingCoHostSignoffs = useMemo(() => {
    if (!community?.id) return [];
    const items = [];
    (events || []).forEach((ev) => {
      if (ev.status === 'cancelled') return;
      const pending = Array.isArray(ev.pendingCollabCommunityIds) ? ev.pendingCollabCommunityIds : [];
      if (pending.length === 0) return;

      // 1. Another host community invited THIS community to co-host
      if (ev.communityId !== community.id && pending.includes(community.id)) {
        const hostComm = (communities || []).find(c => c.id === ev.communityId);
        items.push({
          key: `invite-${ev.id}-${community.id}`,
          direction: 'host_invite',
          event: ev,
          partnerCommunityId: community.id,
          otherCommunity: hostComm,
        });
      }

      // 2. Another partner community requested to co-host THIS community's event
      if (ev.communityId === community.id) {
        pending.forEach((entry) => {
          if (typeof entry === 'string' && entry.startsWith('req:')) {
            const partnerId = entry.slice(4);
            const partnerComm = (communities || []).find(c => c.id === partnerId);
            items.push({
              key: `req-${ev.id}-${partnerId}`,
              direction: 'partner_request',
              event: ev,
              partnerCommunityId: partnerId,
              otherCommunity: partnerComm,
            });
          }
        });
      }
    });
    return items;
  }, [events, community?.id, communities]);

  const pendingCollaborationsCount = pendingPitchesCount + pendingProposedEvents.length + pendingCoHostSignoffs.length;
  const [isCoHostingNetworkEvent, setIsCoHostingNetworkEvent] = useState(false);
  const [eventModalFocusSection, setEventModalFocusSection] = useState(null);
  const [selectedProfileImage, setSelectedProfileImage] = useState(null);

  const handleCoHostNetworkEvent = async (eventToCoHost) => {
    const targetCommunityId = activeCommunityId || communityIdLed;
    if (!eventToCoHost || !targetCommunityId) {
      toast.error('Selection Error', 'Please select a community to co-host with.');
      return;
    }
    const alreadyCoHosting = Array.isArray(eventToCoHost.collabCommunityIds) && eventToCoHost.collabCommunityIds.includes(targetCommunityId);
    const alreadyRequested = Array.isArray(eventToCoHost.pendingCollabCommunityIds) && eventToCoHost.pendingCollabCommunityIds.includes(`req:${targetCommunityId}`);
    const shouldAdd = !(alreadyCoHosting || alreadyRequested);
    try {
      setIsCoHostingNetworkEvent(true);
      const res = await toggleEventCoHost(eventToCoHost.id, targetCommunityId, shouldAdd);
      if (!shouldAdd) {
        toast.info(
          alreadyRequested ? 'Co-Host Request Cancelled' : 'Co-Host Removed',
          alreadyRequested
            ? `Cancelled your co-host request for "${eventToCoHost.title}".`
            : `"${eventToCoHost.title}" was removed from your community calendar.`
        );
      } else if (res?.status === 'pending') {
        toast.success('Co-Host Request Sent! ⏳', `Waiting for the host community leader to sign off on "${eventToCoHost.title}".`);
      } else {
        toast.success('Now Co-Hosting! 🤝', `"${eventToCoHost.title}" is now linked on both calendars with one shared RSVP list & discussion.`);
      }
      setSelectedNetworkEvent(null);
    } catch (err) {
      console.error('Failed to co-host event:', err);
      toast.error('Co-Host Failed', err?.message || 'Could not update co-hosting for this event. Please try again.');
    } finally {
      setIsCoHostingNetworkEvent(false);
    }
  };
  const [coLeaderSearch, setCoLeaderSearch] = useState('');
  const [subscriptionPrice, setSubscriptionPrice] = useState('');
  const [communityVisibility, setCommunityVisibility] = useState('public');
  const [requireApproval, setRequireApproval] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteConfirmChecked, setDeleteConfirmChecked] = useState(false);
  const [isDeletingCommunity, setIsDeletingCommunity] = useState(false);
  const [isDiscoveryModalOpen, setIsDiscoveryModalOpen] = useState(false);
  const [discoverySearchTerm, setDiscoverySearchTerm] = useState('');
  const [discoveryProvider, setDiscoveryProvider] = useState('viator');
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveryResults, setDiscoveryResults] = useState(null);
  const [aiPrompt, setAiPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const recognitionRef = useRef(null);
  const [isDictatingDescription, setIsDictatingDescription] = useState(false);
  const [isExpandingDescription, setIsExpandingDescription] = useState(false);
  const descRecognitionRef = useRef(null);

  const handleToggleDictateDescription = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.info('Voice Not Supported', 'Voice dictation is not supported in this browser. Try Chrome or Safari.');
      return;
    }

    if (isDictatingDescription) {
      if (descRecognitionRef.current) {
        try { descRecognitionRef.current.stop(); } catch (e) {}
      }
      setIsDictatingDescription(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-GB';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      const baseText = (eventForm.description || '').trim();

      recognition.onstart = () => {
        setIsDictatingDescription(true);
        toast.info('Listening...', 'Speak your event notes. Pauses are safe - tap "Done" when finished.');
      };

      recognition.onresult = (event) => {
        let spoken = '';
        for (let i = 0; i < event.results.length; i++) {
          spoken += event.results[i][0].transcript;
        }
        setEventForm(prev => {
          const separator = baseText && !baseText.endsWith('\n') ? '\n' : '';
          return {
            ...prev,
            description: baseText ? `${baseText}${separator}• ${spoken.trim()}` : `• ${spoken.trim()}`
          };
        });
      };

      recognition.onerror = (event) => {
        console.warn('Description dictation error:', event.error);
        setIsDictatingDescription(false);
        if (event.error === 'not-allowed') {
          toast.error('Microphone Denied', 'Please allow microphone access in your browser to dictate.');
        }
      };

      recognition.onend = () => {
        setIsDictatingDescription(false);
      };

      descRecognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error('Description speech recognition error:', err);
      setIsDictatingDescription(false);
    }
  };

  const handleExpandDescriptionWithAI = async () => {
    const rawText = (eventForm.description || '').trim();
    if (!rawText) {
      toast.info('Add Some Notes', 'Type or dictate a few bullet points first (e.g. "• 10am at gate", "• dogs welcome", "• coffee after").');
      return;
    }
    setIsExpandingDescription(true);
    try {
      let authHeaders = { 'Content-Type': 'application/json' };
      try {
        const sessionRes = await Promise.race([
          supabase.auth.getSession(),
          new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
        ]);
        let accessToken = sessionRes?.data?.session?.access_token;
        if (!accessToken && typeof window !== 'undefined') {
          const storageKey = Object.keys(window.localStorage).find((k) => k.startsWith('sb-') && k.endsWith('-auth-token'));
          if (storageKey) {
            const parsed = JSON.parse(window.localStorage.getItem(storageKey) || '{}');
            accessToken = parsed?.access_token || parsed?.currentSession?.access_token || null;
          }
        }
        if (accessToken) {
          authHeaders['Authorization'] = `Bearer ${accessToken}`;
        }
      } catch (e) {}

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 20000);
      let res;
      try {
        res = await fetch('/api/ai/generate-event', {
          method: 'POST',
          headers: authHeaders,
          signal: controller.signal,
          body: JSON.stringify({
            mode: 'expand-description',
            prompt: rawText,
            communityName: community?.name,
            communityLocation: community?.location_name
          })
        });
      } finally {
        clearTimeout(timeoutId);
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error('Could not expand notes', data?.error || 'Please try again or edit manually.');
      } else if (data.description) {
        setEventForm(prev => ({
          ...prev,
          description: data.description
        }));
        if (data.fallback) {
          toast.info(
            'Notes Structured',
            data.reason ? `AI notice: ${data.reason}` : 'Your bullet points have been structured into a full event.'
          );
        } else {
          toast.success(
            '✨ Description Polished!',
            'Your notes have been expanded into an engaging event description.'
          );
        }
      } else {
        toast.error('Could not expand notes', 'Please try again or edit manually.');
      }
    } catch (err) {
      console.error('Expand description error:', err);
      toast.error('Connection error', 'Could not reach AI assistant.');
    } finally {
      setIsExpandingDescription(false);
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)) {
      setSpeechSupported(true);
    }
  }, []);

  const toggleSpeechRecognition = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.info('Voice Not Supported', 'Voice input is not supported in this browser. Try Chrome or Safari.');
      return;
    }

    if (isListening) {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch (e) {}
      }
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-GB';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        toast.info('Listening...', 'Speak your event idea. Take your time, pauses will not submit.');
      };

      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setAiPrompt(transcript.trim());
      };

      recognition.onerror = (event) => {
        console.warn('Speech recognition error:', event.error);
        setIsListening(false);
        if (event.error === 'not-allowed') {
          toast.error('Microphone Denied', 'Please enable microphone access in your browser to speak event ideas.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error('Speech recognition start failed:', err);
      setIsListening(false);
    }
  };

  const AI_IDEA_CHIPS = [
    { emoji: '☕', label: 'Coffee & Conversation', prompt: 'Morning coffee social at a local independent cafe with relaxed conversation' },
    { emoji: '🎨', label: 'Creative Workshop', prompt: 'Hands-on creative workshop for beginners with materials included' },
    { emoji: '☀️', label: 'Morning Stroll & Chat', prompt: 'Gentle morning stroll and community conversation for all fitness levels' },
    { emoji: '🥾', label: 'Outdoor Walk & Social', prompt: 'Scenic countryside walk followed by refreshments at a local cafe or pub' },
    { emoji: '🤝', label: 'Evening Social', prompt: 'Friendly evening social and community mixer at a local venue' }
  ];
  const [showWelcomeGuide, setShowWelcomeGuide] = useState(true);
  const [peopleSubTab, setPeopleSubTab] = useState('members');
  const [leaderDrillDown, setLeaderDrillDown] = useState(null); // 'members'|'active'|'revenue'|'events'|'checkin'|'next'

  // ─── Stripe Connect Express State & Handlers ──────────────
  const [stripeConnected, setStripeConnected] = useState(false);
  const [isConnectingStripe, setIsConnectingStripe] = useState(false);

  useEffect(() => {
    const dbAcct = community?.stripe_account_id;
    const hasRealAcct = Boolean(dbAcct && !String(dbAcct).startsWith('acct_payout_'));
    setStripeConnected(hasRealAcct);
  }, [community?.id, community?.stripe_account_id]);

  useEffect(() => {
    if (searchParams?.get('stripe_connect') === 'success') {
      setStripeConnected(true);
      toast.success('Stripe Express Connected!', 'Your payout account is linked via Stripe Express.');
    }
  }, [searchParams, community?.id]);

  const [embeddedConnectModal, setEmbeddedConnectModal] = useState(null);

  const requestStripeConnectSession = async ({ embedded = true, mode = 'onboarding' } = {}) => {
    let authHeader = {};
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) authHeader = { 'Authorization': `Bearer ${session.access_token}` };
    } catch (e) {}

    const res = await fetch('/api/stripe/connect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader
      },
      body: JSON.stringify({
        communityId: community.id,
        returnUrl: `${window.location.origin}/dashboard?tab=monetisation&stripe_connect=success`,
        embedded,
        mode,
      })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to start Stripe payout setup');
    }
    return data;
  };

  const handleConnectStripe = async (requestedMode) => {
    if (!community?.id) return;
    const mode = requestedMode === 'manage' || (requestedMode !== 'onboarding' && stripeConnected) ? 'manage' : 'onboarding';
    try {
      setIsConnectingStripe(true);
      const data = await requestStripeConnectSession({ embedded: true, mode });
      if (data.embedded && data.clientSecret) {
        setEmbeddedConnectModal({
          clientSecret: data.clientSecret,
          accountId: data.accountId,
          mode,
        });
      } else if (data.url) {
        window.location.href = data.url;
      } else {
        throw new Error(data.error || 'Failed to generate onboarding session');
      }
    } catch (err) {
      console.error(err);
      toast.error('Stripe Connect Failed', err.message || 'Please try again.');
    } finally {
      setIsConnectingStripe(false);
    }
  };

  // ─── Community Guidelines State & Effects ─────────────────
  const [guidelinesDraft, setGuidelinesDraft] = useState([]);
  const [newGuidelineInput, setNewGuidelineInput] = useState('');
  const [isGuidelinesExpanded, setIsGuidelinesExpanded] = useState(true);
  const [isSavingGuidelines, setIsSavingGuidelines] = useState(false);
  const [selectedPackId, setSelectedPackId] = useState(null);

  useEffect(() => {
    if (community?.id) {
      if (Array.isArray(community.guidelines) && community.guidelines.length > 0) {
        setGuidelinesDraft([...community.guidelines]);
      } else {
        try {
          const raw = localStorage.getItem(`more_community_guidelines_${community.id}`);
          if (raw) setGuidelinesDraft(JSON.parse(raw));
          else setGuidelinesDraft([]);
        } catch {
          setGuidelinesDraft([]);
        }
      }
    }
  }, [community?.id, community?.guidelines]);

  useEffect(() => {
    if (searchParams?.get('tab') === 'settings' && (searchParams?.get('section') === 'guidelines' || searchParams?.get('action') === 'guidelines')) {
      setIsGuidelinesExpanded(true);
    }
  }, [searchParams]);

  const handleSaveGuidelines = async () => {
    if (!community?.id) return;
    setIsSavingGuidelines(true);
    const cleaned = guidelinesDraft.map(g => g.trim()).filter(Boolean);
    try {
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(`more_community_guidelines_${community.id}`, JSON.stringify(cleaned));
        } catch (e) {}
      }
      await updateCommunity(community.id, { guidelines: cleaned });
      toast.success('Guidelines saved!', `${cleaned.length} community guidelines are now active.`);
    } catch (err) {
      console.error(err);
      toast.error('Could not save guidelines', 'Please try again.');
    } finally {
      setIsSavingGuidelines(false);
    }
  };

  const handleApplyPresetPack = (pack, replace = false) => {
    setSelectedPackId(pack.id);
    if (replace || guidelinesDraft.length === 0) {
      setGuidelinesDraft([...pack.rules]);
      toast.success('Starter rules loaded!', `${pack.rules.length} rules loaded into your draft. Edit or save below.`);
    } else {
      const existing = new Set(guidelinesDraft.map(r => r.toLowerCase().trim()));
      const toAdd = pack.rules.filter(r => !existing.has(r.toLowerCase().trim()));
      if (toAdd.length === 0) {
        toast.info('Already in your list', 'These rules are already included.');
      } else {
        setGuidelinesDraft(prev => [...prev, ...toAdd]);
        toast.success('Rules added!', `Added ${toAdd.length} rules from ${pack.name} to your draft.`);
      }
    }
  };

  const handleAddInspirationRule = (ruleText) => {
    const trimmed = ruleText.trim();
    if (!trimmed) return;
    if (guidelinesDraft.some(r => r.toLowerCase().trim() === trimmed.toLowerCase())) {
      toast.info('Already in draft', 'This guideline is already in your list.');
      return;
    }
    setGuidelinesDraft(prev => [...prev, trimmed]);
    toast.success('Rule added', `Added to guidelines.`);
  };

  const handleAddCustomGuideline = (e) => {
    if (e) e.preventDefault();
    const text = newGuidelineInput.trim();
    if (!text) return;
    setGuidelinesDraft(prev => [...prev, text]);
    setNewGuidelineInput('');
  };

  const fileInputRef = useRef(null);

  // ─── Computed Stats ───────────────────────────────────────
  const stats = useMemo(() => {
    if (!community) return {};
    const totalMembers = memberList.length;
    const activeMembers = memberList.filter(m => 
      getEngagementScore(m, events, eventRsvps, communityMessages, community.id) >= 30
    ).length;
    
    // Revenue: split Online Tickets vs Walk-In Cash collected at the door
    let totalRevenue = 0;
    let monthRevenue = 0;
    let onlineTicketRevenue = 0;
    let walkInCashRevenue = 0;
    let walkInCashCount = 0;
    let pendingJoinRequestsCount = 0;
    const now = new Date();
    const thisMonth = now.getMonth();
    const thisYear = now.getFullYear();

    // Track repeat attendees (2+ attended/checked-in events in this community)
    const attendanceCountByUser = {};
    
    communityEvents.forEach(event => {
      const price = Number(event.ticketPrice || 0);
      const allRsvps = eventRsvps[event.id] || [];
      pendingJoinRequestsCount += allRsvps.filter(r => r.status === 'pending_approval').length;

      const rsvps = allRsvps.filter(r => r.status === 'going' || r.status === 'checked_in');
      let eventOnlineRev = 0;
      let eventCashRev = 0;
      const past = isEventPast(event);

      rsvps.forEach(r => {
        const uid = r.userId || r.user_id;
        const attended = Boolean(r.checkedIn || r.checked_in || r.status === 'checked_in' || past);
        if (uid && attended) {
          attendanceCountByUser[uid] = (attendanceCountByUser[uid] || 0) + 1;
        }

        const isWalkInCash =
          r.paymentMethod === 'cash' ||
          r.payment_method === 'cash' ||
          String(r.rsvpAnswer || r.rsvp_answer || '').toLowerCase().includes('cash');

        if (isWalkInCash) {
          const cashAmt = Number(r.amountPaid ?? r.amount_paid ?? price);
          if (cashAmt > 0) {
            eventCashRev += cashAmt;
            walkInCashCount += 1;
          }
        } else if (price > 0) {
          eventOnlineRev += price;
        }
      });

      const eventRevenue = eventOnlineRev + eventCashRev;
      onlineTicketRevenue += eventOnlineRev;
      walkInCashRevenue += eventCashRev;
      totalRevenue += eventRevenue;
      
      if (event.date) {
        const eventDate = new Date(event.date + 'T00:00:00');
        if (eventDate.getMonth() === thisMonth && eventDate.getFullYear() === thisYear) {
          monthRevenue += eventRevenue;
        }
      }
    });

    const repeatAttendeesList = Object.entries(attendanceCountByUser)
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .map(([userId, count]) => ({ userId, count }));
    
    // Events this month
    const eventsThisMonth = publishedEvents.filter(e => {
      if (!e.date) return false;
      const d = new Date(e.date + 'T00:00:00');
      return d.getMonth() === thisMonth && d.getFullYear() === thisYear;
    }).length;
    
    // Check-in rate
    let totalRsvps = 0;
    let totalCheckins = 0;
    communityEvents.forEach(event => {
      const rsvps = eventRsvps[event.id] || [];
      totalRsvps += rsvps.filter(r => r.status === 'going' || r.status === 'checked_in').length;
      totalCheckins += rsvps.filter(r => r.checkedIn || r.checked_in || r.status === 'checked_in').length;
    });
    const checkinRate = totalRsvps > 0 ? Math.round((totalCheckins / totalRsvps) * 100) : 0;
    
    // Next event countdown (sorted chronologically)
    const upcoming = publishedEvents
      .filter(e => daysUntil(e.date) !== null)
      .sort((a, b) => (parseEventDateTime(a.date, a.time) || 0) - (parseEventDateTime(b.date, b.time) || 0));
    const nextEvent = upcoming.length > 0 ? upcoming[0] : null;
    const daysToNext = nextEvent ? daysUntil(nextEvent.date) : null;
    
    return {
      totalMembers,
      activeMembers,
      totalRevenue,
      monthRevenue,
      onlineTicketRevenue,
      walkInCashRevenue,
      walkInCashCount,
      eventsThisMonth,
      checkinRate,
      daysToNext,
      nextEvent,
      pendingJoinRequestsCount,
      repeatAttendeesCount: repeatAttendeesList.length,
      repeatAttendeesList,
    };
  }, [community, memberList, communityEvents, publishedEvents, eventRsvps, communityMessages, events]);

  // ─── Per-event revenue helper ─────────────────────────────
  const getEventRevenue = (event) => {
    const price = event.ticketPrice || 0;
    const rsvps = (eventRsvps[event.id] || []).filter(r => r.status === 'going');
    return { price, rsvpCount: rsvps.length, revenue: price * rsvps.length, checkedIn: rsvps.filter(r => r.checkedIn).length };
  };

  // ─── Member growth data (last 7 weeks — 100% real join timestamps) ───
  const growthData = useMemo(() => {
    const now = new Date();
    const fallbackCommTs = community?.created_at || community?.createdAt
      ? new Date(community.created_at || community.createdAt).getTime()
      : now.getTime() - 49 * 24 * 60 * 60 * 1000;

    const userCreatedById = Object.create(null);
    (users || []).forEach((u) => {
      if (u?.id) {
        const raw = u.created_at || u.createdAt || u.joinedDate;
        const ts = raw ? new Date(raw).getTime() : NaN;
        if (Number.isFinite(ts)) userCreatedById[u.id] = ts;
      }
    });

    const memberTimestamps = (memberList || []).map((m) => {
      const raw = m.joinedAt || m.createdAt || m.created_at;
      const ts = raw ? new Date(raw).getTime() : NaN;
      if (Number.isFinite(ts)) return ts;
      const userTs = userCreatedById[m.userId];
      if (Number.isFinite(userTs)) return userTs;
      return Number.isFinite(fallbackCommTs) ? fallbackCommTs : now.getTime();
    });

    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    const weeks = [];
    for (let i = 6; i >= 0; i--) {
      const weekEnd = new Date(endOfToday.getTime() - i * 7 * 24 * 60 * 60 * 1000);
      const weekStart = new Date(weekEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
      const endMs = weekEnd.getTime();
      const startMs = weekStart.getTime();

      let cumulative = 0;
      let joinedThisWeek = 0;
      for (const ts of memberTimestamps) {
        if (ts <= endMs) cumulative += 1;
        if (ts > startMs && ts <= endMs) joinedThisWeek += 1;
      }

      weeks.push({
        count: cumulative,
        newMembers: joinedThisWeek,
        label: weekEnd.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
        fullLabel: weekEnd.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
      });
    }
    const max = Math.max(...weeks.map((w) => w.count), 1);
    return { weeks, max };
  }, [memberList, users, community?.created_at, community?.createdAt]);

  // ─── Recent Activity with Date & Time ──────────────────────
  const formatActivityTime = (rawDate) => {
    if (!rawDate) return 'Recently';
    const d = new Date(rawDate);
    if (isNaN(d.getTime())) return 'Recently';
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    const timeStr = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    if (isToday) return `Today at ${timeStr}`;
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return `Yesterday at ${timeStr}`;
    const dateStr = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const yearStr = d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : '';
    return `${dateStr}${yearStr} at ${timeStr}`;
  };

  const recentActivity = useMemo(() => {
    const activities = [];
    // Recent messages
    communityMessages.forEach(m => {
      const author = users.find(u => u.id === m.authorId);
      const rawDate = m.timestamp || m.created_at;
      activities.push({
        type: 'message',
        text: `${author?.name || 'Someone'} sent a message`,
        icon: MessageCircle,
        color: '#3b82f6',
        time: formatActivityTime(rawDate),
        rawTime: rawDate ? new Date(rawDate).getTime() : 0
      });
    });
    // Recent RSVPs
    communityEvents.forEach(event => {
      const rsvps = eventRsvps[event.id] || [];
      rsvps.forEach(r => {
        const rUser = users.find(u => u.id === r.userId);
        const rawDate = r.createdAt || r.created_at;
        activities.push({
          type: 'rsvp',
          text: `${rUser?.name || 'Someone'} RSVP'd to ${event.title}`,
          icon: Ticket,
          color: '#EB5738',
          time: formatActivityTime(rawDate),
          rawTime: rawDate ? new Date(rawDate).getTime() : 0
        });
      });
    });
    // Member joins
    memberList.forEach(m => {
      const mUser = users.find(u => u.id === m.userId);
      const rawDate = m.joinedAt || m.createdAt || m.created_at || mUser?.created_at || mUser?.joinedDate;
      activities.push({
        type: 'join',
        text: `${mUser?.name || 'Someone'} joined the community`,
        icon: UserPlus,
        color: '#a78bfa',
        time: formatActivityTime(rawDate),
        rawTime: rawDate ? new Date(rawDate).getTime() : 0
      });
    });
    activities.sort((a, b) => b.rawTime - a.rawTime);
    return activities.slice(0, 5);
  }, [communityMessages, communityEvents, eventRsvps, memberList, users]);

  // ─── Handlers ─────────────────────────────────────────────
  const handleCoverImageSelect = async (e, directSave = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    let processedFile = file;
    if (file.type === 'image/heic' || file.type === 'image/heif' || file.name.toLowerCase().endsWith('.heic') || file.name.toLowerCase().endsWith('.heif')) {
      try {
        const heic2any = (await import('heic2any')).default;
        const blob = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
        const jpegBlob = Array.isArray(blob) ? blob[0] : blob;
        processedFile = new File([jpegBlob], file.name.replace(/\.[^/.]+$/, "") + ".jpg", { type: 'image/jpeg' });
      } catch (err) {
        console.warn("HEIC conversion fallback:", err);
      }
    }

    const objUrl = URL.createObjectURL(processedFile);
    setCoverCropDraft({
      src: objUrl,
      fileName: processedFile.name || 'club-cover.jpg',
      directSave: Boolean(directSave),
      revokeOnClose: true,
    });
  };

  const handleConfirmCoverCrop = async (croppedFile, previewDataUrl) => {
    const draft = coverCropDraft;
    if (draft?.revokeOnClose && draft?.src) URL.revokeObjectURL(draft.src);
    setCoverCropDraft(null);

    if (draft?.directSave && community) {
      if (isUploading) return;
    setIsUploading(true);
      try {
        const url = await uploadImage(croppedFile, 'community_covers');
        await updateCommunity(community.id, { cover_image: url, image: url });
        setCoverImagePreview(url);
        toast.success('Cover image updated!', 'Your cropped community cover is now live');
      } catch (err) {
        console.error(err);
        toast.error('Upload failed', 'Could not upload cover image');
      } finally {
        setIsUploading(false);
      }
      return;
    }

    setCoverImageFile(croppedFile);
    setCoverImagePreview(previewDataUrl);
  };

  const handleEditClick = () => {
    if (community) {
      const currentTags = Array.isArray(community.tags) 
        ? [...community.tags] 
        : (typeof community.tags === 'string' && community.tags ? community.tags.split(',').map(t => t.trim()).filter(Boolean) : []);

      setEditForm({ 
        name: community.name || '',
        category: community.category || currentTags[0] || '',
        description: community.description || '', 
        location_name: community.location_name || '',
        lat: community.lat || null,
        lng: community.lng || null,
        cost: community.cost || 'Free',
        target_audience: community.target_audience || '',
        activity_level: community.activity_level || 'Active',
        tags: currentTags,
        customTagInput: '',
        website: community.website || '',
        whatsapp_group: community.whatsapp_group || '',
        instagram_handle: community.instagram_handle || ''
      });
      setCoverImageFile(null);
      setCoverImagePreview(community.cover_image || community.image || null);
      setSubscriptionPrice(community.subscriptionPrice || community.subscription_price || '');
      setEditTagCategory('All');
    }
    setIsEditing(true);
  };

  // Automatically trigger edit modal when arriving with ?edit=true
  useEffect(() => {
    if (searchParams?.get('edit') === 'true' && community) {
      handleEditClick();
    }
  }, [searchParams, community?.id]);

  const toggleEditTag = (tag) => {
    setEditForm(prev => {
      const currentTags = Array.isArray(prev.tags) ? prev.tags : [];
      const updated = currentTags.includes(tag)
        ? currentTags.filter(t => t !== tag)
        : [...currentTags, tag];
      return { 
        ...prev, 
        tags: updated,
        category: prev.category || (updated.length > 0 ? updated[0] : '')
      };
    });
  };

  const removeEditTag = (tag) => {
    setEditForm(prev => {
      const currentTags = Array.isArray(prev.tags) ? prev.tags : [];
      return { ...prev, tags: currentTags.filter(t => t !== tag) };
    });
  };

  const addCustomEditTag = (e) => {
    if (e) e.preventDefault();
    const tag = (editForm.customTagInput || '').trim();
    if (!tag) return;
    setEditForm(prev => {
      const currentTags = Array.isArray(prev.tags) ? prev.tags : [];
      if (currentTags.includes(tag)) return { ...prev, customTagInput: '' };
      const updated = [...currentTags, tag];
      return { 
        ...prev, 
        tags: updated, 
        customTagInput: '',
        category: prev.category || updated[0]
      };
    });
  };

  const handleSave = async () => {
    if (!editForm.name?.trim()) {
      toast.error('Name required', 'Community name cannot be empty');
      return;
    }

    if (isUploading) return;
    setIsUploading(true);
    try {
      let coverUrl = community?.cover_image || community?.image;
      if (coverImageFile) {
        try {
          coverUrl = await uploadImage(coverImageFile, 'community_covers');
        } catch (err) {
          console.error('Failed to upload cover image:', err);
          toast.error('Image upload failed', 'Could not upload cover image');
        }
      }

      let wa = (editForm.whatsapp_group || '').trim();
      if (wa && !wa.startsWith('http://') && !wa.startsWith('https://')) {
        wa = `https://${wa}`;
      }
      let ig = (editForm.instagram_handle || '').trim();
      if (ig && !ig.startsWith('@') && !ig.includes('instagram.com')) {
        ig = `@${ig}`;
      }

      const currentTags = Array.isArray(editForm.tags) 
        ? editForm.tags 
        : (typeof editForm.tags === 'string' ? editForm.tags.split(',') : []);
      const cleanedTags = currentTags.map(t => t.trim()).filter(Boolean);

      let finalLat = editForm.lat || null;
      let finalLng = editForm.lng || null;
      if (!finalLat || !finalLng) {
        const parsed = parseLocationCoords(editForm.location_name);
        if (parsed) {
          finalLat = parsed.lat;
          finalLng = parsed.lng;
        } else if (editForm.location_name) {
          try {
            const geo = await Promise.race([
              geocodeLocation(cleanLocationName(editForm.location_name)),
              new Promise((resolve) => setTimeout(() => resolve(null), 3000)),
            ]);
            if (geo && geo.lat && geo.lng) {
              finalLat = geo.lat;
              finalLng = geo.lng;
            }
          } catch (e) {}
        }
      }

      // Sanitize and validate website link if provided
      let cleanWebsite = (editForm.website || '').trim();
      if (cleanWebsite) {
        if (!/^https?:\/\//i.test(cleanWebsite)) {
          cleanWebsite = 'https://' + cleanWebsite;
        }
        try {
          const parsedUrl = new URL(cleanWebsite);
          if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
            toast.error('Invalid website', 'Please provide a valid website URL starting with https://');
            return;
          }
          const blockedHosts = ['bit.ly', 'tinyurl.com', 't.co', 'is.gd', 'ow.ly', 'cutt.ly', 'rb.gy'];
          if (blockedHosts.some(h => parsedUrl.hostname.toLowerCase().includes(h))) {
            toast.error('Direct link required', 'URL shorteners (e.g. bit.ly, tinyurl) are blocked to protect community members from scams.');
            return;
          }
        } catch (e) {
          toast.error('Invalid website address', 'Please enter a valid domain (e.g. yourcommunity.co.uk)');
          return;
        }
      }

      await updateCommunity(community.id, {
        name: editForm.name.trim(),
        category: editForm.category.trim() || cleanedTags[0] || 'General',
        description: editForm.description.trim(),
        tags: cleanedTags,
        location_name: editForm.location_name.trim(),
        lat: finalLat,
        lng: finalLng,
        cost: editForm.cost.trim() || 'Free',
        target_audience: editForm.target_audience.trim(),
        activity_level: editForm.activity_level || 'Active',
        website: cleanWebsite,
        whatsapp_group: wa,
        instagram_handle: ig,
        cover_image: coverUrl,
        image: coverUrl
      });

      setIsEditing(false);
      setCoverImageFile(null);
      toast.success('Community updated!', 'Changes to name and details have been saved');
    } catch (err) {
      console.error('handleSave community error:', err);
      toast.error('Save failed', err?.message || 'Could not save community changes.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteCommunity = async () => {
    if (!community) return;
    if (deleteConfirmText.trim() !== community.name.trim() || !deleteConfirmChecked) {
      toast.error('Safeguard check failed', 'Please type the exact community name and check the confirmation box');
      return;
    }

    setIsDeletingCommunity(true);
    try {
      await deleteCommunity(community.id, deleteConfirmText.trim());
      setIsDeleteModalOpen(false);
      setDeleteConfirmText('');
      setDeleteConfirmChecked(false);
      toast.success('Community Deleted', `"${community.name}" and all associated data have been permanently removed`);
      router.push('/discover');
    } catch (err) {
      console.error('Error deleting community:', err);
      toast.error('Deletion failed', err.message || 'Could not delete community');
    } finally {
      setIsDeletingCommunity(false);
    }
  };

  const handleCreateEvent = async (maybeOpts) => {
    const allowPastDate = Boolean(maybeOpts && typeof maybeOpts === 'object' && maybeOpts.allowPastDate === true);
    const dates = (eventForm.resolvedDates && eventForm.resolvedDates.length > 0)
      ? eventForm.resolvedDates
      : (eventForm.date ? [eventForm.date] : []);

    if (!eventForm.title?.trim()) {
      toast.error('Missing Title', 'Please enter a title for your event.');
      return;
    }
    if (dates.length === 0) {
      toast.error('No Dates Selected', 'Please select at least one date for your event.');
      return;
    }
    if (!eventForm.time) {
      toast.error('Missing Time', 'Please set a start time for the event.');
      return;
    }
    if (!eventForm.location?.trim()) {
      toast.error('Missing Location', 'Please provide a location or meeting point.');
      return;
    }

    if (parseFloat(eventForm.ticketPrice) > 0 && !stripeConnected && !eventForm.allowCash) {
      toast.error('Payout Account or Cash Option Required', 'Connect your UK payout bank account or tick "Allow Pay in Cash at Venue" to publish a paid event.');
      return;
    }

    const todayStr = new Date().toISOString().split('T')[0];
    if (!allowPastDate && dates.length === 1 && dates[0] < todayStr) {
      setShowPastDateConfirm(true);
      return;
    }

    if (isUploading) return;
    setIsUploading(true);
    let imageUrl = '';
    
    try {
      let resolvedLocation = eventForm.location;
      if (resolvedLocation && !parseLocationCoords(resolvedLocation)) {
        const cleanAddr = cleanLocationName(resolvedLocation);
        try {
          const searchRes = await fetch(`/api/places/search?q=${encodeURIComponent(cleanAddr)}&limit=1`);
          const searchJson = searchRes.ok ? await searchRes.json() : null;
          const first = searchJson?.results?.[0];
          if (first?.lat != null && first?.lon != null) {
            resolvedLocation = encodeLocationWithCoords(cleanAddr, first.lat, first.lon);
          } else {
            const geo = await geocodeLocation(cleanAddr);
            if (geo?.lat && geo?.lng) resolvedLocation = encodeLocationWithCoords(cleanAddr, geo.lat, geo.lng);
          }
        } catch {
          const geo = await geocodeLocation(cleanAddr);
          if (geo?.lat && geo?.lng) resolvedLocation = encodeLocationWithCoords(cleanAddr, geo.lat, geo.lng);
        }
      }

      if (imageFile) {
        imageUrl = await uploadImage(imageFile, 'events');
      }
      
      const finalImage = imageUrl || eventForm.image || community?.cover_image || community?.image || null;
      const cleanDesc = stripInternalEventTags(eventForm.description);
      const baseWithPerk = eventForm.venuePerk?.trim()
        ? `${cleanDesc}${cleanDesc ? '\n' : ''}[Venue Perk: ${eventForm.venuePerk.trim()}]`
        : cleanDesc;
      const descWithPerk = applyEventExtrasTags(baseWithPerk, {
        w3w: eventForm.w3w,
        parking: eventForm.parking,
        backupVenue: eventForm.backupVenue,
        leadOnDuty: eventForm.leadOnDuty,
      });

      let publishedObj = null;
      if (dates.length === 1) {
        const createdSingle = await createEvent(community.id, {
          ...eventForm,
          description: descWithPerk,
          location: resolvedLocation,
          date: dates[0],
          maxCapacity: eventForm.maxCapacity ? parseInt(eventForm.maxCapacity, 10) : null,
          ticketPrice: eventForm.ticketPrice ? parseFloat(eventForm.ticketPrice) : 0,
          autoReminders: eventForm.autoReminders,
          autoFeedback: eventForm.autoFeedback,
          allowGuests: eventForm.allowGuests !== false,
          allowCarpool: eventForm.allowCarpool !== false,
          requireApproval: Boolean(eventForm.requireApproval),
          requireEmergencyContact: Boolean(eventForm.requireEmergencyContact),
          rsvpQuestion: eventForm.rsvpQuestion?.trim() || '',
            whatsappGroup: eventForm.whatsappGroup?.trim() || '',
          image: finalImage
        });
        publishedObj = createdSingle?.id
          ? createdSingle
          : { id: createdSingle, title: eventForm.title, date: dates[0], time: eventForm.time, location: resolvedLocation };
        toast.success('Event created!', `${eventForm.title} has been published`);
      } else {
        const eventsList = dates.map(d => ({
          ...eventForm,
          description: descWithPerk,
          location: resolvedLocation,
          date: d,
          maxCapacity: eventForm.maxCapacity ? parseInt(eventForm.maxCapacity, 10) : null,
          ticketPrice: eventForm.ticketPrice ? parseFloat(eventForm.ticketPrice) : 0,
          autoReminders: eventForm.autoReminders,
          autoFeedback: eventForm.autoFeedback,
          allowGuests: eventForm.allowGuests !== false,
          allowCarpool: eventForm.allowCarpool !== false,
          requireApproval: Boolean(eventForm.requireApproval),
          requireEmergencyContact: Boolean(eventForm.requireEmergencyContact),
          rsvpQuestion: eventForm.rsvpQuestion?.trim() || '',
            whatsappGroup: eventForm.whatsappGroup?.trim() || '',
          image: finalImage
        }));
        const created = await createEventsBatch(community.id, eventsList);
        const createdCount = Array.isArray(created) ? created.length : dates.length;
        const skippedCount = dates.length - createdCount;
        const firstCreated = Array.isArray(created) && created[0] ? created[0] : null;
        if (firstCreated) {
          publishedObj = { ...firstCreated, count: createdCount };
        }
        toast.success(
          `${createdCount} event${createdCount === 1 ? '' : 's'} created!`,
          skippedCount > 0
            ? `${eventForm.title} published (${skippedCount} duplicate date${skippedCount === 1 ? '' : 's'} skipped)`
            : `${eventForm.title} recurring schedule published`
        );
      }
      
      setModalType(null);
      setEventForm(emptyEventForm);
      setImageFile(null);
      if (publishedObj && publishedObj.title) {
        setJustPublishedEvent(publishedObj);
      }
    } catch (e) {
      console.error(e);
      toast.error('Failed to create event', e.message || 'An error occurred while publishing.');
    } finally {
      setIsUploading(false);
    }
  };


  const handleDuplicateEvent = (event) => {
    setEditingEventId(null);
    const parsedCoords = parseLocationCoords(event.location);
    let nextDate = '';
    try {
      if (event.date) {
        const todayStr = new Date().toISOString().split('T')[0];
        const d = new Date(event.date + 'T00:00:00');
        if (!isNaN(d.getTime())) {
          do {
            d.setDate(d.getDate() + 7);
          } while (d.toISOString().split('T')[0] < todayStr);
          nextDate = d.toISOString().split('T')[0];
        }
      }
    } catch (e) {}

    setEventForm({
      title: `${event.title || 'Event'} (Copy)`,
      description: stripInternalEventTags(event.description),
      date: nextDate,
      time: event.time || '10:00',
      location: event.location || '',
      coords: normalizeCoords(parsedCoords || (event.lat != null && event.lng != null ? [event.lat, event.lng] : null)),
      maxCapacity: event.maxCapacity ? event.maxCapacity.toString() : '',
      ticketPrice: event.ticketPrice ? event.ticketPrice.toString() : '',
      allowCash: Boolean(event.allowCash || event.allow_cash),
      allowGuests: event.allowGuests !== false && event.allow_guests !== false,
      allowCarpool: event.allowCarpool !== false && event.allow_carpool !== false && !event.description?.includes('[Carpool: disabled]'),
      collabCommunityIds: Array.from(new Set([
        ...(event.collabCommunityIds || []),
        ...(event.pendingCollabCommunityIds || []).filter(
          (entry) => typeof entry === 'string' && entry && !entry.startsWith('req:')
        ),
      ])),
      autoReminders: event.autoReminders ?? true,
      autoFeedback: event.autoFeedback ?? true,
      requireApproval: Boolean(event.requireApproval || event.require_approval || (event.description && event.description.includes('[Host Approval Required]'))),
      requireEmergencyContact: Boolean(event.requireEmergencyContact || event.require_emergency_contact || (event.description && event.description.includes('[Emergency Contact Required]'))),
      rsvpQuestion: event.rsvpQuestion || (event.description?.match(/\[RSVP Question: ([^\]]+)\]/)?.[1] || ''),
      whatsappGroup: event.whatsappGroup || (event.description?.match(/\[WhatsApp: ([^\]]+)\]/)?.[1] || '') || '',
      venuePerk: event.venuePerk || (event.description?.match(/\[Venue Perk:\s*([^\]]+)\]/i)?.[1] || ''),
      ...parseEventExtras(event.description),
      image: event.image || '',
      scheduleMode: 'single',
      resolvedDates: nextDate ? [nextDate] : [],
      recurrenceSummary: 'Single event'
    });
    setImageFile(null);
    setModalType('event');
    toast.success('Event details duplicated!', 'Pick your new date and publish your repeat event.');
  };

  useEffect(() => {
    const dupId = searchParams?.get('duplicateEvent');
    if (!dupId || handledDuplicateParamRef.current === dupId || !events?.length) return;
    const targetEvent = events.find(e => e.id === dupId);
    if (targetEvent) {
      handledDuplicateParamRef.current = dupId;
      setActiveTab('events');
      handleDuplicateEvent(targetEvent);
    }
  }, [searchParams, events]);

  const handleDashboardEventPhotoChange = async (e) => {
    const file = e.target.files?.[0];
    const targetId = photoTargetEventId;
    if (eventPhotoInputRef.current) eventPhotoInputRef.current.value = '';
    if (!file || !targetId) return;
    setUploadingPhotoEventId(targetId);
    try {
      await addEventPhoto(targetId, file);
      toast.success('Photo Added! 📸', 'Uploaded to this event’s memories.');
    } catch (err) {
      console.error(err);
      toast.error('Upload Failed', err?.message || 'Could not upload photo. Please try again.');
    } finally {
      setUploadingPhotoEventId(null);
      setPhotoTargetEventId(null);
    }
  };

  const handleEditEvent = (event, focusSection = null) => {
    setEditingEventId(event.id);
    setEventModalFocusSection(focusSection);
    const parsedCoords = parseLocationCoords(event.location);
    setEventForm({
      title: event.title || '', description: stripInternalEventTags(event.description),
      date: event.date || '', time: event.time || '10:00',
      location: event.location || '',
      coords: normalizeCoords(parsedCoords || (event.lat != null && event.lng != null ? [event.lat, event.lng] : null)),
      maxCapacity: event.maxCapacity ? event.maxCapacity.toString() : '',
      ticketPrice: event.ticketPrice ? event.ticketPrice.toString() : '',
      allowCash: Boolean(event.allowCash || event.allow_cash),
      allowGuests: event.allowGuests !== false && event.allow_guests !== false,
      allowCarpool: event.allowCarpool !== false && event.allow_carpool !== false && !event.description?.includes('[Carpool: disabled]'),
      collabCommunityIds: Array.from(new Set([
        ...(event.collabCommunityIds || []),
        ...(event.pendingCollabCommunityIds || []).filter(
          (entry) => typeof entry === 'string' && entry && !entry.startsWith('req:')
        ),
      ])),
      autoReminders: event.autoReminders ?? true,
      autoFeedback: event.autoFeedback ?? true,
      requireApproval: Boolean(event.requireApproval || event.require_approval || (event.description && event.description.includes('[Host Approval Required]'))),
      requireEmergencyContact: Boolean(event.requireEmergencyContact || event.require_emergency_contact || (event.description && event.description.includes('[Emergency Contact Required]'))),
      rsvpQuestion: event.rsvpQuestion || (event.description?.match(/\[RSVP Question: ([^\]]+)\]/)?.[1] || ''),
      whatsappGroup: event.whatsappGroup || (event.description?.match(/\[WhatsApp: ([^\]]+)\]/)?.[1] || '') || '',
      venuePerk: event.venuePerk || (event.description?.match(/\[Venue Perk:\s*([^\]]+)\]/i)?.[1] || ''),
      ...parseEventExtras(event.description),
      image: event.image || '',
      scheduleMode: 'single',
      resolvedDates: event.date ? [event.date] : [],
      recurrenceSummary: 'Single event'
    });
    setImageFile(null);
    setEventSaveError('');
    setModalType('edit-event');
  };

  const handleSaveEvent = async () => {
    setEventSaveError('');
    if (!editingEventId) {
      const msg = 'No event selected for editing.';
      setEventSaveError(msg);
      toast.error('Could not save', msg);
      return;
    }
    if (!eventForm.title?.trim() || !eventForm.date || !eventForm.time?.trim() || !eventForm.location?.trim()) {
      const msg = 'Please fill in Title, Date, Time, and Meeting Point.';
      setEventSaveError(msg);
      toast.error('Missing required fields', msg);
      return;
    }
    if (parseFloat(eventForm.ticketPrice) > 0 && !stripeConnected && !eventForm.allowCash) {
      const msg = 'Connect your UK payout bank account or tick "Allow Pay in Cash at Venue" to save a paid event.';
      setEventSaveError(msg);
      toast.error('Payout Account or Cash Option Required', msg);
      return;
    }

    if (isUploading) return;
    setIsUploading(true);
    try {
      let imageUrl;
      if (imageFile) {
        try {
          imageUrl = await uploadImage(imageFile, 'events');
        } catch (e) {
          console.error('Event image upload failed:', e);
          toast.error('Upload failed', e?.message || 'Could not upload event image — saving other changes.');
        }
      }

      let resolvedLocation = eventForm.location.trim();
      if (resolvedLocation && !parseLocationCoords(resolvedLocation)) {
        const cleanAddr = cleanLocationName(resolvedLocation);
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 3000);
          const searchRes = await fetch(`/api/places/search?q=${encodeURIComponent(cleanAddr)}&limit=1`, {
            signal: controller.signal,
          });
          clearTimeout(timeoutId);
          const searchJson = searchRes.ok ? await searchRes.json() : null;
          const first = searchJson?.results?.[0];
          if (first?.lat != null && first?.lon != null) {
            resolvedLocation = encodeLocationWithCoords(cleanAddr, first.lat, first.lon);
          }
        } catch {
          // Non-blocking: save the text location even if geocode times out
        }
      }

      const cleanEditDesc = stripInternalEventTags(eventForm.description);
      const existingEditExtras = parseEventExtras(events.find((e) => e.id === editingEventId)?.description || '');
      const baseEditWithPerk = eventForm.venuePerk?.trim()
        ? `${cleanEditDesc}${cleanEditDesc ? '\n' : ''}[Venue Perk: ${eventForm.venuePerk.trim()}]`
        : cleanEditDesc;
      const editDescWithPerk = applyEventExtrasTags(baseEditWithPerk, {
        w3w: eventForm.w3w,
        parking: eventForm.parking,
        backupVenue: eventForm.backupVenue,
        leadOnDuty: eventForm.leadOnDuty,
        venueAlert: existingEditExtras.venueAlert,
        venueAlertAt: existingEditExtras.venueAlertAt,
      });

      const updates = {
        title: eventForm.title.trim(),
        description: editDescWithPerk,
        date: eventForm.date,
        time: eventForm.time.trim(),
        location: resolvedLocation,
        maxCapacity: eventForm.maxCapacity ? parseInt(eventForm.maxCapacity, 10) : null,
        ticketPrice: eventForm.ticketPrice ? parseFloat(eventForm.ticketPrice) : 0,
        allowCash: Boolean(eventForm.allowCash),
        allowGuests: eventForm.allowGuests !== false,
        allowCarpool: eventForm.allowCarpool !== false,
        requireApproval: Boolean(eventForm.requireApproval),
        requireEmergencyContact: Boolean(eventForm.requireEmergencyContact),
        rsvpQuestion: eventForm.rsvpQuestion?.trim() || '',
        collabCommunityIds: eventForm.collabCommunityIds || [],
        whatsappGroup: eventForm.whatsappGroup?.trim() || '',
        autoReminders: eventForm.autoReminders,
        autoFeedback: eventForm.autoFeedback
      };
      if (imageUrl) updates.image = imageUrl;

      const editedExisting = events.find((e) => e.id === editingEventId);
      if (editedExisting?.status === 'proposed') {
        updates.status = 'published';
      }

      await updateEvent(editingEventId, updates, { throwOnError: true });

      setEventSaveError('');
      setModalType(null);
      setEditingEventId(null);
      setEventForm(emptyEventForm);
      setImageFile(null);
      toast.success('Event updated!', `${eventForm.title.trim()} has been saved`);
    } catch (err) {
      console.error('handleSaveEvent error:', err);
      const errMsg = err?.message || 'Could not save event changes. Please try again.';
      setEventSaveError(errMsg);
      toast.error('Save failed', errMsg);
    } finally {
      setIsUploading(false);
    }
  };

  const [isRefundingEvent, setIsRefundingEvent] = useState(false);

  const handleCancelEvent = async (eventId, { refundPaid = false } = {}) => {
    if (refundPaid) {
      setIsRefundingEvent(true);
      try {
        let authHeader = {};
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) authHeader = { Authorization: `Bearer ${session.access_token}` };
        } catch {}

        const res = await fetch('/api/stripe/refund-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeader },
          body: JSON.stringify({ eventId }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Could not process refunds');
        }
        await cancelEvent(eventId);
        setCancelConfirmId(null);
        const refundedGbp = ((data.totalRefundedPence || 0) / 100).toFixed(2);
        if (data.failedCount > 0) {
          toast.info(
            'Event Cancelled (Partial Refunds)',
            `Refunded ${data.refundedCount} ticket(s) (£${refundedGbp}). ${data.failedCount} ticket(s) need manual review in Stripe.`
          );
        } else {
          toast.success(
            'Event Cancelled & Refunded ✓',
            data.refundedCount > 0
              ? `Issued ${data.refundedCount} full refund(s) totalling £${refundedGbp}.`
              : 'Event cancelled (no online Stripe payments to refund).'
          );
        }
      } catch (err) {
        toast.error('Refund Failed', err?.message || 'Could not refund paid tickets.');
      } finally {
        setIsRefundingEvent(false);
      }
      return;
    }
    await cancelEvent(eventId);
    setCancelConfirmId(null);
    toast.info('Event cancelled', 'This event has been marked as cancelled');
  };

  const handlePromote = async (memberUser) => {
    try {
      await promoteMember(community.id, memberUser.id, 'Co-Leader');
      toast.success('Co-Leader Appointed! 🛡️', `${memberUser.name} is now a Co-Leader of ${community.name}`);
    } catch (err) {
      toast.error('Could not appoint co-leader', err.message || 'Please try again.');
    }
  };
  
  const handleDemote = async (memberUser) => {
    try {
      await promoteMember(community.id, memberUser.id, 'Member');
      toast.success('Demoted', `${memberUser.name} is now a regular Member`);
    } catch (err) {
      toast.error('Could not update role', err.message || 'Please try again.');
    }
  };

  const handleRemove = (memberUser) => {
    setMemberToRemove(memberUser);
  };

  const confirmRemoveMember = async () => {
    if (!memberToRemove || !community?.id || isRemovingMember) return;
    setIsRemovingMember(true);
    try {
      await removeMember(community.id, memberToRemove.id);
      toast.info('Member removed', `${memberToRemove.name} has been removed from the community`);
      setMemberToRemove(null);
    } catch (err) {
      toast.error('Could not remove member', err?.message || 'Please try again.');
    } finally {
      setIsRemovingMember(false);
    }
  };



  const handleAIGenerateEvent = async (overridePrompt) => {
    const promptToUse = (typeof overridePrompt === 'string' ? overridePrompt : aiPrompt) || '';
    if (!promptToUse.trim()) return;
    setIsGenerating(true);
    try {
      let authHeaders = { 'Content-Type': 'application/json' };
      try {
        const sessionRes = await Promise.race([
          supabase.auth.getSession(),
          new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
        ]);
        let accessToken = sessionRes?.data?.session?.access_token;
        if (!accessToken && typeof window !== 'undefined') {
          const storageKey = Object.keys(window.localStorage).find((k) => k.startsWith('sb-') && k.endsWith('-auth-token'));
          if (storageKey) {
            const parsed = JSON.parse(window.localStorage.getItem(storageKey) || '{}');
            accessToken = parsed?.access_token || parsed?.currentSession?.access_token || null;
          }
        }
        if (accessToken) {
          authHeaders['Authorization'] = `Bearer ${accessToken}`;
        }
      } catch (e) {}

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 20000);
      let res;
      try {
        res = await fetch('/api/ai/generate-event', {
          method: 'POST',
          headers: authHeaders,
          signal: controller.signal,
          body: JSON.stringify({
            prompt: promptToUse,
            communityName: community?.name,
            communityLocation: community?.location_name,
            communityTags: community?.tags
          })
        });
      } finally {
        clearTimeout(timeoutId);
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error('Generation failed', data?.error || 'Please try again or fill in manually.');
      } else if (data.event) {
        setEventForm(prev => {
          const nextDate = data.event.date || prev.date;
          return {
            ...prev,
            title: data.event.title || prev.title,
            description: data.event.description || prev.description,
            date: nextDate,
            resolvedDates: nextDate ? [nextDate] : prev.resolvedDates,
            scheduleMode: 'single',
            recurrenceSummary: 'Single event',
            time: data.event.time || prev.time || '10:00',
            location: data.event.location || prev.location,
            maxCapacity: data.event.maxCapacity != null ? String(data.event.maxCapacity) : prev.maxCapacity,
            ticketPrice: data.event.ticketPrice != null ? String(data.event.ticketPrice) : prev.ticketPrice,
            autoReminders: data.event.autoReminders ?? prev.autoReminders,
            autoFeedback: data.event.autoFeedback ?? prev.autoFeedback
          };
        });
        setAiPrompt('');
        if (data.fallback) {
          toast.info(
            'Smart Template Applied',
            data.reason ? `AI notice: ${data.reason}` : 'Smart template created - review & tweak below.'
          );
        } else {
          toast.success(
            '✨ Event Draft Filled!',
            'Review the details below and tap Publish whenever you are ready.'
          );
        }
      } else {
        toast.error('Generation failed', 'Please try again or fill in manually.');
      }
    } catch (err) {
      console.error('AI event generation error:', err);
      toast.error('Connection error', 'Could not reach the AI. Try again shortly.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSimulateApiSearch = async () => {
    if (!discoverySearchTerm.trim()) return;
    setIsDiscovering(true);
    setDiscoveryResults(null);
    try {
      const res = await fetch(`/api/experiences/discover?q=${encodeURIComponent(discoverySearchTerm)}&provider=${discoveryProvider}`);
      const result = await res.json();
      
      if (result.status === 'success') {
        if (result.isTestMode) toast.info('Using Test Mode (API Keys missing)');
        setDiscoveryResults(result.data);
      } else {
        toast.error('API Error: ' + (result.message || result.error || 'Could not query provider API.'));
      }
    } catch (err) {
      toast.error('Failed to query provider API.');
    } finally {
      setIsDiscovering(false);
    }
  };

  const handleImportExperience = (exp) => {
    const newExp = {
      ...exp,
      communityId: community.id,
      leaderMarkup: 15,
      promotedBy: community?.id,
    };
    
    if (!experiences.find(e => e.id === exp.id)) {
      setExperiences(prev => [...prev, newExp]);
      toast.success(`${exp.title} added to your marketplace!`);
    } else {
      toast.error('Experience already imported.');
    }
    
    setIsDiscoveryModalOpen(false);
  };

  const handleExportCSV = () => {
    const headers = ['Name', 'Role', 'Engagement Score'];
    const rows = memberList.map(m => {
      const u = users.find(usr => usr.id === m.userId);
      const score = getEngagementScore(m, events, eventRsvps, communityMessages, community.id);
      return [u?.name || 'Unknown', m.role || 'Member', score];
    });
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${community.name}-members.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported!', 'Member data downloaded as CSV');
  };

  const handleSaveSubscriptionPrice = () => {
    const price = parseFloat(subscriptionPrice) || 0;
    updateCommunity(community.id, { subscription_price: price });
    toast.success('Pricing updated!', price > 0 ? `Community subscription set to £${price}/month` : 'Community set to free');
  };

  const openEventWizard = (editing = false, event = null, prefillDate = null, prefillCollabId = null) => {
    if (editing && event) {
      handleEditEvent(event);
    } else {
      setEditingEventId(null);
      const collabComm = prefillCollabId ? (communities || []).find((c) => c.id === prefillCollabId) : null;
      setEventForm({
        ...emptyEventForm,
        ...(prefillDate ? { date: prefillDate } : {}),
        ...(collabComm
          ? {
              collabCommunityIds: [collabComm.id],
              title: `${community?.name || 'Community'} × ${collabComm.name} Meetup`,
            }
          : {}),
      });
      setEventModalFocusSection(collabComm ? 'cohost' : null);
      setImageFile(null);
      setModalType('event');
    }
  };



  const openAiGuideHelper = (promptText = '') => {
    setGuideHelperPrompt(promptText || '');
    setShowGuideHelper(true);
  };

  const executeLeaderGuideAction = (action) => {
    if (!action || !community) return;
    if (action.type === 'activate_module' && action.moduleId) {
      const currentMods = getEnabledModules(community);
      if (!currentMods.includes(action.moduleId)) {
        const nextMods = [...currentMods, action.moduleId];
        const patch = { enabled_modules: nextMods };
        if (action.moduleId === 'waiver') patch.require_waiver = true;
        if (action.moduleId === 'safeguarding') {
          patch.safeguarding_enabled = true;
          patch.show_helpline_footer = true;
        }
        if (action.moduleId === 'fundraising') patch.support_enabled = true;
        updateCommunity(community.id, patch);
        toast.success('Module Activated ✓', 'Opened straight to its settings for you.');
      }
      setActiveTab('modules');
      setFocusModuleId(action.moduleId);
      return;
    }
    if (action.type === 'tab' && action.tab) {
      setActiveTab(normalizeDashboardTab(action.tab));
      if (action.tab === 'events') setEventsSubTab('my-events');
      return;
    }
    if (action.type === 'settings_group' && action.group) {
      setActiveTab('settings');
      setOpenSettingsGroup(action.group);
      return;
    }
    if (action.type === 'create_event') {
      setEditingEventId(null);
      setEventForm(emptyEventForm);
      setImageFile(null);
      setModalType('event');
      return;
    }
    if (action.type === 'edit_profile') {
      handleEditClick();
      return;
    }
    if (action.type === 'open_shield') {
      setShowShieldModal(true);
      return;
    }
  };

  // ═══════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════
  if (!user?.id) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', background: 'var(--surface-canvas)' }}>
        <div style={{ maxWidth: '420px', width: '100%', padding: '28px 24px', borderRadius: '20px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', textAlign: 'center' }}>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.35rem', margin: '0 0 10px' }}>Leader Sign-In Required</h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', margin: '0 0 20px', lineHeight: 1.5 }}>
            Please sign in with a community leader account to access the Leader Workspace.
          </p>
          <button
            type="button"
            className="btn btn-primary interactive-press"
            onClick={() => router.replace(`/login?redirect=${encodeURIComponent(typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/dashboard')}`)}
            style={{ width: '100%', padding: '12px 18px', borderRadius: '12px', fontWeight: 700 }}
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  if (requestedUnauthorisedCommunity && availableCommunities.length === 0) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', background: 'var(--surface-canvas)' }}>
        <div style={{ maxWidth: '440px', width: '100%', padding: '28px 24px', borderRadius: '20px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', textAlign: 'center' }}>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.35rem', margin: '0 0 10px' }}>Leader Access Required</h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', margin: '0 0 20px', lineHeight: 1.5 }}>
            You need to be a Leader or Co-Leader of this community to manage its dashboard.
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary interactive-press" onClick={() => router.push('/app')} style={{ padding: '10px 18px', borderRadius: '12px', fontWeight: 700 }}>
              Back to App
            </button>
            <button type="button" className="btn btn-secondary interactive-press" onClick={() => router.push('/create-community')} style={{ padding: '10px 18px', borderRadius: '12px', fontWeight: 700 }}>
              Start Your Own Community
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeModulesCount = community ? getEnabledModules(community).length : 0;
  const isLiveToday = communityEvents.some((e) => e.status !== 'cancelled' && e.status !== 'proposed' && isEventToday(e));
  const eventsBadgeCount = pendingProposedEvents.length + pendingCoHostSignoffs.length + (stats.pendingJoinRequestsCount || 0);
  const mobileMoreTabs = ['event-day', 'social hub', 'monetisation', 'settings'];
  const isMobileMoreActive = mobileMoreTabs.includes(activeTab);
  const mobileMoreBadgeCount = pendingChapterApplications.length + (isLiveToday ? 1 : 0);

  return (
    <div className="view-dashboard dashboard-layout" style={{ position: 'relative', minHeight: '100dvh', display: 'flex' }}>
      {/* Desktop Sidebar */}
      {community && (
        <div className="dashboard-sidebar desktop-only">
          <div className="dashboard-sidebar-header">
            <button 
              onClick={() => community?.id ? router.push(`/community/${getCommunitySlug(community, communities)}`) : router.back()}
              style={{ background: 'none', border: 'none', color: 'var(--brand-accent)', fontSize: '0.82rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', padding: '0 0 12px 0', fontWeight: 700 }}
              className="interactive-press"
            >
              <ChevronLeft size={15} /> Back to Community
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
              <CommunitySwitcher
                currentCommunity={community}
                communities={availableCommunities}
                activeId={communityIdLed}
                onSelect={(id) => setActiveCommunityId(id)}
                onCreateNew={() => setModalType('community')}
                isMobile={false}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
              <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', fontWeight: 600 }}>Leader Workspace</span>
              {user?.isAdmin && (
                <button onClick={() => router.push('/admin')} style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '0.74rem', cursor: 'pointer', padding: 0, fontWeight: 700 }}>
                  Admin View →
                </button>
              )}
            </div>
            {/* Instant Ask AI / Help Me Do This Launcher */}
            <button
              type="button"
              onClick={() => openAiGuideHelper('')}
              className="interactive-press"
              style={{
                width: '100%',
                marginTop: '10px',
                padding: '8px 11px',
                borderRadius: '11px',
                background: 'rgba(139, 92, 246, 0.1)',
                border: '1px solid rgba(139, 92, 246, 0.28)',
                color: '#a78bfa',
                fontSize: '0.76rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
                cursor: 'pointer',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Sparkles size={15} /> Help &amp; AI
              </span>
              <span style={{ fontSize: '0.67rem', fontWeight: 800, padding: '1px 6px', borderRadius: '99px', background: 'rgba(139, 92, 246, 0.2)', color: '#c4b5fd' }}>
                Quick
              </span>
            </button>
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {[
              {
                section: 'Run Your Club',
                items: [
                  { id: 'overview', icon: Activity, label: 'Overview' },
                  { id: 'event-day', icon: Radio, label: 'Event Day', isLiveToday },
                  { id: 'events', icon: Calendar, label: 'Events', badge: eventsBadgeCount },
                  { id: 'people', icon: Users, label: 'People', badge: pendingJoinRequests.length },
                  { id: 'social hub', icon: Megaphone, label: 'Announcements' },
                ],
              },
              {
                section: 'Grow & Add-Ons',
                items: [
                  { id: 'modules', icon: PuzzlePiece, label: 'Modules', pillText: activeModulesCount > 0 ? `${activeModulesCount} on` : 'Add' },
                  { id: 'monetisation', icon: PoundSterling, label: 'Club Fund' },
                  ...((activeSisterChapters.length > 0 || pendingChapterApplications.length > 0)
                    ? [{ id: 'network-hq-shortcut', icon: Globe, label: 'Network HQ', badge: pendingChapterApplications.length, onClickOverride: () => setModalType('chapter-info') }]
                    : []),
                ],
              },
              {
                section: 'Configure',
                items: [
                  { id: 'settings', icon: Settings, label: 'Club Settings', badge: pendingChapterApplications.length },
                ],
              },
            ].map((group) => (
              <div key={group.section}>
                <div style={{ fontSize: '0.65rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink-muted)', padding: '0 10px 5px' }}>
                  {group.section}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  {group.items.map((tab) => (
                    <button 
                      key={tab.id} 
                      onClick={() => {
                        if (typeof tab.onClickOverride === 'function') {
                          tab.onClickOverride();
                          return;
                        }
                        setActiveTab(tab.id);
                        if (tab.id === 'events') setEventsSubTab('my-events');
                      }}
                      className={`dashboard-nav-item ${activeTab === tab.id ? 'active' : ''}`}
                      style={{ justifyContent: 'space-between' }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
                        <tab.icon size={17} color={tab.isLiveToday ? '#10b981' : undefined} />
                        <span>{tab.label}</span>
                      </span>
                      {tab.isLiveToday ? (
                        <span style={{ fontSize: '0.62rem', fontWeight: 800, background: 'rgba(16, 185, 129, 0.18)', color: '#10b981', padding: '2px 7px', borderRadius: '99px', border: '1px solid rgba(16, 185, 129, 0.4)' }}>
                          LIVE
                        </span>
                      ) : tab.badge > 0 ? (
                        <span style={{ fontSize: '0.66rem', fontWeight: 800, background: 'var(--brand-accent)', color: '#FFFFFF', padding: '1px 7px', borderRadius: '99px' }}>
                          {tab.badge}
                        </span>
                      ) : tab.pillText ? (
                        <span style={{ fontSize: '0.65rem', fontWeight: 800, background: activeModulesCount > 0 ? 'rgba(56, 189, 248, 0.16)' : 'var(--surface-elevated)', color: activeModulesCount > 0 ? '#38bdf8' : 'var(--ink-muted)', padding: '2px 7px', borderRadius: '99px' }}>
                          {tab.pillText}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div style={{ paddingTop: '14px', marginTop: '14px', borderTop: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {(() => {
              const isLightSidebar =
                theme === 'light' ||
                (theme === 'system' &&
                  typeof document !== 'undefined' &&
                  document.documentElement.getAttribute('data-theme') === 'light');
              return (
                <button
                  type="button"
                  onClick={() => setTheme(isLightSidebar ? 'dark' : 'light')}
                  className="interactive-press"
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border)',
                    color: 'var(--ink-secondary)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    cursor: 'pointer',
                  }}
                >
                  {isLightSidebar ? <Moon size={14} /> : <Sun size={14} />}
                  {isLightSidebar ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
                </button>
              );
            })()}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="dashboard-main">
      {!community ? (
        isLoading ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '60px 40px', color: 'var(--ink-secondary)', textAlign: 'center' }}>
            <div className="spinner" style={{ width: '32px', height: '32px', border: '3px solid rgba(235, 87, 56,0.2)', borderTopColor: 'var(--teal-400)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', marginBottom: '16px' }} />
            <div style={{ fontSize: '0.95rem' }}>Loading Leader Dashboard...</div>
          </div>
        ) : (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px', color: 'var(--ink-primary)', textAlign: 'center' }}>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '2rem', marginBottom: '16px' }}>Lead a Community</h2>
            <p style={{ color: 'var(--ink-secondary)', marginBottom: '32px' }}>You do not lead any communities yet. Start one today!</p>
            <button onClick={() => setModalType('community')} className="btn btn-primary interactive-press" style={{ padding: '16px 32px', borderRadius: '16px', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Plus size={20} /> Create Community
            </button>
            {modalType === 'community' && <CommunityOnboardingFlow onComplete={() => setModalType(null)} />}
          </div>
        )
      ) : (
        <>
          <div className="mobile-only">
            <AppHeader 
              title="Leader Hub" 
              showBack={true} 
              onBack={() => community?.id ? router.push(`/community/${getCommunitySlug(community, communities)}`) : router.back()} 
            />
            <div style={{ padding: '4px 16px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <div style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                <CommunitySwitcher
                  currentCommunity={community}
                  communities={availableCommunities}
                  activeId={communityIdLed}
                  onSelect={(id) => setActiveCommunityId(id)}
                  onCreateNew={() => setModalType('community')}
                  isMobile={true}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={() => openAiGuideHelper('')}
                  className="interactive-press"
                  style={{
                    padding: '6px 10px',
                    borderRadius: '9px',
                    fontSize: '0.73rem',
                    fontWeight: 800,
                    background: 'rgba(139, 92, 246, 0.14)',
                    border: '1px solid rgba(139, 92, 246, 0.32)',
                    color: '#a78bfa',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    cursor: 'pointer',
                  }}
                >
                  <Sparkles size={13} /> Help &amp; AI
                </button>
                {user?.isAdmin && (
                  <button 
                    onClick={() => router.push('/admin')} 
                    className="btn btn-outline interactive-press"
                    style={{ padding: '6px 9px', borderRadius: '9px', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '4px', borderColor: '#2563eb', color: '#2563eb' }}
                  >
                    <Shield size={12} /> Admin
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="dashboard-content-scroll">
          {/* Tab Navigation (Mobile) - Slim 5-Item Bar + Live Event Day Strip Only When Active Today */}
          <div className="mobile-only" style={{ padding: '0 16px', marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {isLiveToday && (
              <button
                type="button"
                onClick={() => setActiveTab('event-day')}
                className="interactive-press"
                style={{
                  width: '100%',
                  padding: '9px 13px',
                  borderRadius: '13px',
                  border: activeTab === 'event-day' ? '1.5px solid var(--brand-accent)' : '1.5px solid rgba(16, 185, 129, 0.45)',
                  background: activeTab === 'event-day' ? 'var(--brand-accent-soft)' : 'rgba(16, 185, 129, 0.1)',
                  color: activeTab === 'event-day' ? 'var(--brand-accent)' : '#10b981',
                  fontWeight: 800,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                  <Radio size={15} color="#10b981" />
                  <span>Event Day Hub — Roll Call &amp; ETAs</span>
                </span>
                <span style={{ fontSize: '0.64rem', fontWeight: 800, padding: '2px 7px', borderRadius: '999px', background: '#10b981', color: '#FFFFFF' }}>
                  LIVE TODAY
                </span>
              </button>
            )}

            <div style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(5, 1fr)', 
              gap: '4px', 
              background: 'var(--surface-card)', 
              border: '1px solid var(--hairline-border)', 
              borderRadius: '14px', 
              padding: '5px' 
            }}>
              {[
                { id: 'overview', icon: Activity, label: 'Home' },
                { id: 'events', icon: Calendar, label: 'Events', badge: eventsBadgeCount },
                { id: 'people', icon: Users, label: 'People', badge: pendingJoinRequests.length },
                { id: 'modules', icon: PuzzlePiece, label: 'Modules', dot: activeModulesCount > 0 },
                { id: '__more__', icon: List, label: 'More', isMore: true, activeOverride: isMobileMoreActive, badge: mobileMoreBadgeCount },
              ].map((tab) => {
                const isActive = tab.isMore ? tab.activeOverride : activeTab === tab.id;
                const Icon = tab.icon;
                return (
                  <button 
                    key={tab.id} 
                    type="button"
                    onClick={() => {
                      if (tab.isMore) {
                        setShowMobileMoreMenu(true);
                      } else {
                        setActiveTab(tab.id);
                        if (tab.id === 'events') setEventsSubTab('my-events');
                      }
                    }}
                    className="interactive-press"
                    style={{
                      position: 'relative',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '3px',
                      padding: '8px 2px',
                      borderRadius: '10px',
                      border: isActive ? '1px solid rgba(235, 87, 56, 0.34)' : '1px solid transparent',
                      background: isActive ? 'var(--brand-accent-soft)' : 'transparent',
                      color: isActive ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                      fontWeight: isActive ? 800 : 600,
                      fontSize: '0.69rem',
                      cursor: 'pointer',
                    }}
                  >
                    {tab.badge > 0 && (
                      <span style={{ position: 'absolute', top: '3px', right: '6px', minWidth: '15px', height: '15px', borderRadius: '99px', background: 'var(--brand-accent)', color: '#FFFFFF', fontSize: '0.58rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px' }}>
                        {tab.badge}
                      </span>
                    )}
                    {!tab.badge && tab.dot && (
                      <span style={{ position: 'absolute', top: '5px', right: '10px', width: '6px', height: '6px', borderRadius: '50%', background: '#38bdf8' }} />
                    )}
                    <Icon size={17} color={isActive ? 'var(--brand-accent)' : 'var(--ink-secondary)'} />
                    <span style={{ whiteSpace: 'nowrap' }}>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════ */}
          {/* TAB: EVENT DAY  -  Live Check-In, ETAs & Coordination  */}
          {/* ══════════════════════════════════════════════════════ */}
          {activeTab === 'event-day' && (
            <div style={{ padding: '0 20px 40px' }}>
              <EventDayCommandCenter
                community={community}
                communityEvents={communityEvents}
                onOpenRollCall={(ev) => setRollCallEvent(ev)}
                onDuplicateEvent={(ev) => handleDuplicateEvent(ev)}
                onOpenFinance={() => setActiveTab('monetisation')}
                onCreateEvent={() => {
                  setEditingEventId(null);
                  setEventForm(emptyEventForm);
                  setModalType('event');
                }}
              />
            </div>
          )}

          {/* ══════════════════════════════════════════════════════ */}
          {/* TAB: OVERVIEW  -  Unified Calm Leader Home           */}
          {/* ══════════════════════════════════════════════════════ */}
          {activeTab === 'overview' && (
            <OverviewTab
              bannerFileInputRef={bannerFileInputRef}
              communities={communities}
              community={community}
              communityEvents={communityEvents}
              communityMessages={communityMessages}
              emptyEventForm={emptyEventForm}
              eventRsvps={eventRsvps}
              events={events}
              getEventRevenue={getEventRevenue}
              growthData={growthData}
              handleCoverImageSelect={handleCoverImageSelect}
              handleEditClick={handleEditClick}
              isShieldActive={isShieldActive}
              isUploading={isUploading}
              leaderDrillDown={leaderDrillDown}
              linkCopied={linkCopied}
              memberList={memberList}
              onOpenWaivers={() => executeLeaderGuideAction({ type: 'activate_module', moduleId: 'waiver' })}
              openEventWizard={openEventWizard}
              pendingChapterApplications={pendingChapterApplications}
              pendingCoHostSignoffs={pendingCoHostSignoffs}
              pendingPitchesCount={pendingPitchesCount}
              pendingProposedEvents={pendingProposedEvents}
              publishedEvents={publishedEvents}
              recentActivity={recentActivity}
              router={router}
              setActiveTab={setActiveTab}
              setCoverCropDraft={setCoverCropDraft}
              setEditingEventId={setEditingEventId}
              setEventForm={setEventForm}
              setEventsSubTab={setEventsSubTab}
              setIsGuidelinesExpanded={setIsGuidelinesExpanded}
              setLeaderDrillDown={setLeaderDrillDown}
              setLinkCopied={setLinkCopied}
              setModalType={setModalType}
              setOpenSettingsGroup={setOpenSettingsGroup}
              setPeopleSubTab={setPeopleSubTab}
              setRollCallEvent={setRollCallEvent}
              setShowClubQRModal={setShowClubQRModal}
              setShowScanner={setShowScanner}
              setShowShieldModal={setShowShieldModal}
              stats={stats}
              toast={toast}
              user={user}
              users={users}
            />
          )}

          {/* ══════════════════════════════════════════════════════ */}
          {/* TAB: EVENTS                                          */}
          {/* ══════════════════════════════════════════════════════ */}
          {activeTab === 'events' && (
            <EventsTab
              activeCommunityId={activeCommunityId}
              bulkUpdateEventSeries={bulkUpdateEventSeries}
              cancelConfirmId={cancelConfirmId}
              cancelEvent={cancelEvent}
              checkInMember={checkInMember}
              communities={communities}
              community={community}
              communityEvents={communityEvents}
              communityIdLed={communityIdLed}
              dashboardEventFilter={dashboardEventFilter}
              deleteEvent={deleteEvent}
              sendVenueWeatherAlert={hasCommunityModule(community, 'outdoor') ? sendVenueWeatherAlert : undefined}
              eventPhotoInputRef={eventPhotoInputRef}
              eventRsvps={eventRsvps}
              events={events}
              eventsSubTab={eventsSubTab}
              expandedEventId={expandedEventId}
              experiences={experiences}
              getEventRevenue={getEventRevenue}
              handleCancelEvent={handleCancelEvent}
              handleCoHostNetworkEvent={handleCoHostNetworkEvent}
              handleDashboardEventPhotoChange={handleDashboardEventPhotoChange}
              handleDuplicateEvent={handleDuplicateEvent}
              handleEditEvent={handleEditEvent}
              handleOpenReminderModal={handleOpenReminderModal}
              isCoHostingNetworkEvent={isCoHostingNetworkEvent}
              networkSearchQuery={networkSearchQuery}
              openEventMenuId={openEventMenuId}
              openEventWizard={openEventWizard}
              pendingCoHostSignoffs={pendingCoHostSignoffs}
              pendingProposedEvents={pendingProposedEvents}
              publishedEvents={publishedEvents}
              respondCoHostInvite={respondCoHostInvite}
              router={router}
              setCancelConfirmId={setCancelConfirmId}
              setDashboardEventFilter={setDashboardEventFilter}
              setEventsSubTab={setEventsSubTab}
              setExpandedEventId={setExpandedEventId}
              setExperiences={setExperiences}
              setFlyerEvent={setFlyerEvent}
              onOpenCrewForEvent={(ev) => setCrewModalEvent(ev)}
              setIsDiscoveryModalOpen={setIsDiscoveryModalOpen}
              setNetworkSearchQuery={setNetworkSearchQuery}
              setOpenEventMenuId={setOpenEventMenuId}
              setPhotoTargetEventId={setPhotoTargetEventId}
              setRollCallEvent={setRollCallEvent}
              setSelectedNetworkEvent={setSelectedNetworkEvent}
              setShowEventImporter={setShowEventImporter}
              setShowScanner={setShowScanner}
              toast={toast}
              updateAttendeeStatus={updateAttendeeStatus}
              updateEvent={updateEvent}
              uploadingPhotoEventId={uploadingPhotoEventId}
              user={user}
              users={users}
            />
          )}

          {/* ══════════════════════════════════════════════════════ */}
          {/* TAB: MONETISATION                                    */}
          {/* ══════════════════════════════════════════════════════ */}
          {activeTab === 'monetisation' && (
            <FinanceTab
              community={community}
              user={user}
              onOpenModules={() => executeLeaderGuideAction({ type: 'activate_module', moduleId: 'fundraising' })}
              updateCommunity={updateCommunity}
              toast={toast}
              stats={stats}
              stripeConnected={stripeConnected}
              isConnectingStripe={isConnectingStripe}
              handleConnectStripe={handleConnectStripe}
              isShieldActive={isShieldActive}
              subscriptionPrice={subscriptionPrice}
              setSubscriptionPrice={setSubscriptionPrice}
              handleSaveSubscriptionPrice={handleSaveSubscriptionPrice}
              showSubscriptionInfo={showSubscriptionInfo}
              setShowSubscriptionInfo={setShowSubscriptionInfo}
              publishedEvents={publishedEvents}
              getEventRevenue={getEventRevenue}
            />
          )}

          {/* ══════════════════════════════════════════════════════ */}
          {/* TAB: SOCIAL HUB                                      */}
          {/* ══════════════════════════════════════════════════════ */}
          {activeTab === 'social hub' && (
            <div style={{ padding: '0 20px', paddingBottom: '40px', flex: 1, display: 'flex', flexDirection: 'column' }}>
              <SocialHub communityId={community.id} />
            </div>
          )}

          {/* ══════════════════════════════════════════════════════ */}
          {/* TAB: PEOPLE (Members + CRM merged)                   */}
          {/* ══════════════════════════════════════════════════════ */}
          {activeTab === 'people' && (
            <PeopleTab
              community={community}
              user={user}
              users={users}
              memberList={memberList}
              pendingJoinRequests={pendingJoinRequests}
              onRespondJoinRequest={async (targetUserId, approve) => {
                if (!community?.id) return;
                try {
                  await respondCommunityJoinRequest(community.id, targetUserId, approve);
                  toast.success(
                    approve ? 'Member Approved! 🎉' : 'Request Declined',
                    approve ? 'They now have full access to events, photos & chat.' : 'The join request has been removed.'
                  );
                } catch (err) {
                  toast.error('Action Failed', err?.message || 'Could not update join request.');
                }
              }}
              events={events}
              communityEvents={communityEvents}
              eventRsvps={eventRsvps}
              communityMessages={communityMessages}
              peopleSubTab={peopleSubTab}
              setPeopleSubTab={setPeopleSubTab}
              setModalType={setModalType}
              setSelectedProfileImage={setSelectedProfileImage}
              handlePromote={handlePromote}
              handleDemote={handleDemote}
              handleRemove={handleRemove}
              onOpenBroadcast={() => setActiveTab('social hub')}
              onOpenWaivers={() => executeLeaderGuideAction({ type: 'activate_module', moduleId: 'waiver' })}
              router={router}
            />
          )}

          {/* ══════════════════════════════════════════════════════ */}
          {/* TAB: MODULES & ADD-ONS (Moved out of Settings)       */}
          {/* ══════════════════════════════════════════════════════ */}
          {activeTab === 'modules' && (
            <ModulesTab
              community={community}
              communityEvents={communityEvents}
              updateCommunity={updateCommunity}
              toast={toast}
              onNavigateTab={(t) => setActiveTab(normalizeDashboardTab(t))}
              onOpenAiHelper={(prompt) => openAiGuideHelper(prompt)}
              onOpenCrewForEvent={(ev) => setCrewModalEvent(ev)}
              onCreateEvent={() => openEventWizard()}
              focusModuleId={focusModuleId}
              onClearFocusModule={() => setFocusModuleId(null)}
            />
          )}

          {/* ══════════════════════════════════════════════════════ */}
          {/* TAB: SETTINGS  -  Full Config                          */}
          {/* ══════════════════════════════════════════════════════ */}
          {activeTab === 'settings' && (
            <SettingsTab
              activeSisterChapters={activeSisterChapters}
              community={community}
              communityEvents={communityEvents}
              communityVisibility={communityVisibility}
              guidelinesDraft={guidelinesDraft}
              handleAddCustomGuideline={handleAddCustomGuideline}
              handleAddInspirationRule={handleAddInspirationRule}
              handleApplyPresetPack={handleApplyPresetPack}
              handleEditClick={handleEditClick}
              handleExportCSV={handleExportCSV}
              handleSaveGuidelines={handleSaveGuidelines}
              isGuidelinesExpanded={isGuidelinesExpanded}
              isSavingGuidelines={isSavingGuidelines}
              newGuidelineInput={newGuidelineInput}
              openSettingsGroup={openSettingsGroup}
              pendingChapterApplications={pendingChapterApplications}
              pendingCollaborationsCount={pendingCollaborationsCount}
              requireApproval={requireApproval}
              selectedPackId={selectedPackId}
              setCommunityVisibility={setCommunityVisibility}
              setDeleteConfirmChecked={setDeleteConfirmChecked}
              setDeleteConfirmText={setDeleteConfirmText}
              setGuidelinesDraft={setGuidelinesDraft}
              setIsDeleteModalOpen={setIsDeleteModalOpen}
              setIsGuidelinesExpanded={setIsGuidelinesExpanded}
              setModalType={setModalType}
              setNewGuidelineInput={setNewGuidelineInput}
              setOpenSettingsGroup={setOpenSettingsGroup}
              setRequireApproval={setRequireApproval}
              setWaConfig={setWaConfig}
              toast={toast}
              updateCommunity={updateCommunity}
              uploadImage={uploadImage}
              generateChapterHandoverCode={generateChapterHandoverCode}
              pushSafetyModulesToChapters={pushSafetyModulesToChapters}
              stepDownFromChapter={stepDownFromChapter}
              parentCommunity={
                (community?.parent_community_id || community?.parentCommunityId)
                  ? (communities || []).find((c) => c.id === (community?.parent_community_id || community?.parentCommunityId)) || null
                  : null
              }
              onSteppedDown={() => router.push(`/community/${community.id}`)}
              user={user}
              onOpenModules={() => setActiveTab('modules')}
              onOpenAiHelper={(prompt) => openAiGuideHelper(prompt)}
              userName={user?.name || 'Leader'}
              whatsappSettings={whatsappSettings}
            />
          )}
          </div> {/* closes dashboard-content-scroll */}
        </>
      )}
      </div> {/* closes dashboard-main */}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* MODALS                                                   */}
      {/* ══════════════════════════════════════════════════════════ */}
      {/* Unified Single-Screen Event Studio Modal (Add & Edit Event) */}
      {showEventImporter && (
        <EventImporterModal
          isOpen={showEventImporter}
          onClose={() => setShowEventImporter(false)}
          community={community}
          createEvent={createEvent}
          toast={toast}
        />
      )}

      {(modalType === 'event' || modalType === 'edit-event') && (
        <EventStudioModal
          isOpen={true}
          isEditing={Boolean(editingEventId)}
          editingEventId={editingEventId}
          focusSection={eventModalFocusSection}
          pendingCollabCommunityIds={
            editingEventId
              ? (events.find((e) => e.id === editingEventId)?.pendingCollabCommunityIds || []).filter(
                  (entry) => typeof entry === 'string' && entry && !entry.startsWith('req:')
                )
              : []
          }
          community={community}
          communities={communities}
          communityEvents={communityEvents}
          onSaveBrandKit={(brandKit) => {
            if (community?.id) {
              return updateCommunity(community.id, { cover_brand_kit: brandKit });
            }
          }}
          eventForm={eventForm}
          setEventForm={setEventForm}
          imageFile={imageFile}
          setImageFile={setImageFile}
          isUploading={isUploading}
          saveError={eventSaveError}
          stripeConnected={stripeConnected}
          onOpenPayoutModal={handleConnectStripe}
          onSubmit={() => {
            if (editingEventId) handleSaveEvent();
            else handleCreateEvent();
          }}
          onClose={() => {
            setEventSaveError('');
            setModalType(null);
            setEditingEventId(null);
          }}
          onDuplicate={
            editingEventId
              ? () => {
                  const target = events.find((e) => e.id === editingEventId);
                  if (target) handleDuplicateEvent(target);
                }
              : undefined
          }
          onCancelEvent={
            editingEventId
              ? () => {
                  const targetId = editingEventId;
                  setModalType(null);
                  setEditingEventId(null);
                  setCancelConfirmId(targetId);
                }
              : undefined
          }
          aiPrompt={aiPrompt}
          setAiPrompt={setAiPrompt}
          isGenerating={isGenerating}
          onAIGenerateEvent={handleAIGenerateEvent}
          aiIdeaChips={AI_IDEA_CHIPS}
          isExpandingDescription={isExpandingDescription}
          onExpandDescription={handleExpandDescriptionWithAI}
          speechSupported={speechSupported}
          isListening={isListening}
          onToggleSpeech={toggleSpeechRecognition}
          isDictatingDescription={isDictatingDescription}
          onToggleDictateDescription={handleToggleDictateDescription}
        />
      )}

      {(isEditing || (modalType && modalType !== 'community' && modalType !== 'event' && modalType !== 'edit-event')) && (
        <BaseModal
          isOpen={true}
          onClose={() => {
            if (isUploading) return;
            setIsEditing(false);
            setModalType(null);
            setEditingEventId(null);
            setCoLeaderSearch('');
          }}
          size={isEditing ? 'lg' : 'md'}
          variant="custom"
          closedby={isUploading ? 'none' : 'any'}
          preventClose={isUploading}
          ariaLabel={isEditing ? 'Edit Profile' : modalType || 'Dashboard Modal'}
          dialogStyle={{
            width: `min(${
              modalType === 'whatsapp' || modalType === 'coleader'
                ? '540px'
                : isEditing || modalType === 'event' || modalType === 'edit-event'
                  ? '680px'
                  : '580px'
            }, calc(100vw - 24px))`,
          }}
        >
          <div className="more-modal-card" style={{ maxHeight: '92dvh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div className="more-modal-header">
              <h1 className="more-modal-title">
                {isEditing
                  ? 'Edit Profile'
                  : modalType === 'pitches-review'
                    ? 'Guest Sessions & Sponsor Partnerships'
                    : modalType === 'chapter-info'
                      ? 'Multi-Town Chapter Network'
                      : modalType === 'event'
                        ? eventForm.resolvedDates && eventForm.resolvedDates.length > 1
                          ? `Create Schedule (${eventForm.resolvedDates.length} Events)`
                          : 'Create Event'
                        : modalType === 'edit-event'
                          ? 'Edit Event'
                          : modalType === 'members'
                            ? 'Manage Members'
                            : modalType === 'whatsapp'
                              ? 'WhatsApp Integration'
                              : 'Promote Co-Leader'}
              </h1>
              <button
                type="button"
                disabled={isUploading}
                aria-label="Close modal"
                onClick={() => {
                  setIsEditing(false);
                  setModalType(null);
                  setEditingEventId(null);
                  setCoLeaderSearch('');
                }}
                className="more-modal-close"
              >
                <X size={20} />
              </button>
            </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', padding: '20px 20px max(20px, env(safe-area-inset-bottom)) 20px' }}>
            {/* Edit Profile */}
            {isEditing && (
              <>
                {/* 1. Community Name */}
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--ink-primary)', fontSize: '0.9rem', fontWeight: 600 }}>
                    Community Name <span style={{ color: 'var(--teal-400)' }}>*</span>
                  </label>
                  <input 
                    type="text" 
                    value={editForm.name} 
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} 
                    placeholder="e.g. Tunbridge Wells Run Club"
                    style={{ width: '100%', padding: '12px', background: 'var(--slate-800)', border: '1px solid var(--slate-700)', borderRadius: '12px', color: 'var(--ink-primary)', fontSize: '1rem', fontWeight: 600 }} 
                  />
                </div>

                {/* 2. Primary Category */}
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--ink-primary)', fontSize: '0.9rem', fontWeight: 600 }}>
                    Primary Category / Focus
                  </label>
                  <input 
                    type="text" 
                    value={editForm.category} 
                    onChange={(e) => setEditForm({ ...editForm, category: e.target.value })} 
                    placeholder="e.g. ⚽ Sports, 🏃 Running, 🧘 Wellness, 🎨 Creative"
                    style={{ width: '100%', padding: '12px', background: 'var(--slate-800)', border: '1px solid var(--slate-700)', borderRadius: '12px', color: 'var(--ink-primary)', fontSize: '0.95rem' }} 
                  />
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                    {['⚽ Sports', '🏃 Running', '🚶 Walking', '🐕 Dog Walking', '🧘 Wellness', '⛰️ Adventure', '🎨 Creative', '🍷 Food & Drink', '💻 Tech & Gaming'].map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setEditForm({ ...editForm, category: cat })}
                        style={{
                          padding: '4px 8px',
                          borderRadius: '6px',
                          fontSize: '0.75rem',
                          background: editForm.category === cat ? 'rgba(235, 87, 56,0.2)' : 'rgba(255,255,255,0.05)',
                          border: editForm.category === cat ? '1px solid var(--teal-500)' : '1px solid rgba(255,255,255,0.1)',
                          color: editForm.category === cat ? 'var(--teal-300)' : 'var(--ink-secondary)',
                          cursor: 'pointer'
                        }}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. Cadence */}
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--ink-secondary)', fontSize: '0.85rem', fontWeight: 600 }}>How Often? (Cadence)</label>
                  <select
                    value={editForm.activity_level}
                    onChange={(e) => setEditForm({ ...editForm, activity_level: e.target.value })}
                    style={{ width: '100%', padding: '12px', background: 'var(--slate-800)', border: '1px solid var(--slate-700)', borderRadius: '12px', color: 'var(--ink-primary)', fontSize: '0.9rem', appearance: 'none' }}
                  >
                    <option value="Very Active">Very Active (Weekly)</option>
                    <option value="Active">Active (Fortnightly)</option>
                    <option value="Casual">Casual (Monthly or less)</option>
                    <option value="Flexible">Flexible / Pop-up</option>
                  </select>
                </div>

                {/* 4. Community Region & Coverage Area */}
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--ink-secondary)', fontSize: '0.85rem', fontWeight: 600 }}>Community Hub & Region Radius</label>
                  <CommunityRegionPicker
                    locationName={editForm.location_name}
                    setLocationName={(loc) => setEditForm(prev => ({ ...prev, location_name: loc }))}
                    coords={editForm.lat && editForm.lng ? [Number(editForm.lat), Number(editForm.lng)] : null}
                    onCoordsChange={(coords) => setEditForm(prev => ({ ...prev, lat: coords[0], lng: coords[1] }))}
                  />
                </div>

                {/* 4. Target Audience & Cost */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: '8px', color: 'var(--ink-secondary)', fontSize: '0.85rem', fontWeight: 600 }}>Who is it for?</label>
                    <input 
                      type="text" 
                      placeholder="e.g. All abilities welcome" 
                      value={editForm.target_audience} 
                      onChange={(e) => setEditForm({ ...editForm, target_audience: e.target.value })} 
                      style={{ width: '100%', padding: '12px', background: 'var(--slate-800)', border: '1px solid var(--slate-700)', borderRadius: '12px', color: 'var(--ink-primary)', fontSize: '0.9rem' }} 
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '8px', color: 'var(--ink-secondary)', fontSize: '0.85rem', fontWeight: 600 }}>Cost / Pricing</label>
                    <input 
                      type="text" 
                      placeholder="e.g. Free, Pay for coffee" 
                      value={editForm.cost} 
                      onChange={(e) => setEditForm({ ...editForm, cost: e.target.value })} 
                      style={{ width: '100%', padding: '12px', background: 'var(--slate-800)', border: '1px solid var(--slate-700)', borderRadius: '12px', color: 'var(--ink-primary)', fontSize: '0.9rem' }} 
                    />
                  </div>
                </div>

                {/* 5. Cover Photo */}
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--ink-secondary)', fontSize: '0.9rem', fontWeight: 600 }}>Community Cover Photo</label>
                  <div style={{ position: 'relative', width: '100%', aspectRatio: coverImagePreview ? '16 / 9' : undefined, height: coverImagePreview ? 'auto' : '140px', maxHeight: '220px', borderRadius: '12px', overflow: 'hidden', background: 'var(--slate-800)', border: '1px dashed var(--slate-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '10px' }}>
                    {coverImagePreview ? (
                      <img src={coverImagePreview} alt="Community cover preview" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center center' }} />
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', color: 'var(--ink-secondary)' }}>
                        <ImageIcon size={28} />
                        <span style={{ fontSize: '0.8rem' }}>No cover photo uploaded</span>
                      </div>
                    )}
                  </div>
                  <input 
                    id="edit-club-cover-input"
                    type="file" 
                    ref={coverFileInputRef} 
                    onChange={(e) => handleCoverImageSelect(e, false)} 
                    accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp" 
                    style={{ display: 'none' }} 
                  />
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <label 
                      htmlFor="edit-club-cover-input"
                      className="btn btn-outline interactive-press" 
                      style={{ flex: 1, padding: '10px', borderRadius: '10px', fontSize: '0.84rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px', cursor: 'pointer', boxSizing: 'border-box' }}
                    >
                      <ImageIcon size={15} /> {coverImagePreview ? 'Change Cover' : 'Upload Cover'}
                    </label>
                    {coverImagePreview && (
                      <button
                        type="button"
                        onClick={() =>
                          setCoverCropDraft({
                            src: coverImagePreview,
                            fileName: coverImageFile?.name || 'club-cover.jpg',
                            directSave: false,
                            revokeOnClose: false,
                          })
                        }
                        className="btn btn-outline interactive-press"
                        style={{ padding: '10px 14px', borderRadius: '10px', fontSize: '0.84rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <Crop size={15} /> Crop / Move
                      </button>
                    )}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)', marginTop: '6px', textAlign: 'center' }}>Tip: Landscape photos (16:9, e.g. 1920×1080) display sharpest. Avoid small or portrait photos.</div>
                </div>

                {/* 6. Description */}
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--ink-secondary)', fontSize: '0.9rem', fontWeight: 600 }}>Description & Story</label>
                  <textarea value={editForm.description} onChange={(e) => setEditForm({...editForm, description: e.target.value})} placeholder="What is this community about? Who is it for? What can members expect?" style={{ width: '100%', padding: '12px', background: 'var(--slate-800)', border: '1px solid var(--slate-700)', borderRadius: '12px', color: 'var(--ink-primary)', minHeight: '120px', fontFamily: 'inherit', resize: 'vertical', lineHeight: 1.5 }} />
                </div>

                {/* 7. Tags (Multi-select & Custom) */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <label style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', fontWeight: 600, margin: 0 }}>
                      Community Tags ({editForm.tags?.length || 0} selected)
                    </label>
                    <span style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>Add multiple tags</span>
                  </div>

                  {/* Selected Tags Chips */}
                  {editForm.tags && editForm.tags.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px', padding: '10px', background: 'var(--surface-elevated)', borderRadius: '12px', border: '1px solid var(--hairline-border)' }}>
                      {editForm.tags.map((tag, idx) => (
                        <span key={idx} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '8px', background: 'rgba(235, 87, 56,0.15)', color: 'var(--teal-300)', fontSize: '0.8rem', fontWeight: 600 }}>
                          {tag}
                          <button type="button" onClick={() => removeEditTag(tag)} style={{ background: 'none', border: 'none', color: 'var(--teal-400)', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}>
                            <X size={13} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Custom Tag Input */}
                  <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                    <input 
                      type="text" 
                      placeholder="Add custom tag (e.g. 🏸 Badminton)" 
                      value={editForm.customTagInput || ''} 
                      onChange={e => setEditForm({ ...editForm, customTagInput: e.target.value })} 
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomEditTag(); } }}
                      style={{ flex: 1, padding: '10px 12px', background: 'var(--slate-800)', border: '1px solid var(--slate-700)', borderRadius: '10px', color: 'var(--ink-primary)', fontSize: '0.85rem' }}
                    />
                    <button 
                      type="button"
                      onClick={addCustomEditTag}
                      disabled={!editForm.customTagInput?.trim()} 
                      className="btn btn-outline interactive-press" 
                      style={{ padding: '0 14px', borderRadius: '10px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px', opacity: editForm.customTagInput?.trim() ? 1 : 0.4 }}
                    >
                      <Plus size={14} /> Add
                    </button>
                  </div>

                  {/* Category Filter Pills */}
                  <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '6px', marginBottom: '10px', scrollbarWidth: 'none' }}>
                    {['All', ...Object.keys(COMMUNITY_TAG_CATEGORIES)].map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setEditTagCategory(cat)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '8px',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          border: editTagCategory === cat ? '1px solid var(--teal-500)' : '1px solid rgba(255,255,255,0.08)',
                          background: editTagCategory === cat ? 'rgba(235, 87, 56,0.2)' : 'rgba(255,255,255,0.02)',
                          color: editTagCategory === cat ? 'var(--teal-300)' : 'var(--ink-secondary)',
                          cursor: 'pointer'
                        }}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  {/* Available Tag Buttons */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '160px', overflowY: 'auto', padding: '4px', background: 'var(--surface-elevated)', borderRadius: '10px' }}>
                    {(editTagCategory === 'All' ? ALL_COMMUNITY_TAGS : (COMMUNITY_TAG_CATEGORIES[editTagCategory] || ALL_COMMUNITY_TAGS)).map(tag => {
                      const selected = editForm.tags?.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleEditTag(tag)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '999px',
                            fontSize: '0.78rem',
                            border: selected ? '1px solid var(--teal-500)' : '1px solid rgba(255,255,255,0.1)',
                            background: selected ? 'rgba(235, 87, 56,0.15)' : 'transparent',
                            color: selected ? 'var(--teal-300)' : 'var(--ink-secondary)',
                            fontWeight: selected ? 600 : 400,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 8. Links & External Website */}
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--ink-secondary)', fontSize: '0.9rem', fontWeight: 600 }}>Official Website</label>
                  <input type="url" placeholder="https://yourgroup.co.uk" value={editForm.website || ''} onChange={(e) => setEditForm({...editForm, website: e.target.value})} style={{ width: '100%', padding: '12px', background: 'var(--slate-800)', border: '1px solid var(--slate-700)', borderRadius: '12px', color: 'var(--ink-primary)', fontSize: '0.9rem' }} />
                  <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--ink-secondary)', marginTop: '4px' }}>
                    🔒 Direct HTTPS links only. URL shorteners (bit.ly, etc.) are blocked for member safety.
                  </span>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--ink-secondary)', fontSize: '0.9rem', fontWeight: 600 }}>WhatsApp Group Link</label>
                  <input type="url" placeholder="https://chat.whatsapp.com/..." value={editForm.whatsapp_group} onChange={(e) => setEditForm({...editForm, whatsapp_group: e.target.value})} style={{ width: '100%', padding: '12px', background: 'var(--slate-800)', border: '1px solid var(--slate-700)', borderRadius: '12px', color: 'var(--ink-primary)', fontSize: '0.9rem' }} />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--ink-secondary)', fontSize: '0.9rem', fontWeight: 600 }}>Instagram Handle</label>
                  <input type="text" placeholder="@your.community" value={editForm.instagram_handle} onChange={(e) => setEditForm({...editForm, instagram_handle: e.target.value})} style={{ width: '100%', padding: '12px', background: 'var(--slate-800)', border: '1px solid var(--slate-700)', borderRadius: '12px', color: 'var(--ink-primary)', fontSize: '0.9rem' }} />
                </div>
              </>
            )}

            {/* Members Modal */}
            {modalType === 'members' && (
              <div style={{ color: 'var(--ink-primary)' }}>
                <div style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{memberList.length} Members</h3>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {memberList.map(membership => {
                    const memberUser = users.find(u => u.id === membership.userId);
                    if (!memberUser) return null;
                    return (
                      <div key={memberUser.id} className="stagger-item" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <img 
                            onClick={() => setSelectedProfileImage({
                              imageUrl: resolveUserAvatar(memberUser),
                              name: memberUser.name,
                              subtitle: `${membership.role || 'Member'} • ${community?.name || ''}`
                            })} 
                            src={resolveUserAvatar(memberUser)} 
                            alt={memberUser.name} 
                            title="Click to view full photo"
                            style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }} 
                          />
                          <div>
                            <div onClick={() => { router.push(`/profile/${memberUser.id}`); setModalType(null); }} style={{ fontWeight: 600, color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                              {memberUser.name}
                              {membership.role === 'Leader' && <span style={{ fontSize: '0.7rem', background: 'var(--teal-500)', padding: '2px 6px', borderRadius: '4px' }}>Leader</span>}
                              {membership.role === 'Co-Leader' && <span style={{ fontSize: '0.7rem', background: 'rgba(139,92,246,0.3)', color: '#a78bfa', padding: '2px 6px', borderRadius: '4px' }}>Co-Leader</span>}
                            </div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>Joined {memberUser.joinedDate || memberUser.joined}</div>
                          </div>
                        </div>
                        {membership.role !== 'Leader' && (
                          <div style={{ display: 'flex', gap: '8px' }}>
                            {membership.role === 'Co-Leader' ? (
                              <button onClick={() => handleDemote(memberUser)} className="btn btn-outline interactive-press" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>Demote</button>
                            ) : (
                              <button onClick={() => handlePromote(memberUser)} className="btn btn-outline interactive-press" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>Promote</button>
                            )}
                            <button onClick={() => handleRemove(memberUser)} className="btn btn-danger interactive-press" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>Remove</button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Co-Leader Promotion  -  FIXED */}
            {modalType === 'coleader' && (
              <div style={{ color: 'var(--ink-primary)' }}>
                <p style={{ color: 'var(--ink-secondary)', marginBottom: '12px' }}>Search for a member to promote to Co-Leader.</p>
                <input 
                  placeholder="Search members by name..." 
                  value={coLeaderSearch}
                  onChange={e => setCoLeaderSearch(e.target.value)}
                  style={{ width: '100%', padding: '12px', background: 'var(--slate-800)', border: '1px solid var(--slate-700)', borderRadius: '12px', color: 'var(--ink-primary)', marginBottom: '16px' }}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {memberList
                    .filter(m => m.role !== 'Leader' && m.role !== 'Co-Leader')
                    .filter(m => {
                      const u = users.find(usr => usr.id === m.userId);
                      return coLeaderSearch ? u?.name?.toLowerCase().includes(coLeaderSearch.toLowerCase()) : true;
                    })
                    .map(membership => {
                      const memberUser = users.find(u => u.id === membership.userId);
                      if (!memberUser) return null;
                      return (
                        <div key={memberUser.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <img onClick={() => { router.push(`/profile/${memberUser.id}`); setModalType(null); }} src={memberUser.avatar} alt={memberUser.name} style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }} />
                            <span onClick={() => { router.push(`/profile/${memberUser.id}`); setModalType(null); }} style={{ fontWeight: 500, cursor: 'pointer' }}>{memberUser.name}</span>
                          </div>
                          <button onClick={() => { handlePromote(memberUser); setModalType(null); setCoLeaderSearch(''); }} className="btn btn-primary interactive-press" style={{ padding: '8px 16px', fontSize: '0.8rem', borderRadius: '8px' }}>
                            <Crown size={12} style={{ marginRight: '4px' }} /> Promote
                          </button>
                        </div>
                      );
                    })}
                  {memberList.filter(m => m.role !== 'Leader' && m.role !== 'Co-Leader').length === 0 && (
                    <div style={{ padding: '24px', textAlign: 'center', color: 'var(--ink-muted)' }}>No eligible members to promote.</div>
                  )}
                </div>
              </div>
            )}

            {/* WhatsApp Settings */}
            {modalType === 'pitches-review' && (
              <div style={{ color: 'var(--ink-primary)', display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px 20px', maxHeight: '75vh', overflowY: 'auto' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '14px 16px', background: 'rgba(235, 87, 56, 0.08)', border: '1px solid rgba(235, 87, 56, 0.25)', borderRadius: '14px' }}>
                  <Sparkles size={22} color="var(--teal-400)" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--ink-primary)', marginBottom: '4px' }}>
                      Collaborations & Guest Sessions Hub
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                      Review incoming pitches from verified instructors, local guides, community members, and sponsoring businesses. You have full veto control: only approved sessions or perks are published to your group.
                    </div>
                  </div>
                </div>

                {/* Member Proposed Walks */}
                {pendingProposedEvents.length > 0 && (
                  <div style={{ padding: '16px', borderRadius: '14px', background: 'rgba(56, 189, 248, 0.06)', border: '1.5px solid rgba(56, 189, 248, 0.3)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--teal-300)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Calendar size={16} /> Member Event Proposals ({pendingProposedEvents.length})
                    </div>
                    {pendingProposedEvents.map(pe => (
                      <div key={pe.id} style={{ padding: '12px', background: 'var(--surface-elevated)', borderRadius: '10px', border: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                          <div>
                            <div style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '0.92rem' }}>{pe.title.replace('[Proposal]', '').trim()}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>📅 {pe.date} at {pe.time || '10:00'} • 📍 {pe.location}</div>
                          </div>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={async () => {
                                await updateEvent(pe.id, { status: 'published', title: pe.title.replace('[Proposal]', '').trim() });
                                toast.success('Event Published! 🎉', 'The proposed event is now live on your calendar.');
                              }}
                              className="btn btn-primary interactive-press"
                              style={{ padding: '6px 12px', fontSize: '0.78rem', borderRadius: '8px', background: 'var(--teal-500)' }}
                            >
                              Approve & Publish ✓
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await cancelEvent(pe.id);
                                toast.info('Proposal Declined', 'The proposed event has been dismissed.');
                              }}
                              className="btn btn-outline interactive-press"
                              style={{ padding: '6px 10px', fontSize: '0.78rem', borderRadius: '8px', color: '#f87171', borderColor: 'rgba(239,68,68,0.3)' }}
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                        {pe.description && (
                          <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', lineHeight: 1.4, background: 'var(--surface-elevated)', padding: '8px', borderRadius: '6px' }}>
                            {pe.description}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Persisted Business Sponsor & Guest Workshop Proposals Inbox */}
                <LeaderProposalsInbox
                  community={community}
                  onEventCreated={() => {
                    refreshData?.();
                  }}
                />

                <div style={{ padding: '12px 14px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '12px', fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                  💡 <strong style={{ color: 'var(--ink-primary)' }}>100% Leader Veto &amp; Club Funding:</strong> Nothing goes live until you approve. Local club sponsorships send <strong style={{ color: '#10b981' }}>80% (£12/mo)</strong> straight to your club fund, and guest workshops share your agreed per-ticket cut.
                </div>
              </div>
            )}

            {modalType === 'chapter-info' && (() => {
              const isParentHQ = !(community?.parent_community_id || community?.parentCommunityId);
              const parentDefaultRoyalty = Number.isFinite(Number(community?.chapter_royalty))
                ? Math.min(25, Math.max(0, Math.round(Number(community.chapter_royalty))))
                : 5;
              const defaultChapterKeeps = 95 - parentDefaultRoyalty;
              const nowMs = Date.now();
              const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
              const networkCommIds = [community?.id, ...activeSisterChapters.map((c) => c.id)].filter(Boolean);
              const totalNetworkMembers =
                Number(community?.members || 1) +
                activeSisterChapters.reduce((sum, sc) => sum + Number(sc.members || 1), 0);
              const totalNetworkUpcomingEvents = (events || []).filter(
                (e) => networkCommIds.includes(e.communityId) && e.status !== 'cancelled' && e.status !== 'proposed' && isEventUpcoming(e)
              ).length;

              return (
              <div style={{ color: 'var(--ink-primary)', display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px 20px', maxHeight: '75vh', overflowY: 'auto' }}>

                {/* Network HQ Roll-Up Summary Strip */}
                {(activeSisterChapters.length > 0 || isParentHQ) && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                    <div style={{ padding: '10px 12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', textAlign: 'center' }}>
                      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--ink-primary)' }}>{1 + activeSisterChapters.length}</div>
                      <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>Total Chapters</div>
                    </div>
                    <div style={{ padding: '10px 12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', textAlign: 'center' }}>
                      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#38bdf8' }}>{totalNetworkMembers}</div>
                      <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>Network Members</div>
                    </div>
                    <div style={{ padding: '10px 12px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', textAlign: 'center' }}>
                      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#10b981' }}>{totalNetworkUpcomingEvents}</div>
                      <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>Upcoming Events</div>
                    </div>
                  </div>
                )}

                {/* Pending Applications Section with Per-Chapter Royalty Override */}
                {pendingChapterApplications.length > 0 && (
                  <div style={{
                    padding: '16px',
                    borderRadius: '14px',
                    background: 'rgba(239, 68, 68, 0.08)',
                    border: '1.5px solid rgba(239, 68, 68, 0.35)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '1.1rem' }}>⏳</span>
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#DC2626' }}>
                          Chapter Applications Awaiting Your Approval ({pendingChapterApplications.length})
                        </div>
                      </div>
                      <span style={{ fontSize: '0.72rem', background: '#ef4444', color: 'white', padding: '2px 8px', borderRadius: '99px', fontWeight: 700 }}>
                        Action Required
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {pendingChapterApplications.map(app => {
                        const applicantLeader = users.find(u => u.id === app.leader_id);
                        const chosenRoyalty = chapterRoyaltyOverrides[app.id] !== undefined
                          ? chapterRoyaltyOverrides[app.id]
                          : parentDefaultRoyalty;
                        return (
                          <div key={app.id} style={{
                            padding: '12px 14px',
                            background: 'var(--surface-elevated)',
                            border: '1px solid var(--hairline-border)',
                            borderRadius: '12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px'
                          }}>
                            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                              <div>
                                <div style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '0.92rem' }}>
                                  {app.name}
                                </div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--teal-300)', marginTop: '2px' }}>
                                  📍 Proposed Town: {cleanLocationName(app.location_name) || 'Local Town'}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                                  Applicant: {applicantLeader?.name || 'Local Organiser'} ({applicantLeader?.email || 'Leader'})
                                </div>
                                {app.chapter_application_note && (
                                  <div style={{ marginTop: '6px', padding: '8px 10px', borderRadius: '8px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', fontSize: '0.76rem', color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                                    <span style={{ fontWeight: 700, color: 'var(--ink-secondary)', display: 'block', fontSize: '0.7rem', marginBottom: '2px' }}>Applicant Note:</span>
                                    &ldquo;{app.chapter_application_note}&rdquo;
                                  </div>
                                )}
                              </div>
                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.74rem', color: 'var(--ink-secondary)', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', padding: '4px 8px', borderRadius: '8px' }}>
                                  <span>Royalty:</span>
                                  <select
                                    value={chosenRoyalty}
                                    onChange={(e) => setChapterRoyaltyOverrides((prev) => ({ ...prev, [app.id]: Number(e.target.value) }))}
                                    style={{ background: 'transparent', border: 'none', color: 'var(--ink-primary)', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}
                                  >
                                    {[0, 5, 10, 15, 20, 25].map((r) => (
                                      <option key={r} value={r} style={{ background: 'var(--surface-card)', color: 'var(--ink-primary)' }}>
                                        {r}% ({95 - r}% chapter)
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (typeof approveChapter === 'function') {
                                      await approveChapter(app.id, chosenRoyalty);
                                      toast.success('Chapter Approved! 🎉', `"${app.name}" is now active at ${chosenRoyalty}% network royalty.`);
                                    }
                                  }}
                                  className="btn btn-primary interactive-press"
                                  style={{ padding: '6px 12px', fontSize: '0.78rem', borderRadius: '8px', background: 'var(--teal-500)', color: '#FFFFFF' }}
                                >
                                  Approve ✓
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (typeof declineChapter === 'function') {
                                      await declineChapter(app.id);
                                      toast.info('Application Declined', `"${app.name}" will not be listed.`);
                                    }
                                  }}
                                  className="btn btn-outline interactive-press"
                                  style={{ padding: '6px 10px', fontSize: '0.78rem', borderRadius: '8px', color: '#f87171', borderColor: 'rgba(239,68,68,0.3)' }}
                                >
                                  Decline
                                </button>
                              </div>
                            </div>
                            {app.description && (
                              <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', lineHeight: 1.4, background: 'var(--surface-card)', padding: '6px 10px', borderRadius: '6px' }}>
                                &quot;{app.description.slice(0, 160)}{app.description.length > 160 ? '...' : ''}&quot;
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Active Network Chapters Roll-Up Roster */}
                {activeSisterChapters.length > 0 && (
                  <div style={{ padding: '14px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                      <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                        🏛️ Active Network Chapters ({activeSisterChapters.length})
                      </div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                        🟢 Active (&le;14d) · 🟡 Quiet · 🔴 Dormant
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {activeSisterChapters.map(sc => {
                        const scUpcoming = (events || []).filter(
                          (e) => e.communityId === sc.id && e.status !== 'cancelled' && e.status !== 'proposed' && isEventUpcoming(e)
                        );
                        const hasEventIn14d = scUpcoming.some((e) => {
                          const dt = parseEventDateTime(e.date, e.time);
                          return dt && dt.getTime() - nowMs <= fourteenDaysMs;
                        });
                        const health = hasEventIn14d
                          ? { dot: '🟢', label: 'Active', color: '#10b981' }
                          : scUpcoming.length > 0
                            ? { dot: '🟡', label: 'Quiet', color: '#f59e0b' }
                            : { dot: '🔴', label: 'Dormant', color: '#ef4444' };
                        const scRoyalty = Number.isFinite(Number(sc.chapter_royalty)) ? Number(sc.chapter_royalty) : parentDefaultRoyalty;
                        const isChildOfCurrent = (sc.parent_community_id || sc.parentCommunityId) === community?.id;
                        const isPaused = sc.listing_mode === 'draft';
                        const hasDifferentLocalLead = Boolean(sc.leader_id && community?.leader_id && sc.leader_id !== community.leader_id);
                        const scLeaderUser = hasDifferentLocalLead ? (users || []).find((u) => u.id === sc.leader_id) : null;

                        return (
                          <div key={sc.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', padding: '10px 12px', background: isPaused ? 'rgba(245, 158, 11, 0.05)' : 'var(--surface-card)', border: isPaused ? '1px solid rgba(245, 158, 11, 0.3)' : '1px solid var(--hairline-border)', borderRadius: '10px', fontSize: '0.8rem' }}>
                            <div style={{ minWidth: 0, flex: '1 1 180px' }}>
                              <div style={{ fontWeight: 700, color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span>{sc.name}</span>
                                {isPaused ? (
                                  <span style={{ fontSize: '0.66rem', fontWeight: 800, padding: '1px 6px', borderRadius: '99px', background: 'rgba(245, 158, 11, 0.16)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.35)' }}>
                                    PAUSED
                                  </span>
                                ) : (
                                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: health.color }}>
                                    {health.dot} {health.label}
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                                {cleanLocationName(sc.location_name) || 'UK'} · {sc.members || 1} members · {scUpcoming.length} upcoming · {scRoyalty}% royalty
                                {scLeaderUser?.name ? ` · Lead: ${scLeaderUser.name}` : ''}
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                              {(isChildOfCurrent || user?.isAdmin) && typeof generateChapterHandoverCode === 'function' && (
                                <button
                                  type="button"
                                  disabled={handoverBusyId === sc.id}
                                  onClick={async () => {
                                    setHandoverBusyId(sc.id);
                                    try {
                                      const res = await generateChapterHandoverCode(sc.id, { keepAsCoLeader: true });
                                      const origin = typeof window !== 'undefined' ? window.location.origin : SITE_ORIGIN;
                                      const url = `${origin}/invite?handover=${encodeURIComponent(sc.id)}&code=${encodeURIComponent(res.code)}`;
                                      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                                        await navigator.clipboard.writeText(url).catch(() => {});
                                      }
                                      toast.success('Handover Link Copied! 🤝', `Send to the local leader of ${sc.name} to transfer ownership.`);
                                    } catch (err) {
                                      toast.error('Handover Failed', err?.message || 'Could not generate handover link.');
                                    } finally {
                                      setHandoverBusyId(null);
                                    }
                                  }}
                                  className="btn btn-outline interactive-press"
                                  style={{ padding: '4px 9px', fontSize: '0.72rem', borderRadius: '7px', color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.35)' }}
                                  title="Generate single-use 1-click handover link for this chapter's local leader"
                                >
                                  {handoverBusyId === sc.id ? '...' : 'Hand Over'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setModalType(null);
                                  setActiveCommunityId(sc.id);
                                  router.push(`/dashboard?community=${encodeURIComponent(sc.id)}`);
                                }}
                                className="btn btn-outline interactive-press"
                                style={{ padding: '4px 9px', fontSize: '0.72rem', borderRadius: '7px' }}
                              >
                                Manage
                              </button>
                              {(isChildOfCurrent || user?.isAdmin) && hasDifferentLocalLead && typeof reclaimChapterLeadership === 'function' && (
                                confirmReclaimId === sc.id ? (
                                  <button
                                    type="button"
                                    disabled={chapterActionBusyId === sc.id}
                                    onClick={async () => {
                                      setChapterActionBusyId(sc.id);
                                      try {
                                        await reclaimChapterLeadership(sc.id, { removePreviousLeader: false });
                                        setConfirmReclaimId(null);
                                        toast.success('Chapter Reclaimed', `Founding HQ is now the active leader of ${sc.name}. Members and events were preserved.`);
                                      } catch (err) {
                                        toast.error('Reclaim Failed', err?.message || 'Could not reclaim chapter leadership.');
                                      } finally {
                                        setChapterActionBusyId(null);
                                      }
                                    }}
                                    className="btn btn-primary interactive-press"
                                    style={{ padding: '4px 9px', fontSize: '0.72rem', borderRadius: '7px', fontWeight: 700, color: '#FFFFFF' }}
                                  >
                                    {chapterActionBusyId === sc.id ? '...' : 'Confirm Reclaim'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => { setConfirmUnlinkId(null); setConfirmReclaimId(sc.id); }}
                                    className="btn btn-outline interactive-press"
                                    style={{ padding: '4px 8px', fontSize: '0.72rem', borderRadius: '7px', color: '#f59e0b', borderColor: 'rgba(245, 158, 11, 0.38)' }}
                                    title="Reclaim leadership back to Founding HQ while keeping all members & events"
                                  >
                                    Reclaim Lead
                                  </button>
                                )
                              )}
                              {(isChildOfCurrent || user?.isAdmin) && typeof toggleChapterPause === 'function' && (
                                <button
                                  type="button"
                                  disabled={chapterActionBusyId === sc.id}
                                  onClick={async () => {
                                    setChapterActionBusyId(sc.id);
                                    try {
                                      await toggleChapterPause(sc.id, !isPaused);
                                      toast.info(
                                        isPaused ? 'Chapter Resumed ✓' : 'Chapter Paused',
                                        isPaused
                                          ? `${sc.name} is live on public Discovery again.`
                                          : `${sc.name} is temporarily hidden from Discovery while paused.`
                                      );
                                    } catch (err) {
                                      toast.error('Action Failed', err?.message || 'Could not update chapter status.');
                                    } finally {
                                      setChapterActionBusyId(null);
                                    }
                                  }}
                                  className="btn btn-outline interactive-press"
                                  style={{
                                    padding: '4px 8px',
                                    fontSize: '0.72rem',
                                    borderRadius: '7px',
                                    color: isPaused ? '#10b981' : 'var(--ink-secondary)',
                                    borderColor: isPaused ? 'rgba(16, 185, 129, 0.4)' : 'var(--hairline-border-strong)',
                                  }}
                                  title={isPaused ? 'Restore chapter to public Discovery' : 'Temporarily hide chapter from Discovery without deleting members'}
                                >
                                  {chapterActionBusyId === sc.id ? '...' : isPaused ? 'Resume' : 'Pause'}
                                </button>
                              )}
                              {(isChildOfCurrent || user?.isAdmin) && typeof unlinkChapter === 'function' && (
                                confirmUnlinkId === sc.id ? (
                                  <button
                                    type="button"
                                    disabled={chapterActionBusyId === sc.id}
                                    onClick={async () => {
                                      setChapterActionBusyId(sc.id);
                                      try {
                                        const res = await unlinkChapter(sc.id);
                                        setConfirmUnlinkId(null);
                                        toast.info(
                                          'Chapter Unlinked & De-branded',
                                          `${res?.name || sc.name} is now independent — network branding, logo & Umbrella PLI were removed.`
                                        );
                                      } catch (err) {
                                        toast.error('Unlink Failed', err?.message || 'Could not unlink chapter.');
                                      } finally {
                                        setChapterActionBusyId(null);
                                      }
                                    }}
                                    className="btn btn-danger interactive-press"
                                    style={{ padding: '4px 9px', fontSize: '0.72rem', borderRadius: '7px', fontWeight: 700 }}
                                  >
                                    {chapterActionBusyId === sc.id ? '...' : 'Confirm De-brand'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => { setConfirmReclaimId(null); setConfirmUnlinkId(sc.id); }}
                                    className="btn btn-outline interactive-press"
                                    style={{ padding: '4px 8px', fontSize: '0.72rem', borderRadius: '7px', color: '#f87171', borderColor: 'rgba(239,68,68,0.3)' }}
                                    title="Revoke official chapter status, remove network logo/branding & Umbrella PLI, and make independent"
                                  >
                                    Unlink &amp; De-brand
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 1-Click Broadcast to All Chapters (Founding Parent HQ Only) */}
                {isParentHQ && activeSisterChapters.length > 0 && typeof broadcastToChapters === 'function' && (
                  <div style={{ padding: '14px', background: 'rgba(235, 87, 56, 0.06)', border: '1px solid rgba(235, 87, 56, 0.25)', borderRadius: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink-primary)' }}>
                      📣 Broadcast to All {1 + activeSisterChapters.length} Chapters
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
                      Post one official HQ update across your founding community and every approved sister chapter&apos;s feed &amp; notifications.
                    </div>
                    <input
                      type="text"
                      value={hqBroadcastTitle}
                      onChange={(e) => setHqBroadcastTitle(e.target.value)}
                      placeholder={`Headline (e.g. ${community?.name} National Dip Day)`}
                      style={{ width: '100%', padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.82rem' }}
                    />
                    <textarea
                      rows={3}
                      value={hqBroadcastMsg}
                      onChange={(e) => setHqBroadcastMsg(e.target.value)}
                      placeholder="Write your announcement for all chapter leaders and members..."
                      style={{ width: '100%', padding: '9px 11px', borderRadius: '9px', border: '1px solid var(--hairline-border-strong)', background: 'var(--surface-card)', color: 'var(--ink-primary)', fontSize: '0.82rem', fontFamily: 'inherit', resize: 'vertical' }}
                    />
                    <button
                      type="button"
                      disabled={isSendingHqBroadcast || !hqBroadcastMsg.trim()}
                      onClick={async () => {
                        setIsSendingHqBroadcast(true);
                        try {
                          const res = await broadcastToChapters(community.id, {
                            title: hqBroadcastTitle.trim() || `${community.name} Network Update`,
                            message: hqBroadcastMsg.trim(),
                            postToFeed: true,
                          });
                          setHqBroadcastTitle('');
                          setHqBroadcastMsg('');
                          toast.success(
                            'Network Broadcast Sent! 📣',
                            `Posted to ${res?.chaptersCount || (1 + activeSisterChapters.length)} chapters and notified ${res?.notifiedCount || 0} members.`
                          );
                        } catch (err) {
                          toast.error('Broadcast Failed', err?.message || 'Could not send network broadcast.');
                        } finally {
                          setIsSendingHqBroadcast(false);
                        }
                      }}
                      className="btn btn-primary interactive-press"
                      style={{ padding: '9px 14px', borderRadius: '9px', fontSize: '0.8rem', fontWeight: 700, color: '#FFFFFF', alignSelf: 'flex-start' }}
                    >
                      {isSendingHqBroadcast ? 'Sending Across Network...' : `Send to All ${1 + activeSisterChapters.length} Chapters`}
                    </button>
                  </div>
                )}

                {/* Section 1: Overview & What Appears on Your Page */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '14px 16px', background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.25)', borderRadius: '14px' }}>
                  <Globe size={22} color="#38bdf8" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--ink-primary)', marginBottom: '4px' }}>
                      1. What is shown on your public page?
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                      When enabled, a <strong>&quot;Multi-Town Chapter Network&quot;</strong> section appears under the About tab of your community page ({community?.name}). It displays your active sister chapters and includes a <em>&quot;Launch a Chapter in Your Town&quot;</em> button.
                    </div>
                  </div>
                </div>

                {/* Section 2: How Approvals & Control Work */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '14px 16px', background: 'rgba(235, 87, 56, 0.08)', border: '1px solid rgba(235, 87, 56, 0.25)', borderRadius: '14px' }}>
                  <CheckCircle2 size={22} color="var(--teal-400)" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--ink-primary)', marginBottom: '4px' }}>
                      2. How the Approval Gate Works (Full Founding Leader Control)
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                      When a local organizer clicks <em>Launch a Chapter</em>, their chapter is created in a <strong>&quot;Pending Approval&quot;</strong> state. It does <strong>not</strong> show on your public network until you review and approve it above. You can also adjust each chapter&apos;s royalty rate before approving, hand off pre-built chapters, or unlink a chapter anytime.
                    </div>
                  </div>
                </div>

                {/* Section 3: How Payments & Revenue Splits Work (Dynamic!) */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '14px 16px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: '14px' }}>
                  <CreditCard size={22} color="#fbbf24" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--ink-primary)', marginBottom: '4px' }}>
                      3. How Payments &amp; Flexible Revenue Splits Work (Automated Stripe Payouts)
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                      Free communities and free events always keep <strong>100% (£0 fees)</strong>. For paid tickets, Stripe Connect automatically routes payouts using your chosen network rate (currently <strong>{parentDefaultRoyalty}%</strong>, configurable 0%–25% in Settings):
                      <ul style={{ margin: '6px 0 0 16px', padding: 0 }}>
                        <li><strong>{defaultChapterKeeps}% to Local Chapter Leader:</strong> Direct into their registered UK bank account within 24–48 hours.</li>
                        {parentDefaultRoyalty > 0 ? (
                          <li><strong>{parentDefaultRoyalty}% Founding Network Royalty:</strong> Automatically transferred to your Founding HQ Stripe account on every paid chapter ticket.</li>
                        ) : (
                          <li><strong>0% Founding Network Royalty:</strong> Grassroots model — local chapters keep the full 95% after the platform fee.</li>
                        )}
                        <li><strong>5% Platform Fee:</strong> Covers platform infrastructure, receipts, and attendee check-in systems (£0 added for attendees; standard Stripe card fees apply).</li>
                      </ul>
                    </div>
                  </div>
                </div>

                <div style={{ padding: '12px 14px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: '12px', fontSize: '0.8rem', color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                  💡 <strong>Want to keep it purely local?</strong> Turn the Multi-Town Chapter Network toggle off anytime in Settings. The chapter network banner and application button will disappear immediately from your public community page.
                </div>
              </div>
              );
            })()}

            {modalType === 'whatsapp' && (
              <div style={{ color: 'var(--ink-primary)', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '16px', background: 'rgba(37,211,102,0.08)', border: '1px solid rgba(37,211,102,0.25)', borderRadius: '14px' }}>
                  <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: '#25D366', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#000', flexShrink: 0 }}>
                    <MessageCircle size={24} />
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.05rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                      WhatsApp & Community Chat Bridge
                    </h4>
                    <p style={{ margin: '2px 0 0', fontFamily: 'var(--font-body)', fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                      Bridge your community with WhatsApp so members can stay connected in your group chat and receive automated meetup alerts.
                    </p>
                  </div>
                </div>

                {/* Section 1: Official Group Invite Link */}
                <div style={{ padding: '16px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px' }}>
                  <label style={{ display: 'block', fontFamily: 'var(--font-heading)', fontSize: '0.92rem', fontWeight: 600, color: 'var(--ink-primary)', marginBottom: '4px' }}>
                    WhatsApp Group Invite Link
                  </label>
                  <p style={{ margin: '0 0 10px', fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                    Members can tap this link directly from your community page and event pages to join your WhatsApp chat.
                  </p>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="url"
                      placeholder="https://chat.whatsapp.com/..."
                      value={waConfig.groupLink || ''}
                      onChange={e => setWaConfig(prev => ({ ...prev, groupLink: e.target.value }))}
                      style={{ flex: 1, padding: '12px 14px', background: 'var(--slate-800)', border: '1px solid var(--slate-700)', borderRadius: '10px', color: 'var(--ink-primary)', fontFamily: 'var(--font-body)', fontSize: '0.88rem' }}
                    />
                    {waConfig.groupLink?.trim() && (
                      <a
                        href={waConfig.groupLink.startsWith('http') ? waConfig.groupLink : `https://${waConfig.groupLink}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-outline interactive-press"
                        style={{ padding: '10px 14px', borderRadius: '10px', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', textDecoration: 'none', color: '#25D366', borderColor: 'rgba(37,211,102,0.4)' }}
                      >
                        <ExternalLink size={14} /> Test
                      </a>
                    )}
                  </div>
                </div>

                {/* Section 2: Automated WhatsApp Reminders & CRM Sync */}
                <div style={{ padding: '16px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.92rem', fontWeight: 600, color: 'var(--ink-primary)' }}>
                      Automated Meetup Reminders (WhatsApp)
                    </div>
                    <button
                      type="button"
                      onClick={() => setWaConfig(prev => ({ ...prev, businessConnected: !prev.businessConnected }))}
                      style={{
                        background: waConfig.businessConnected ? 'var(--teal-500)' : 'var(--slate-700)',
                        border: 'none', borderRadius: '16px', width: '44px', height: '24px', position: 'relative', cursor: 'pointer', transition: 'background 0.2s'
                      }}
                    >
                      <div style={{ position: 'absolute', top: '2px', left: waConfig.businessConnected ? '22px' : '2px', width: '20px', height: '20px', background: 'white', borderRadius: '50%', transition: 'left 0.2s' }}></div>
                    </button>
                  </div>
                  <p style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                    When enabled, More Community automatically sends registered attendees a polite WhatsApp reminder 24 hours and 2 hours before every scheduled meetup.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Modal Sticky Docked Footer */}
          {(isEditing || (modalType && modalType !== 'community' && modalType !== 'coleader')) ? (
            <div style={{ padding: '16px 20px', borderTop: '1px solid var(--hairline-border)', background: 'var(--surface-card)', position: 'sticky', bottom: 0, zIndex: 20, paddingBottom: 'max(16px, env(safe-area-inset-bottom, 16px))' }}>
              <button 
                onClick={() => { 
                  if(isEditing) handleSave(); 
                  else if (modalType === 'whatsapp') {
                    let link = (waConfig.groupLink || '').trim();
                    if (link && !link.startsWith('http://') && !link.startsWith('https://')) {
                      link = `https://${link}`;
                    }
                    const updatedConfig = { ...waConfig, groupLink: link };
                    setWhatsappSettings(prev => ({...prev, [community.id]: updatedConfig}));
                    updateCommunity(community.id, { whatsapp_group: link });
                    toast.success('WhatsApp Settings Saved', 'Your community chat integration has been updated.');
                    setModalType(null);
                  }
                  else { toast.success('Done!', 'Action completed'); setModalType(null); }
                }} 
                disabled={isUploading}
                className="btn btn-primary interactive-press" 
                style={{ display: 'flex', justifyContent: 'center', gap: '8px', width: '100%', padding: '16px', borderRadius: '12px', opacity: isUploading ? 0.7 : 1 }}>
                <Check size={20} /> 
                {isUploading ? 'Uploading...' : isEditing ? 'Save Changes' : modalType === 'whatsapp' ? 'Save Settings' : modalType === 'chapter-info' ? 'Close Window' : 'Confirm'}
              </button>
            </div>
          ) : null}
          </div> {/* closes inner modal card */}
        </BaseModal>
      )}

      {/* Heavy-Safeguard Community Deletion Modal */}
      {isDeleteModalOpen && community && (
        <BaseModal
          isOpen={Boolean(isDeleteModalOpen && community)}
          onClose={() => {
            if (isDeletingCommunity) return;
            setIsDeleteModalOpen(false);
            setDeleteConfirmText('');
            setDeleteConfirmChecked(false);
          }}
          size="sm"
          closedby={isDeletingCommunity ? 'none' : 'closerequest'}
          preventClose={isDeletingCommunity}
          eyebrow="Strict Safeguard Mode"
          title="Delete Community"
          icon={<Trash2 size={20} color="#ef4444" />}
          cardStyle={{ border: '1px solid rgba(239,68,68,0.45)' }}
          footer={
            <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
              <button
                type="button"
                autoFocus
                disabled={isDeletingCommunity}
                onClick={() => {
                  setIsDeleteModalOpen(false);
                  setDeleteConfirmText('');
                  setDeleteConfirmChecked(false);
                }}
                className="btn btn-outline interactive-press"
                style={{
                  flex: 1,
                  padding: '12px',
                  minHeight: '44px',
                  borderRadius: '10px',
                  borderColor: 'var(--hairline-border-strong)',
                  color: 'var(--ink-primary)',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteCommunity}
                disabled={isDeletingCommunity || deleteConfirmText !== community.name || !deleteConfirmChecked}
                className="btn interactive-press"
                style={{
                  flex: 2,
                  padding: '12px',
                  minHeight: '44px',
                  borderRadius: '10px',
                  background: deleteConfirmText === community.name && deleteConfirmChecked ? '#ef4444' : 'rgba(239,68,68,0.2)',
                  color: deleteConfirmText === community.name && deleteConfirmChecked ? '#FFFFFF' : 'var(--ink-muted)',
                  fontWeight: 700,
                  border: 'none',
                  cursor: deleteConfirmText === community.name && deleteConfirmChecked && !isDeletingCommunity ? 'pointer' : 'not-allowed',
                  opacity: deleteConfirmText === community.name && deleteConfirmChecked && !isDeletingCommunity ? 1 : 0.55,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                <Trash2 size={16} />
                {isDeletingCommunity ? 'Deleting Community...' : 'Permanently Delete'}
              </button>
            </div>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ padding: '14px', borderRadius: '12px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: 'var(--ink-primary)', fontSize: '0.85rem', lineHeight: 1.5 }}>
              <strong style={{ color: '#ef4444', display: 'block', marginBottom: '6px' }}>⚠️ Warning: This action cannot be reversed!</strong>
              Deleting <strong>{community.name}</strong> will permanently erase:
              <ul style={{ margin: '8px 0 0 16px', padding: 0, color: 'var(--ink-secondary)' }}>
                <li>All {memberList.length} member connections and roles</li>
                <li>All past &amp; upcoming events, RSVPs, and ticket records</li>
                <li>All community feed posts, comments, and chat channels</li>
                <li>The community public page and branding</li>
              </ul>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--ink-primary)', marginBottom: '8px' }}>
                1. To confirm, type{' '}
                <span style={{ color: '#ef4444', userSelect: 'all', background: 'rgba(239,68,68,0.15)', padding: '2px 6px', borderRadius: '4px' }}>
                  {community.name}
                </span>{' '}
                below:
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={`Type "${community.name}"`}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: 'var(--surface-elevated)',
                  border: deleteConfirmText === community.name ? '1px solid #22c55e' : '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.95rem',
                }}
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', userSelect: 'none' }}>
              <input
                type="checkbox"
                checked={deleteConfirmChecked}
                onChange={(e) => setDeleteConfirmChecked(e.target.checked)}
                style={{ marginTop: '3px', width: '18px', height: '18px', accentColor: '#ef4444' }}
              />
              <span style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                I understand that this action is permanent, and that all data and members for <strong>{community.name}</strong> will be permanently destroyed.
              </span>
            </label>
          </div>
        </BaseModal>
      )}

      {/* Remove Member Confirmation Modal */}
      <ConfirmDialog
        isOpen={Boolean(memberToRemove && community)}
        onClose={() => !isRemovingMember && setMemberToRemove(null)}
        onConfirm={confirmRemoveMember}
        title={memberToRemove ? `Remove ${memberToRemove.name}?` : 'Remove member?'}
        description={`They will lose access to member-only channels and updates in ${community?.name || 'this community'}. You can always welcome them back later if they rejoin.`}
        confirmLabel="Yes, Remove Member"
        cancelLabel="Cancel"
        tone="danger"
        loading={isRemovingMember}
      />

      {/* Cancel Event "Are You Sure?" Confirmation Modal (with 1-Tap Refund All for Paid Events) */}
      {cancelConfirmId && (() => {
        const targetEv = (events || []).find((e) => e.id === cancelConfirmId);
        if (!targetEv) return null;
        const evRsvps = eventRsvps?.[targetEv.id] || [];
        const paidStripeRsvps = evRsvps.filter(
          (r) =>
            (r.paymentStatus === 'paid' || r.payment_status === 'paid') &&
            (r.hasStripeSession ||
              (typeof (r.stripeSessionId || r.stripe_session_id) === 'string' &&
                String(r.stripeSessionId || r.stripe_session_id).startsWith('cs_')))
        );
        const ticketPriceNum = Number(targetEv.ticketPrice ?? targetEv.ticket_price ?? 0);
        const estRefundTotal = paidStripeRsvps.length * ticketPriceNum;
        return (
          <BaseModal
            isOpen={true}
            onClose={() => !isRefundingEvent && setCancelConfirmId(null)}
            size="sm"
            closedby={isRefundingEvent ? 'none' : 'any'}
            preventClose={isRefundingEvent}
            title="Cancel this event?"
            cardStyle={{ border: '1.5px solid rgba(239, 68, 68, 0.4)' }}
            footer={
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                {paidStripeRsvps.length > 0 && (
                  <button
                    type="button"
                    disabled={isRefundingEvent}
                    onClick={() => handleCancelEvent(targetEv.id, { refundPaid: true })}
                    className="btn btn-danger interactive-press"
                    style={{ width: '100%', padding: '11px 16px', minHeight: '44px', borderRadius: '11px', fontSize: '0.88rem', fontWeight: 800, cursor: isRefundingEvent ? 'not-allowed' : 'pointer' }}
                  >
                    {isRefundingEvent
                      ? 'Processing Stripe Refunds...'
                      : `Yes, Cancel & Refund All (${paidStripeRsvps.length} ticket${paidStripeRsvps.length === 1 ? '' : 's'})`}
                  </button>
                )}
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    disabled={isRefundingEvent}
                    onClick={() => handleCancelEvent(targetEv.id, { refundPaid: false })}
                    className={paidStripeRsvps.length > 0 ? 'btn btn-outline interactive-press' : 'btn btn-danger interactive-press'}
                    style={{ flex: 1, padding: '10px 14px', minHeight: '42px', borderRadius: '11px', fontSize: '0.82rem', fontWeight: 700 }}
                  >
                    {paidStripeRsvps.length > 0 ? 'Cancel Without Refunding' : 'Yes, Cancel Event'}
                  </button>
                  <button
                    type="button"
                    autoFocus
                    disabled={isRefundingEvent}
                    onClick={() => setCancelConfirmId(null)}
                    className="btn btn-outline interactive-press"
                    style={{ flex: 1, padding: '10px 14px', minHeight: '42px', borderRadius: '11px', fontSize: '0.82rem', fontWeight: 600, borderColor: 'var(--hairline-border-strong)', color: 'var(--ink-primary)' }}
                  >
                    Keep Event
                  </button>
                </div>
                {paidStripeRsvps.length === 0 && typeof deleteEvent === 'function' && (
                  <button
                    type="button"
                    disabled={isRefundingEvent}
                    onClick={async () => {
                      try {
                        await deleteEvent(targetEv.id);
                        setCancelConfirmId(null);
                        toast.success('Event Deleted Permanently', `"${targetEv.title}" was removed cleanly.`);
                      } catch (err) {
                        toast.error('Delete Failed', err?.message || 'Could not delete this event.');
                      }
                    }}
                    className="btn btn-outline interactive-press"
                    style={{ width: '100%', padding: '9px 14px', borderRadius: '10px', fontSize: '0.78rem', fontWeight: 700, color: '#ef4444', borderColor: 'rgba(239,68,68,0.3)' }}
                  >
                    Permanently Delete Instead (0 Paid Tickets)
                  </button>
                )}
              </div>
            }
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--ink-primary)' }}>{targetEv.title}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: '3px' }}>
                  {targetEv.date}
                  {targetEv.time ? ` at ${targetEv.time}` : ''} · {evRsvps.filter((r) => r.status === 'going' || r.status === 'checked_in').length} going
                </div>
              </div>

              {paidStripeRsvps.length > 0 ? (
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.35)', fontSize: '0.82rem', color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                  <strong>{paidStripeRsvps.length} online paid ticket{paidStripeRsvps.length === 1 ? '' : 's'}</strong> (est. <strong>£{estRefundTotal.toFixed(2)}</strong>) found on Stripe. Choose <strong>Cancel &amp; Refund All</strong> to automatically issue full refunds back to attendees&apos; cards (including platform fee).
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                  This will mark the event as cancelled and remove it from upcoming schedules. This action cannot be undone.
                </p>
              )}
            </div>
          </BaseModal>
        );
      })()}

      {/* Attendee Check-In & Walk-Ins Modal */}
      {rollCallEvent && (
        <RollCallModal
          event={rollCallEvent}
          onClose={() => setRollCallEvent(null)}
        />
      )}

      {/* Event Flyer Generator Modal */}
      {flyerEvent && (
        <EventFlyerGenerator
          event={flyerEvent}
          community={community}
          onClose={() => setFlyerEvent(null)}
          uploadImage={uploadImage}
        />
      )}

      {/* Event Reminder Broadcast Modal */}
      {reminderModalEvent && (
        <EventReminderModal
          event={reminderModalEvent}
          eventRsvps={eventRsvps}
          onClose={() => setReminderModalEvent(null)}
          sendEventReminder={sendEventReminder}
          toast={toast}
        />
      )}

      {/* QR Scanner Modal */}
      {showScanner && (
        <QRScanner 
          onScan={(data) => {
            if (!data || !data.eventId || !data.userId) {
              toast.error('Invalid QR Code', 'This QR code is not a valid More Community ticket.');
              return { status: 'error', title: 'Invalid Ticket', subtitle: 'Not a valid More Community QR ticket' };
            }
            const matchedUser = (users || []).find((u) => u.id === data.userId);
            const displayName = data.userName || matchedUser?.name || 'Member';
            const existing = (eventRsvps?.[data.eventId] || []).find(
              (r) => (r.userId || r.user_id) === data.userId
            );
            const alreadyIn = Boolean(
              existing && (existing.checkedIn || existing.checked_in || existing.status === 'checked_in')
            );
            if (alreadyIn) {
              toast.info('Already Checked In ✓', `${displayName} is already verified.`);
              return { status: 'duplicate', title: displayName, subtitle: 'Already checked in' };
            }
            checkInMember(data.eventId, data.userId, true);
            const isPaid = Boolean(
              existing && (existing.paymentStatus === 'paid' || existing.payment_status === 'paid' || existing.ticketType === 'paid' || existing.ticket_type === 'paid')
            );
            toast.success('Checked in!', `${displayName} has been checked in.`);
            return {
              status: 'success',
              title: displayName,
              subtitle: isPaid ? 'Paid Ticket Verified ✓' : 'Checked In ✓',
            };
          }} 
          onClose={() => setShowScanner(false)} 
        />
      )}

      {/* Network Event Preview Modal */}
      {selectedNetworkEvent && (
        <NetworkEventPreviewModal
          event={selectedNetworkEvent}
          sourceCommunity={communities.find(c => c.id === selectedNetworkEvent.communityId)}
          onClose={() => setSelectedNetworkEvent(null)}
          onCoHost={handleCoHostNetworkEvent}
          isCoHosting={isCoHostingNetworkEvent}
        />
      )}

      {/* Profile Image Modal */}
      {selectedProfileImage && (
        <ProfileImageModal
          isOpen={Boolean(selectedProfileImage)}
          imageUrl={selectedProfileImage.imageUrl}
          name={selectedProfileImage.name}
          subtitle={selectedProfileImage.subtitle}
          onClose={() => setSelectedProfileImage(null)}
        />
      )}

      {/* Discovery Modal */}
      <BaseModal
        isOpen={isDiscoveryModalOpen}
        onClose={() => setIsDiscoveryModalOpen(false)}
        size="lg"
        closedby="any"
        title="Third-Party Discovery"
        subtitle="Search for premium experiences from our partners to offer your community members."
        icon={<Globe size={20} />}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            <select
              value={discoveryProvider}
              onChange={(e) => setDiscoveryProvider(e.target.value)}
              style={{ flex: '1 1 140px', minWidth: '130px', padding: '12px 14px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-primary)', borderRadius: '12px', fontSize: '0.9rem' }}
            >
              <option value="viator">Viator Partner</option>
              <option value="google">Google Places</option>
            </select>
            <input
              type="text"
              placeholder="Search destination (e.g. Tunbridge Wells)"
              value={discoverySearchTerm}
              onChange={(e) => setDiscoverySearchTerm(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSimulateApiSearch()}
              style={{ flex: '2 1 200px', minWidth: '180px', padding: '12px 16px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-primary)', borderRadius: '12px', fontSize: '0.9rem' }}
            />
            <button
              type="button"
              onClick={handleSimulateApiSearch}
              disabled={isDiscovering || !discoverySearchTerm.trim()}
              className="btn btn-primary interactive-press"
              style={{ flex: '1 1 110px', minWidth: '100px', padding: '12px 20px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', opacity: isDiscovering || !discoverySearchTerm.trim() ? 0.7 : 1 }}
            >
              {isDiscovering ? <span className="spinner" style={{ width: '16px', height: '16px', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: 'white', borderRadius: '50%', animation: 'spin 1s linear infinite' }} /> : <Search size={16} />}
              Search
            </button>
          </div>

          {isDiscovering && (
            <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--ink-muted)' }}>
              <div className="spinner" style={{ width: '32px', height: '32px', border: '3px solid var(--hairline-border)', borderTopColor: 'var(--brand-accent)', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 16px' }} />
              Querying {discoveryProvider === 'viator' ? 'Viator Partner API' : 'Google Places API'}...
            </div>
          )}

          {!isDiscovering && discoveryResults && (
            <div>
              <h2 style={{ fontSize: '1rem', color: 'var(--ink-primary)', margin: '0 0 14px' }}>Results ({discoveryResults.length})</h2>
              <div style={{ display: 'grid', gap: '12px' }}>
                {discoveryResults.map((exp) => (
                  <div key={exp.id} style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', padding: '14px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px', alignItems: 'center' }}>
                    <img src={exp.image} alt={exp.title} style={{ width: '90px', height: '90px', objectFit: 'cover', borderRadius: '10px', flexShrink: 0 }} />
                    <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--brand-accent)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>{exp.category} • {exp.source}</div>
                      <h3 style={{ color: 'var(--ink-primary)', margin: '0 0 4px 0', fontSize: '0.95rem', lineHeight: 1.3 }}>{exp.title}</h3>
                      <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginBottom: '8px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{exp.description}</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        <span>{exp.duration}</span>
                        <span>⭐ {exp.rating}</span>
                        <span style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>£{exp.basePrice} base</span>
                      </div>
                    </div>
                    <div style={{ flexShrink: 0, width: '100%', maxWidth: '160px', display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="button" onClick={() => handleImportExperience(exp)} className="btn btn-outline interactive-press" style={{ width: '100%', padding: '8px 14px', borderRadius: '8px', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                        Import
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </BaseModal>

      <LeaderShieldModal
        isOpen={showShieldModal}
        onClose={() => setShowShieldModal(false)}
        community={community}
        leaderUser={user}
        onUpgradeSuccess={(updates) => {
          if (community?.id) {
            updateCommunity(community.id, updates);
          }
        }}
      />

      

      {/* MARKUP MODAL */}
      <BaseModal
        isOpen={Boolean(markupInfoExp)}
        onClose={() => setMarkupInfoExp(null)}
        size="md"
        closedby="any"
        eyebrow="Transparent Financial Breakdown"
        title="How Your Markup Works"
        subtitle={markupInfoExp?.title}
        footer={
          <button
            type="button"
            onClick={() => setMarkupInfoExp(null)}
            className="btn btn-primary interactive-press"
            style={{ width: '100%', padding: '12px', minHeight: '44px', borderRadius: '12px', fontWeight: 700, fontSize: '0.9rem' }}
          >
            Got it, thanks!
          </button>
        }
      >
        {markupInfoExp && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

                    {/* 3-Pillar Breakdown: Option B for Viator/TourRadar vs Option A for Direct Venues */}
                    {(() => {
                      const isAff = isAffiliateExperience(markupInfoExp);
                      const basePrice = markupInfoExp.basePrice || 40;
                      const supplierBase = markupInfoExp.supplierBase || (isAff ? basePrice : Math.round(basePrice / 1.10));
                      const moreMargin = markupInfoExp.moreMargin || Math.max(2, basePrice - supplierBase);
                      const markupPct = markupInfoExp.leaderMarkup ?? 15;
                      const leaderProfit = Math.round((basePrice * markupPct) / 100);
                      const memberFinalPrice = basePrice + leaderProfit;
                      const hostPassFee = markupInfoExp.hostPassFee ?? 15;
                      const econ = getHostPassEconomics({ guidePrice: supplierBase, hostPassMember: hostPassFee, minGroupSize: 6 });

                      if (isAff) {
                        const prov = markupInfoExp.provider || 'Viator';
                        return (
                          <>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                              <div style={{ background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '12px', padding: '14px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--ink-primary)' }}>1. Tour Ticket (~£{supplierBase}.00 on {prov})</div>
                                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#38bdf8' }}>Paid Directly to {prov}</div>
                                </div>
                                <p style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', margin: 0, lineHeight: 1.45 }}>
                                  Once your group hits minimum numbers, members (and you) pay {prov} directly using your community&apos;s tracked affiliate link. {prov} stays merchant of record — zero tour-operator or refund liability for you or More Community.
                                </p>
                              </div>

                              <div style={{ background: 'rgba(235, 87, 56, 0.08)', border: '1px solid rgba(235, 87, 56, 0.25)', borderRadius: '12px', padding: '14px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#F27257' }}>2. Group Host Pass (+£{hostPassFee}.00 via More Stripe)</div>
                                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#34d399' }}>In-App Strip Fund</div>
                                </div>
                                <p style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', margin: 0, lineHeight: 1.45 }}>
                                  Collected in More (refundable if min numbers aren&apos;t met). Pays More&apos;s 10% platform fee, covers your hosting cut, and funds <strong>your own ~£{supplierBase} {prov} ticket</strong> so you never host out of pocket.
                                </p>
                              </div>

                              <div style={{ background: 'rgba(168, 85, 247, 0.08)', border: '1px solid rgba(168, 85, 247, 0.25)', borderRadius: '12px', padding: '14px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#c084fc' }}>3. Tracked Affiliate Attribution</div>
                                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#c084fc' }}>Per-Community Tag</div>
                                </div>
                                <p style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', margin: 0, lineHeight: 1.45 }}>
                                  Your event automatically appends your community campaign sub-ID so {prov} affiliate commission tracks cleanly back to More and your community share.
                                </p>
                              </div>
                            </div>

                            <div style={{ background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '12px', padding: '14px' }}>
                              <div style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.04em', marginBottom: '8px' }}>
                                Example Group Outcome ({econ.minGroupSize} Members @ £{hostPassFee} Host Pass)
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.85rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-secondary)' }}>
                                  <span>Host Pass Pool ({econ.minGroupSize} × £{hostPassFee}):</span>
                                  <span>£{econ.pot}.00</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#c084fc' }}>
                                  <span>More Platform Fee (10% of Host Pass):</span>
                                  <span>-£{econ.platformFee}.00</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#34d399', fontWeight: 700 }}>
                                  <span>Your Net Host Pot (Covers your ~£{supplierBase} spot!):</span>
                                  <span>£{econ.netToHost}.00</span>
                                </div>
                              </div>
                            </div>
                          </>
                        );
                      }

                      return (
                        <>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            {/* 1. Supplier Base */}
                            <div style={{ background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '12px', padding: '14px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--ink-primary)' }}>1. Supplier Wholesale Rate</div>
                                <div style={{ fontSize: '1rem', fontWeight: 800, color: '#38bdf8' }}>£{supplierBase}.00</div>
                              </div>
                              <p style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', margin: 0, lineHeight: 1.45 }}>
                                Goes 100% directly to the licensed experience operator or venue (Viator partner, Hotel du Vin, or local provider). Covers certified facilities, hosts, and equipment.
                              </p>
                            </div>

                            {/* 2. More Platform Margin (10%) */}
                            <div style={{ background: 'rgba(168, 85, 247, 0.08)', border: '1px solid rgba(168, 85, 247, 0.25)', borderRadius: '12px', padding: '14px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#c084fc' }}>2. More Platform Margin (10%)</div>
                                <div style={{ fontSize: '1rem', fontWeight: 800, color: '#c084fc' }}>+£{moreMargin}.00</div>
                              </div>
                              <p style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', margin: 0, lineHeight: 1.45 }}>
                                More adds a 10% platform wholesale markup to the raw supplier rate before displaying it. This covers marketplace curation, booking escrow, API connectivity, and payment processing fees.
                              </p>
                            </div>

                            {/* 3. Leader Markup */}
                            <div style={{ background: 'rgba(235, 87, 56, 0.08)', border: '1px solid rgba(235, 87, 56, 0.25)', borderRadius: '12px', padding: '14px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#F27257' }}>3. Your Community Leader Cut (+{markupPct}%)</div>
                                <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#34d399' }}>
                                  +£{leaderProfit}.00
                                </div>
                              </div>
                              <p style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', margin: 0, lineHeight: 1.45 }}>
                                100% of your added markup goes straight into your Community Club Fund. More does not deduct anything from your leader cut. Payouts transfer to your bank via Stripe Faster Payments.
                              </p>
                            </div>
                          </div>

                          {/* Live Example Calculation */}
                          <div style={{ background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '12px', padding: '14px' }}>
                            <div style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.04em', marginBottom: '8px' }}>
                              Stripe Payment Breakdown (Member Pays £{memberFinalPrice}.00)
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.85rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-secondary)' }}>
                                <span>Supplier Receives:</span>
                                <span>£{supplierBase}.00</span>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#c084fc' }}>
                                <span>More Platform Gross Profit (10%):</span>
                                <span>+£{moreMargin}.00</span>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#34d399' }}>
                                <span>Your Community Fund (+{markupPct}%):</span>
                                <span style={{ fontWeight: 700 }}>+£{leaderProfit}.00</span>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--hairline-border)', paddingTop: '6px', fontWeight: 800, color: 'var(--ink-primary)', fontSize: '0.95rem' }}>
                                <span>Member Ticket Price:</span>
                                <span>£{memberFinalPrice}.00</span>
                              </div>
                            </div>
                          </div>
                        </>
                      );
                    })()}

          </div>
        )}
      </BaseModal>

      {coverCropDraft && (
        <ImageCropModal
          isOpen={true}
          imageSrc={coverCropDraft.src}
          fileName={coverCropDraft.fileName}
          aspectRatio={16 / 9}
          title="Crop & Position Community Cover"
          subtitle="Keep faces or key details inside the dashed safe zone so your cover fits cleanly on both Mobile & Desktop"
          onCancel={() => {
            if (coverCropDraft.revokeOnClose && coverCropDraft.src) URL.revokeObjectURL(coverCropDraft.src);
            setCoverCropDraft(null);
          }}
          onConfirm={handleConfirmCoverCrop}
        />
      )}

      <BaseModal
        isOpen={Boolean(justPublishedEvent)}
        onClose={() => setJustPublishedEvent(null)}
        size="sm"
        closedby="any"
        title={
          justPublishedEvent?.count > 1
            ? `${justPublishedEvent.count} Events Are Live! 🎉`
            : 'Your Event Is Live! 🎉'
        }
        subtitle={
          justPublishedEvent
            ? `${justPublishedEvent.title} · ${justPublishedEvent.date}${justPublishedEvent.time ? ` · ${justPublishedEvent.time}` : ''}`
            : ''
        }
        footer={
          <button
            type="button"
            onClick={() => setJustPublishedEvent(null)}
            className="btn btn-outline interactive-press"
            style={{ width: '100%', padding: '11px', minHeight: '42px', borderRadius: '11px', borderColor: 'var(--hairline-border-strong)', color: 'var(--ink-primary)', fontWeight: 700 }}
          >
            Done
          </button>
        }
      >
        {justPublishedEvent && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
              Share it now while momentum is fresh!
            </p>
            <a
              href={getWhatsAppShareUrl(justPublishedEvent, community?.name, events)}
              target="_blank"
              rel="noopener noreferrer"
              className="interactive-press"
              style={{
                width: '100%',
                padding: '12px 16px',
                minHeight: '44px',
                borderRadius: '12px',
                background: '#16a34a',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '0.88rem',
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxSizing: 'border-box',
              }}
            >
              <Share2 size={16} /> Share to WhatsApp
            </a>

            <button
              type="button"
              onClick={() => {
                const origin = typeof window !== 'undefined' ? window.location.origin : SITE_ORIGIN;
                const url = justPublishedEvent.id
                  ? `${origin}${getEventPath(justPublishedEvent, events)}`
                  : `${origin}/community/${getCommunitySlug(community, communities)}`;
                if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                  navigator.clipboard.writeText(url);
                  toast.success('Event link copied! 🔗', 'Paste it anywhere to invite people.');
                }
              }}
              className="interactive-press"
              style={{
                width: '100%',
                padding: '11px 16px',
                minHeight: '44px',
                borderRadius: '12px',
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border-strong)',
                color: 'var(--ink-primary)',
                fontWeight: 700,
                fontSize: '0.85rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
              }}
            >
              <Copy size={15} /> Copy Event Link
            </button>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  setJustPublishedEvent(null);
                  setActiveTab('social hub');
                }}
                className="interactive-press"
                style={{
                  padding: '10px 12px',
                  minHeight: '42px',
                  borderRadius: '12px',
                  background: 'var(--brand-accent-soft)',
                  border: '1px solid rgba(235, 87, 56, 0.35)',
                  color: 'var(--brand-accent)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Megaphone size={14} /> Notify Group
              </button>
              {justPublishedEvent.id && (
                <button
                  type="button"
                  onClick={() => {
                    const path = getEventPath(justPublishedEvent, events);
                    setJustPublishedEvent(null);
                    router.push(path);
                  }}
                  className="interactive-press"
                  style={{
                    padding: '10px 12px',
                    minHeight: '42px',
                    borderRadius: '12px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <ExternalLink size={14} /> View Event
                </button>
              )}
            </div>
          </div>
        )}
      </BaseModal>

      {showClubQRModal && (
        <ConnectQRModal
          isOpen={showClubQRModal}
          onClose={() => setShowClubQRModal(false)}
          initialMode="community"
          initialCommunityId={community?.id || null}
        />
      )}

      {showGuideHelper && community && (
        <LeaderGuideHelperModal
          isOpen={showGuideHelper}
          onClose={() => setShowGuideHelper(false)}
          initialPrompt={guideHelperPrompt}
          community={community}
          onExecuteAction={executeLeaderGuideAction}
          onOpenFullCoPilot={() => setShowAICoPilot(true)}
        />
      )}

      {/* Mobile Leader More Menu Sheet */}
      {showMobileMoreMenu && community && (
        <BaseModal
          isOpen={showMobileMoreMenu}
          onClose={() => setShowMobileMoreMenu(false)}
          maxWidth="440px"
          title="Leader Menu"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
              {[
                { id: 'event-day', icon: Radio, label: 'Event Day Hub', desc: isLiveToday ? 'LIVE TODAY · Roll Call' : 'Roll Call, QR & ETAs', accent: isLiveToday ? '#10b981' : 'var(--brand-accent)' },
                { id: 'social hub', icon: Megaphone, label: 'Announcements', desc: 'Broadcasts & polls', accent: '#38bdf8' },
                { id: 'monetisation', icon: PoundSterling, label: 'Club Fund', desc: 'Stripe, tickets & perks', accent: '#f59e0b' },
                { id: 'settings', icon: Settings, label: 'Club Settings', desc: 'Profile, emails & handover', accent: 'var(--ink-secondary)', badge: pendingChapterApplications.length },
              ].map((item) => {
                const Icon = item.icon;
                const isAct = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setShowMobileMoreMenu(false);
                    }}
                    className="interactive-press"
                    style={{
                      position: 'relative',
                      padding: '13px 12px',
                      borderRadius: '14px',
                      textAlign: 'left',
                      background: isAct ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                      border: isAct ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      cursor: 'pointer',
                    }}
                  >
                    {item.badge > 0 && (
                      <span style={{ position: 'absolute', top: '8px', right: '8px', minWidth: '18px', height: '18px', borderRadius: '99px', background: 'var(--brand-accent)', color: '#FFFFFF', fontSize: '0.66rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px' }}>
                        {item.badge}
                      </span>
                    )}
                    <Icon size={20} color={item.accent} />
                    <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--ink-primary)', marginTop: '2px' }}>{item.label}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', lineHeight: 1.3 }}>{item.desc}</div>
                  </button>
                );
              })}
            </div>

            {(() => {
              const isLightSheet =
                theme === 'light' ||
                (theme === 'system' &&
                  typeof document !== 'undefined' &&
                  document.documentElement.getAttribute('data-theme') === 'light');
              return (
                <button
                  type="button"
                  onClick={() => setTheme(isLightSheet ? 'dark' : 'light')}
                  className="interactive-press"
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '11px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border)',
                    color: 'var(--ink-secondary)',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    cursor: 'pointer',
                  }}
                >
                  {isLightSheet ? <Moon size={15} /> : <Sun size={15} />}
                  {isLightSheet ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
                </button>
              );
            })()}
          </div>
        </BaseModal>
      )}

      {showAICoPilot && (
        <LeaderAICoPilot
          community={community}
          communityEvents={communityEvents}
          memberCount={memberList.length || community.members || 1}
          verifiedMemberCount={Math.max(
            1,
            memberList.filter((m) =>
              Object.values(eventRsvps || {}).some((rList) =>
                (rList || []).some((r) => (r.userId || r.user_id) === m.userId && r.status === 'going')
              )
            ).length
          )}
          isPro={true}
          onJumpToUpgrade={() => {
            setShowAICoPilot(false);
            setShowShieldModal(true);
          }}
          onClose={() => setShowAICoPilot(false)}
        />
      )}

      {/* In-Place Event Crew & Volunteer Shifts Modal */}
      <BaseModal
        isOpen={Boolean(crewModalEvent)}
        onClose={() => setCrewModalEvent(null)}
        size="lg"
        title={crewModalEvent ? `Event Crew · ${crewModalEvent.title}` : 'Event Crew & Volunteer Shifts'}
        subtitle={
          crewModalEvent
            ? `${crewModalEvent.date || ''}${crewModalEvent.time ? ` · ${crewModalEvent.time}` : ''}`
            : ''
        }
      >
        {crewModalEvent && community && (
          <EventCrewPanel
            community={community}
            event={crewModalEvent}
            isLeader={true}
          />
        )}
      </BaseModal>

      <ConfirmDialog
        isOpen={showPastDateConfirm}
        onClose={() => setShowPastDateConfirm(false)}
        onConfirm={() => {
          setShowPastDateConfirm(false);
          handleCreateEvent({ allowPastDate: true });
        }}
        title="Publish Event in the Past?"
        description="The date you selected has already passed. This event will be archived immediately under Past Events."
        confirmLabel="Publish Anyway"
        cancelLabel="Change Date"
        tone="warning"
      />

      {embeddedConnectModal && community && (
        <StripeConnectEmbeddedModal
          isOpen={true}
          communityId={community.id}
          communityName={community.name}
          initialClientSecret={embeddedConnectModal.clientSecret}
          initialMode={embeddedConnectModal.mode}
          fetchFreshClientSecret={async () => {
            const fresh = await requestStripeConnectSession({ embedded: true, mode: embeddedConnectModal.mode });
            if (!fresh?.clientSecret) throw new Error('Could not refresh Stripe Connect session.');
            return fresh.clientSecret;
          }}
          onClose={() => setEmbeddedConnectModal(null)}
          onExit={async () => {
            const acctId = embeddedConnectModal.accountId;
            setEmbeddedConnectModal(null);
            if (acctId) {
              try {
                const { data: { session } } = await supabase.auth.getSession();
                const statusRes = await fetch(`/api/stripe/connect?accountId=${encodeURIComponent(acctId)}`, {
                  headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
                });
                const statusData = await statusRes.json();
                if (statusData?.connected || statusData?.charges_enabled || statusData?.payouts_enabled) {
                  setStripeConnected(true);
                  toast.success('Payout Account Updated!', 'Your Stripe payout details are saved and connected.');
                  return;
                }
              } catch {}
            }
            toast.info('Payout Setup Saved', 'You can return here anytime to complete or manage your payout details.');
          }}
          onFallbackHosted={async () => {
            const mode = embeddedConnectModal.mode;
            setEmbeddedConnectModal(null);
            try {
              const hosted = await requestStripeConnectSession({ embedded: false, mode });
              if (hosted?.url) window.location.href = hosted.url;
            } catch (err) {
              toast.error('Stripe Connect Failed', err?.message || 'Could not open hosted Stripe setup.');
            }
          }}
        />
      )}

      <style dangerouslySetInnerHTML={{__html: `
        @keyframes spin { to { transform: rotate(360deg); } }
      `}} />
    </div>
  );
}
