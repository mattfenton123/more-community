"use client";
import { supabase } from '../../src/lib/supabaseClient';
import { useState, useRef, useMemo, useEffect } from 'react';
import { AlertCircle, Banknote, Copy, Crop, Printer, ExternalLink, HelpCircle, Users, Calendar, Camera, MessageCircle, MessageSquare, TrendingUp, Search, Plus, MapPin, Image as ImageIcon, CreditCard, ChevronRight, ChevronLeft, Download, Activity, Globe, Heart, Crown, Info, X, Map, Zap, Mail, Trash2, UserCheck, Ban, ChevronDown, ChevronUp, Settings, Megaphone, QrCode, BarChart3, Ticket, ScanLine, UserPlus, DollarSign, PoundSterling, MoreVertical, Clock, Edit3, Check, CheckCircle2, Eye, EyeOff, Shield, Star, Sparkles, BookOpen, ListChecks, Bell, Archive, Mic, MicOff, Wand2, Lightbulb, Car, Share2, Radio, Sun, Moon } from 'lucide-react';
import AppHeader from '../../src/components/AppHeader';
import { useRouter, useSearchParams } from 'next/navigation';
import { isEventUpcoming, isEventPast, isEventToday, parseEventDateTime, getWhatsAppShareUrl } from '../../src/lib/calendar';
import { getEventPath, SITE_ORIGIN } from '../../src/lib/eventLinks';
import { findCommunityByParam, getCommunityPath, getCommunitySlug } from '../../src/lib/communityLinks';
import { isCommunityPendingChapter, isCommunityDeclinedChapter } from '../../src/lib/communityVisibility';
import { useAppContext } from '../../src/context/AppContext';
import { useChat } from '../../src/context/ChatContext';
import { useToast } from '../../src/components/Toast';
import InfoExplainer, { FeatureUnlockModal } from '../../src/components/InfoExplainer';
import LeaderSetupChecklist from '../../src/components/LeaderSetupChecklist';
import dynamic from 'next/dynamic';
import { getProfilePath } from '../../src/lib/profileLinks';

const LeaderGrowthChart = dynamic(() => import('../../src/components/LeaderGrowthChart'), { ssr: false });
const SocialHub = dynamic(() => import('../../src/components/SocialHub'), { ssr: false });
const MemberCRM = dynamic(() => import('../../src/components/MemberCRM'), { ssr: false });
const DigitalTicket = dynamic(() => import('../../src/components/DigitalTicket'), { ssr: false });
const QRScanner = dynamic(() => import('../../src/components/QRScanner'), { ssr: false });
const CommunityOnboardingFlow = dynamic(() => import('../../src/views/CommunityOnboardingFlow'), { ssr: false });
const EventFlyerGenerator = dynamic(() => import('../../src/components/EventFlyerGenerator'), { ssr: false });
const RollCallModal = dynamic(() => import('../../src/components/RollCallModal'), { ssr: false });
const EventDayCommandCenter = dynamic(() => import('../../src/components/EventDayCommandCenter'), { ssr: false });
const LocationPicker = dynamic(() => import('../../src/components/LocationPicker'), { ssr: false });
const CommunityRegionPicker = dynamic(() => import('../../src/components/CommunityRegionPicker'), { ssr: false });
const RecurringSchedulePicker = dynamic(() => import('../../src/components/RecurringSchedulePicker'), { ssr: false });
const EventReminderModal = dynamic(() => import('../../src/components/EventReminderModal'), { ssr: false });
const NetworkEventPreviewModal = dynamic(() => import('../../src/components/NetworkEventPreviewModal'), { ssr: false });
const ProfileImageModal = dynamic(() => import('../../src/components/ProfileImageModal'), { ssr: false });
const LeaderShieldModal = dynamic(() => import('../../src/components/LeaderShieldModal'), { ssr: false });
const SpecialistVaultModal = dynamic(() => import('../../src/components/SpecialistVaultModal'), { ssr: false });
const LeaderAICoPilot = dynamic(() => import('../../src/components/LeaderAICoPilot'), { ssr: false });
const EventStudioModal = dynamic(() => import('../../src/components/EventStudioModal'), { ssr: false });
const LeaderEventsCalendar = dynamic(() => import('../../src/components/LeaderEventsCalendar'), { ssr: false });
const ConnectQRModal = dynamic(() => import('../../src/components/ConnectQRModal'), { ssr: false });
const ImageCropModal = dynamic(() => import('../../src/components/ImageCropModal'), { ssr: false });
const AiCoverGeneratorModal = dynamic(() => import('../../src/components/AiCoverGeneratorModal'), { ssr: false });

import { cleanLocationName, parseLocationCoords, encodeLocationWithCoords, geocodeLocation, normalizeCoords } from '../../src/lib/location';
import { formatEventDate } from '../../src/lib/recurrence';
import { COMMUNITY_TAG_CATEGORIES, ALL_COMMUNITY_TAGS } from '../../src/lib/constants';
import { PREMADE_GUIDELINE_PACKS, QUICK_INSPIRATION_RULES } from '../../src/lib/guidelinesPacks';
import { isAffiliateExperience, getHostPassEconomics } from '../../src/lib/experiencePricing';
import { resolveUserAvatar } from '../../src/lib/avatar';
import {
  StatCard,
  parseDateParts,
  formatDisplayDate,
  daysUntil,
  getEngagementScore,
  CommunitySwitcher,
} from '../../src/components/dashboard/DashboardShared';
import OverviewTab from '../../src/components/dashboard/OverviewTab';
const FinanceTab = dynamic(() => import('../../src/components/dashboard/FinanceTab'), { ssr: false });
const PeopleTab = dynamic(() => import('../../src/components/dashboard/PeopleTab'), { ssr: false });
const EventsTab = dynamic(() => import('../../src/components/dashboard/EventsTab'), { ssr: false });
const SettingsTab = dynamic(() => import('../../src/components/dashboard/SettingsTab'), { ssr: false });

function stripInternalEventTags(rawDesc) {
  return String(rawDesc || '')
    .replace(/\s*\[Host Approval Required\]/g, '')
    .replace(/\s*\[RSVP Question: [^\]]+\]/g, '')
    .replace(/\s*\[WhatsApp: [^\]]+\]/g, '')
    .replace(/\s*\[Venue Perk: [^\]]+\]/g, '')
    .replace(/\s*\[Carpool: disabled\]/g, '')
    .replace(/\s*\[Guests: disabled\]/g, '')
    .replace(/\s*\[ProposedByUid:[^\]]+\]/g, '')
    .trim();
}

export default function LeaderDashboard({ initialCommunityId }) {
  const { user, communities, events, updateCommunity, deleteCommunity, approveChapter, declineChapter, users, communityMemberships, createEvent, createEventsBatch, updateEvent, toggleEventCoHost, respondCoHostInvite, cancelEvent, addEventPhoto, uploadImage, eventRsvps, updateAttendeeStatus, whatsappSettings, setWhatsappSettings, promoteMember, removeMember, respondCommunityJoinRequest, checkInMember, broadcastNotification, sendEventReminder, experiences, setExperiences, isLoading, services = [], updateServiceStatus, theme, setTheme } = useAppContext();
    const { messages } = useChat();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  
  // ─── State ──────────────────────────────────────────────────
  const [isEditing, setIsEditing] = useState(false);
  const [modalType, setModalType] = useState(null);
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
    if (t === 'monetisation' || t === 'monetization' || t === 'finance' || t === 'billing') return 'monetisation';
    if (t === 'settings') return 'settings';
    return 'overview';
  };
  const [activeTab, setActiveTab] = useState(() => normalizeDashboardTab(searchParams?.get('tab')));
  const [networkSearchQuery, setNetworkSearchQuery] = useState('');
  const [markupInfoExp, setMarkupInfoExp] = useState(null);
  const [showSubscriptionInfo, setShowSubscriptionInfo] = useState(false);
  const [showShieldModal, setShowShieldModal] = useState(false);
  const [showClubQRModal, setShowClubQRModal] = useState(false);
  const [showAiCoverModal, setShowAiCoverModal] = useState(false);
  const [justPublishedEvent, setJustPublishedEvent] = useState(null);
  const [coverCropDraft, setCoverCropDraft] = useState(null); // { src, fileName, directSave, revokeOnClose }
  const [eventSaveError, setEventSaveError] = useState('');
  const [openSettingsGroup, setOpenSettingsGroup] = useState('branding'); // 'branding' | 'messaging' | 'access' | 'advanced' | null
  const [specialistModalState, setSpecialistModalState] = useState({ isOpen: false, mode: 'inspect', specialist: null });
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
    if (searchParams?.get('shield') === 'success') {
      toast.success('Leader Pro Active! 🛡️', 'Your Venue Compliance RAMS, Attendee Waivers and 2% Reduced Platform Fee are active.');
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
      setEventStep(0);
    }
  }, [searchParams]);

  useEffect(() => {
    if (initialCommunityId) setActiveCommunityId(initialCommunityId);
  }, [initialCommunityId]);
  
  // ─── Derived Data ─────────────────────────────────────────
  const availableCommunities = user?.isAdmin 
    ? communities 
    : communities.filter(comm => 
        (user?.ledCommunities || []).includes(comm.id) ||
        comm.leader_id === user?.id ||
        comm.creator_id === user?.id ||
        comm.creatorId === user?.id ||
        comm.id === activeCommunityId ||
        (communityMemberships[comm.id] || []).some(m => (m.userId === user?.id || m.user_id === user?.id) && (m.role === 'co-founder' || m.role === 'Leader' || m.role === 'Co-Leader' || m.role === 'Admin'))
      );

  useEffect(() => {
    if (!activeCommunityId && availableCommunities.length > 0) {
      setActiveCommunityId(availableCommunities[0].id);
    }
  }, [availableCommunities, activeCommunityId]);

  const rawCommunityParam = activeCommunityId || availableCommunities[0]?.id || user?.ledCommunities?.[0] || (user?.isAdmin && communities.length > 0 ? communities[0].id : null);
  const community = findCommunityByParam(communities, rawCommunityParam) || findCommunityByParam(availableCommunities, rawCommunityParam);
  const communityIdLed = community?.id || rawCommunityParam;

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

  const isShieldActive = Boolean(
    community?.is_insured || 
    community?.insurance_tier === 'pro'
  );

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
  const [eventStep, setEventStep] = useState(0);
  const [isDiscoveryModalOpen, setIsDiscoveryModalOpen] = useState(false);
  const [discoverySearchTerm, setDiscoverySearchTerm] = useState('');
  const [discoveryProvider, setDiscoveryProvider] = useState('viator');
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveryResults, setDiscoveryResults] = useState(null);
  const [aiPrompt, setAiPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedVibes, setGeneratedVibes] = useState([]);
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
        const { data: { session: curSession } } = await supabase.auth.getSession();
        if (curSession?.access_token) {
          authHeaders['Authorization'] = `Bearer ${curSession.access_token}`;
        }
      } catch (e) {}

      const res = await fetch('/api/ai/generate-event', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          mode: 'expand-description',
          prompt: rawText,
          communityName: community?.name,
          communityLocation: community?.location_name
        })
      });
      const data = await res.json();
      if (data.description) {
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

  const handleSelectChip = (chipPrompt) => {
    setAiPrompt(chipPrompt);
    handleAIGenerateEvent(chipPrompt);
  };

  const handleAppendToDescription = (textToAppend) => {
    setEventForm(prev => {
      const current = prev.description || '';
      const separator = current.trim() ? '\n\n' : '';
      return {
        ...prev,
        description: current.trim() + separator + textToAppend
      };
    });
    toast.success('Section Added', 'Refinement applied to event description.');
  };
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

  const handleConnectStripe = async () => {
    if (!community?.id) return;
    try {
      setIsConnectingStripe(true);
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
        })
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        throw new Error(data.error || 'Failed to generate onboarding URL');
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

  // ─── Member growth data (last 7 weeks) ────────────────────
  const growthData = useMemo(() => {
    const weeks = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - (i * 7));
      weekStart.setHours(0, 0, 0, 0);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 7);
      // Count members who "joined" in this week window (simulate from index)
      const count = Math.max(1, Math.floor(memberList.length * (7 - i) / 7) + (i % 3));
      weeks.push({ count, label: weekStart.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) });
    }
    const max = Math.max(...weeks.map(w => w.count), 1);
    return { weeks, max };
  }, [memberList]);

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
      const descWithPerk = eventForm.venuePerk?.trim()
        ? `${cleanDesc}${cleanDesc ? '\n' : ''}[Venue Perk: ${eventForm.venuePerk.trim()}]`
        : cleanDesc;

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
      setEventStep(0);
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
      collabCommunityIds: event.collabCommunityIds || [],
      autoReminders: event.autoReminders ?? true,
      autoFeedback: event.autoFeedback ?? true,
      requireApproval: Boolean(event.requireApproval || event.require_approval || (event.description && event.description.includes('[Host Approval Required]'))),
      rsvpQuestion: event.rsvpQuestion || (event.description?.match(/\[RSVP Question: ([^\]]+)\]/)?.[1] || ''),
      whatsappGroup: event.whatsappGroup || (event.description?.match(/\[WhatsApp: ([^\]]+)\]/)?.[1] || '') || '',
      venuePerk: event.venuePerk || (event.description?.match(/\[Venue Perk:\s*([^\]]+)\]/i)?.[1] || ''),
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
      collabCommunityIds: event.collabCommunityIds || [],
      autoReminders: event.autoReminders ?? true,
      autoFeedback: event.autoFeedback ?? true,
      requireApproval: Boolean(event.requireApproval || event.require_approval || (event.description && event.description.includes('[Host Approval Required]'))),
      rsvpQuestion: event.rsvpQuestion || (event.description?.match(/\[RSVP Question: ([^\]]+)\]/)?.[1] || ''),
      whatsappGroup: event.whatsappGroup || (event.description?.match(/\[WhatsApp: ([^\]]+)\]/)?.[1] || '') || '',
      venuePerk: event.venuePerk || (event.description?.match(/\[Venue Perk:\s*([^\]]+)\]/i)?.[1] || ''),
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
      const editDescWithPerk = eventForm.venuePerk?.trim()
        ? `${cleanEditDesc}${cleanEditDesc ? '\n' : ''}[Venue Perk: ${eventForm.venuePerk.trim()}]`
        : cleanEditDesc;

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
        const { data: { session: curSession } } = await supabase.auth.getSession();
        if (curSession?.access_token) {
          authHeaders['Authorization'] = `Bearer ${curSession.access_token}`;
        }
      } catch (e) {}

      const res = await fetch('/api/ai/generate-event', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          prompt: promptToUse,
          communityName: community?.name,
          communityLocation: community?.location_name,
          communityTags: community?.tags
        })
      });
      const data = await res.json();
      if (data.event) {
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
        if (Array.isArray(data.event.vibeTags) && data.event.vibeTags.length > 0) {
          setGeneratedVibes(data.event.vibeTags);
        }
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
        toast.error('API Error: ' + result.message);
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

  // ─── Event Wizard Steps ────────────────────────────────────
  const eventSteps = [
    { label: 'Details', icon: Edit3, desc: 'Name & describe your event' },
    { label: 'When & Where', icon: MapPin, desc: 'Set the date, time & location' },
    { label: 'Extras', icon: Settings, desc: 'Capacity, pricing & image' },
    { label: 'Autopilot', icon: Sparkles, desc: 'Automated CRM Triggers' },
  ];

  const canAdvanceStep = () => {
    if (eventStep === 0) return eventForm.title.trim().length > 0;
    if (eventStep === 1) {
      const hasDate = (eventForm.resolvedDates && eventForm.resolvedDates.length > 0) || Boolean(eventForm.date);
      return hasDate && Boolean(eventForm.time) && eventForm.location.trim().length > 0;
    }
    return true;
  };

  const openEventWizard = (editing = false, event = null, prefillDate = null) => {
    setEventStep(0);
    if (editing && event) {
      handleEditEvent(event);
    } else {
      setEditingEventId(null);
      setEventForm(prefillDate ? { ...emptyEventForm, date: prefillDate } : emptyEventForm);
      setImageFile(null);
      setModalType('event');
    }
  };

  const renderEventForm = () => (
    <>
      {/* Step Indicator */}
      <div style={{ display: 'flex', gap: '4px', marginBottom: '8px' }}>
        {eventSteps.map((s, i) => (
          <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px', cursor: 'pointer', opacity: i <= eventStep ? 1 : 0.4 }} onClick={() => { if (i < eventStep || (i === eventStep + 1 && canAdvanceStep())) setEventStep(i); }}>
            <div style={{ height: '3px', borderRadius: '99px', background: i <= eventStep ? 'var(--teal-500)' : 'var(--hairline-border)', transition: 'background 0.3s' }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <s.icon size={12} color={i <= eventStep ? 'var(--teal-400)' : 'var(--slate-600)'} />
              <span style={{ fontSize: '0.7rem', fontWeight: 600, color: i <= eventStep ? 'var(--teal-300)' : 'var(--slate-600)' }}>{s.label}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Step 0: Details */}
      {eventStep === 0 && (() => {
        const isLightUi =
          theme === 'light' ||
          (theme === 'system' &&
            typeof document !== 'undefined' &&
            document.documentElement.getAttribute('data-theme') === 'light');
        return (
        <>
          <div style={{
            background: isLightUi
              ? 'linear-gradient(135deg, rgba(124, 58, 237, 0.08), rgba(168, 85, 247, 0.07), rgba(235, 87, 56, 0.05))'
              : 'linear-gradient(135deg, rgba(99,102,241,0.12), rgba(168,85,247,0.12), rgba(236,72,153,0.08))',
            border: isLightUi ? '1px solid rgba(124, 58, 237, 0.28)' : '1px solid rgba(168,85,247,0.35)',
            borderRadius: '16px',
            padding: '16px',
            marginBottom: '20px',
            boxShadow: isLightUi ? '0 6px 20px -6px rgba(28, 25, 21, 0.08)' : '0 8px 24px -6px rgba(0,0,0,0.3)'
          }}>
            {/* Header with Title and Mode pill */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '1.3rem' }}>⚡</span>
                <div>
                  <div style={{ fontWeight: 700, color: isLightUi ? '#4c1d95' : '#f3e8ff', fontSize: '0.98rem', letterSpacing: '-0.01em', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    Way 1: Draft Full Event with AI
                    <span style={{ fontSize: '0.62rem', padding: '2px 8px', borderRadius: '999px', background: isLightUi ? 'rgba(124, 58, 237, 0.14)' : 'rgba(168,85,247,0.3)', color: isLightUi ? '#5b21b6' : '#e9d5ff', border: isLightUi ? '1px solid rgba(124, 58, 237, 0.35)' : '1px solid rgba(168,85,247,0.5)', textTransform: 'uppercase', fontWeight: 700 }}>
                      Fastest
                    </span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: isLightUi ? '#6d28d9' : '#c4b5fd', marginTop: '2px' }}>
                    Speak or type a rough idea. AI sets up the Title, Date, Time, Location, and Description.
                  </div>
                </div>
              </div>
            </div>

            {/* Active Voice Listening Banner */}
            {isListening && (
              <div style={{
                background: isLightUi ? 'rgba(220, 38, 38, 0.1)' : 'rgba(239,68,68,0.18)',
                border: '1px solid rgba(239,68,68,0.45)',
                borderRadius: '10px',
                padding: '9px 12px',
                marginBottom: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ef4444', display: 'inline-block', boxShadow: '0 0 8px #ef4444' }} />
                  <span style={{ fontSize: '0.82rem', color: isLightUi ? '#b91c1c' : '#fecaca', fontWeight: 600 }}>
                    Listening... Speak naturally. Pauses are safe!
                  </span>
                </div>
                <button
                  type="button"
                  onClick={toggleSpeechRecognition}
                  style={{
                    background: '#ef4444',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '4px 12px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Done Speaking ✓
                </button>
              </div>
            )}

            {/* Multi-paragraph prompt box (spacious on mobile & desktop) */}
            <div style={{ marginBottom: '14px' }}>
              <textarea 
                placeholder={isListening ? "Listening... Speak your event idea freely. Take your time, pauses will not submit." : "Type or speak your event thoughts here (several paragraphs or bullet points welcome!)...\n\ne.g. A Saturday morning creative workshop or social meetup starting at 10am. Open to beginners and regulars alike, with time afterwards for coffee and conversation."} 
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                rows={4}
                style={{
                  width: '100%',
                  padding: '14px 16px',
                  borderRadius: '12px',
                  border: isListening ? '1px solid #ef4444' : '1px solid var(--hairline-border-strong)',
                  background: isListening ? 'rgba(239,68,68,0.08)' : 'var(--surface-card)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.94rem',
                  lineHeight: 1.55,
                  minHeight: '115px',
                  resize: 'vertical',
                  outline: 'none',
                  transition: 'all 0.2s',
                  boxSizing: 'border-box'
                }}
              />

              {/* Action buttons row directly under the box */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {speechSupported && (
                    <button
                      type="button"
                      onClick={toggleSpeechRecognition}
                      style={{
                        background: isListening ? '#ef4444' : 'var(--surface-card)',
                        border: '1px solid ' + (isListening ? '#ef4444' : 'var(--hairline-border-strong)'),
                        borderRadius: '8px',
                        padding: '8px 14px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: 'pointer',
                        color: isListening ? '#ffffff' : (isLightUi ? '#6d28d9' : '#c4b5fd'),
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        transition: 'all 0.2s'
                      }}
                    >
                      {isListening ? <MicOff size={15} /> : <Mic size={15} />}
                      <span>{isListening ? 'Done Speaking ✓' : '🎙️ Speak Idea'}</span>
                    </button>
                  )}
                  {aiPrompt.trim() && (
                    <button
                      type="button"
                      onClick={() => setAiPrompt('')}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--ink-secondary)',
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                        textDecoration: 'underline'
                      }}
                    >
                      Clear text
                    </button>
                  )}
                </div>

                <button 
                  type="button"
                  onClick={() => handleAIGenerateEvent()}
                  disabled={isGenerating || !aiPrompt.trim()}
                  title="Generate all event details from these notes"
                  style={{
                    padding: '10px 22px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #8b5cf6, #d946ef)',
                    border: 'none',
                    color: 'var(--ink-primary)',
                    fontWeight: 600,
                    fontSize: '0.9rem',
                    cursor: isGenerating ? 'wait' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    opacity: (!aiPrompt.trim() && !isGenerating) ? 0.45 : 1,
                    boxShadow: '0 4px 14px rgba(139,92,246,0.35)'
                  }}
                  className="interactive-press"
                >
                  {isGenerating ? (
                    <div className="spinner" style={{ width: '16px', height: '16px', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#ffffff', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                  ) : (
                    <>
                      <Wand2 size={15} />
                      <span>✨ Draft Full Event</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Quick Idea Starter Chips */}
            <div>
              <div style={{ fontSize: '0.72rem', color: '#c4b5fd', fontWeight: 600, marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Lightbulb size={12} color="#fbbf24" /> Instant Idea Starters (1-Tap):
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {AI_IDEA_CHIPS.map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectChip(chip.prompt)}
                    disabled={isGenerating}
                    style={{
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                      borderRadius: '999px',
                      padding: '4px 11px',
                      color: '#e9d5ff',
                      fontSize: '0.75rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      transition: 'all 0.15s'
                    }}
                  >
                    <span>{chip.emoji}</span>
                    <span>{chip.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Generated Vibes & Status feedback banner if draft active */}
            {generatedVibes && generatedVibes.length > 0 && (
              <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--hairline-border)', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                <span style={{ fontSize: '0.72rem', color: '#7C3AED', fontWeight: 600 }}>Detected Vibes:</span>
                {generatedVibes.map((v, i) => (
                  <span key={i} style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '6px', background: 'rgba(242, 114, 87,0.15)', color: '#F79984', border: '1px solid rgba(242, 114, 87,0.3)', fontWeight: 500 }}>
                    {v}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '22px 0 16px 0' }}>
            <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.1)' }} />
            <span style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>
              Way 2: Fill In Manually (or with bullet points)
            </span>
            <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.1)' }} />
          </div>
          <div className="form-group">
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Calendar size={14} color="var(--teal-400)" /> Event Title <span style={{ color: 'var(--rose-400)', fontSize: '0.7rem' }}>*</span></label>
            <input className="form-input" placeholder="e.g. Saturday Morning Coffee & Social" value={eventForm.title} onChange={e => setEventForm({...eventForm, title: e.target.value})} autoFocus style={{ fontSize: '1.05rem', padding: '14px 16px' }} />
          </div>
          <div className="form-group">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
              <div>
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                  <MessageCircle size={14} color="var(--ink-secondary)" /> Description & Meeting Details
                </label>
                <div style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                  Drop rough notes or speak aloud, then tap <strong>Expand Bullets with AI</strong>.
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {speechSupported && (
                  <button
                    type="button"
                    onClick={handleToggleDictateDescription}
                    title={isDictatingDescription ? "Stop dictation" : "Dictate your description or bullet points"}
                    style={{
                      background: isDictatingDescription ? '#ef4444' : 'var(--surface-elevated)',
                      border: '1px solid ' + (isDictatingDescription ? '#ef4444' : 'var(--hairline-border-strong)'),
                      borderRadius: '999px',
                      padding: '3px 9px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      cursor: 'pointer',
                      color: isDictatingDescription ? '#ffffff' : (isLightUi ? '#6d28d9' : '#c4b5fd'),
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      transition: 'all 0.2s'
                    }}
                  >
                    {isDictatingDescription ? <MicOff size={12} /> : <Mic size={12} />}
                    <span>{isDictatingDescription ? 'Listening...' : 'Dictate'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExpandDescriptionWithAI}
                  disabled={isExpandingDescription || !(eventForm.description || '').trim()}
                  title="Turn rough notes or bullet points into an engaging, structured community description"
                  style={{
                    background: isLightUi
                      ? 'linear-gradient(135deg, rgba(124, 58, 237, 0.14), rgba(192, 38, 211, 0.14))'
                      : 'linear-gradient(135deg, rgba(139,92,246,0.3), rgba(217,70,239,0.3))',
                    border: isLightUi ? '1px solid rgba(124, 58, 237, 0.4)' : '1px solid rgba(168,85,247,0.5)',
                    borderRadius: '999px',
                    padding: '3px 11px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    cursor: isExpandingDescription ? 'wait' : 'pointer',
                    color: isLightUi ? '#5b21b6' : '#f3e8ff',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    opacity: !(eventForm.description || '').trim() && !isExpandingDescription ? 0.5 : 1,
                    transition: 'all 0.2s'
                  }}
                  className="interactive-press"
                >
                  {isExpandingDescription ? (
                    <div className="spinner" style={{ width: '12px', height: '12px', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: isLightUi ? '#5b21b6' : '#ffffff', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                  ) : (
                    <Sparkles size={12} color={isLightUi ? '#7c3aed' : '#d8b4fe'} />
                  )}
                  <span>{isExpandingDescription ? 'Expanding...' : '✨ Expand Bullets with AI'}</span>
                </button>
              </div>
            </div>
            {/* Active Description Dictating Banner if listening */}
            {isDictatingDescription && (
              <div style={{
                background: isLightUi ? 'rgba(220, 38, 38, 0.1)' : 'rgba(239,68,68,0.18)',
                border: '1px solid rgba(239,68,68,0.45)',
                borderRadius: '8px',
                padding: '8px 12px',
                marginBottom: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ef4444', display: 'inline-block', boxShadow: '0 0 6px #ef4444' }} />
                  <span style={{ fontSize: '0.78rem', color: isLightUi ? '#b91c1c' : '#fecaca', fontWeight: 600 }}>
                    Recording notes... Each phrase becomes a bullet point. Pauses are safe!
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleToggleDictateDescription}
                  style={{
                    background: '#ef4444',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '5px',
                    padding: '3px 10px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Done ✓
                </button>
              </div>
            )}

            <textarea 
              className="form-input" 
              placeholder="Type rough bullets or speak aloud:&#10;• 10am meet at North Gate&#10;• 5k flat park loop, gentle pace&#10;• Dogs welcome on leads&#10;• Coffee after at the boathouse cafe&#10;&#10;Then tap '✨ Expand Bullets with AI' above to polish!" 
              value={eventForm.description} 
              onChange={e => setEventForm({...eventForm, description: e.target.value})} 
              rows={7} 
              style={{ minHeight: '140px', lineHeight: 1.55 }} 
            />

            {/* Quick Polish Actions */}
            <div style={{ marginTop: '8px' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span>✨ 1-Tap Copy Polish:</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => handleAppendToDescription('☕ Post-Event Coffee:\nWe will wrap up at a local indie cafe for warm drinks, pastries, and relaxed conversations. Everyone is welcome!')}
                  style={{ fontSize: '0.74rem', padding: '4px 10px', borderRadius: '6px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-secondary)', cursor: 'pointer' }}
                >
                  ☕ Add Coffee Stop
                </button>
                <button
                  type="button"
                  onClick={() => handleAppendToDescription('🐾 Dog Friendly:\nFriendly dogs on leads are very welcome on this route! Please bring waste bags and water for your four-legged companion.')}
                  style={{ fontSize: '0.74rem', padding: '4px 10px', borderRadius: '6px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-secondary)', cursor: 'pointer' }}
                >
                  🐾 Make Dog Friendly
                </button>
                <button
                  type="button"
                  onClick={() => handleAppendToDescription('🎒 What to Bring:\n• Comfortable clothes for the session\n• Reusable water bottle\n• Anything else noted in the event details')}
                  style={{ fontSize: '0.74rem', padding: '4px 10px', borderRadius: '6px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-secondary)', cursor: 'pointer' }}
                >
                  🎒 Add Kit Checklist
                </button>
                <button
                  type="button"
                  onClick={() => handleAppendToDescription('🥾 Route Accessibility:\nThis is a step-free, mostly flat route on paved park paths, ideal for all paces, strollers, and beginners.')}
                  style={{ fontSize: '0.74rem', padding: '4px 10px', borderRadius: '6px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-secondary)', cursor: 'pointer' }}
                >
                  🥾 Gentle / Step-Free Note
                </button>
              </div>
            </div>
          </div>
        </>
        );
      })()}

      {/* Step 1: When & Where */}
      {eventStep === 1 && (
        <>
          <div style={{ background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.22)', borderRadius: '12px', padding: '14px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <MapPin size={16} color="#3b82f6" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>Pick a single date, repeating schedule, or variety of dates.</span>
          </div>

          <RecurringSchedulePicker
            initialDate={eventForm.date}
            initialTime={eventForm.time}
            isEditing={Boolean(editingEventId)}
            onChange={(scheduleData) => {
              setEventForm(prev => ({
                ...prev,
                date: scheduleData.date,
                time: scheduleData.time,
                scheduleMode: scheduleData.scheduleMode,
                resolvedDates: scheduleData.resolvedDates,
                recurrenceSummary: scheduleData.recurrenceSummary
              }));
            }}
          />

          <div className="form-group" style={{ marginTop: '14px' }}>
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <MapPin size={14} color="#3b82f6" /> Location <span style={{ color: 'var(--rose-400)', fontSize: '0.7rem' }}>*</span>
            </label>
            <LocationPicker 
              key={editingEventId || (modalType === 'event' ? 'create-event' : modalType || 'loc')}
              locationName={eventForm.location} 
              setLocationName={(loc) => setEventForm(prev => ({...prev, location: loc}))} 
              coords={eventForm.coords}
              onCoordsChange={(coords) => setEventForm(prev => ({...prev, coords}))}
            />
          </div>
        </>
      )}

      {/* Step 2: Extras */}
      {eventStep === 2 && (
        <>
          <div style={{ background: 'rgba(245,158,11,0.05)', border: '1px solid rgba(245,158,11,0.15)', borderRadius: '12px', padding: '14px', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Zap size={16} color="#f59e0b" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: '0.8rem', color: '#B45309', lineHeight: 1.4 }}>These are optional  -  you can always edit them later.</span>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Users size={14} color="#f59e0b" /> Max Capacity</label>
              <input type="number" className="form-input" placeholder="Unlimited" value={eventForm.maxCapacity} onChange={e => setEventForm({...eventForm, maxCapacity: e.target.value})} min="1" style={{ padding: '14px 16px' }} />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><CreditCard size={14} color="#f59e0b" /> Ticket Price (£)</label>
              <input type="number" className="form-input" placeholder="0 = Free" value={eventForm.ticketPrice} onChange={e => setEventForm({...eventForm, ticketPrice: e.target.value})} min="0" step="0.50" style={{ padding: '14px 16px' }} />
            </div>
          </div>

          {/* Cash on Arrival & Payout Bank Controls */}
          {parseFloat(eventForm.ticketPrice) > 0 && (
            <div style={{ marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {/* Allow Cash Checkbox */}
              <label 
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  cursor: 'pointer'
                }}
              >
                <input
                  type="checkbox"
                  checked={eventForm.allowCash || false}
                  onChange={e => setEventForm({ ...eventForm, allowCash: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--teal-500)', cursor: 'pointer' }}
                />
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Banknote size={16} color="#fbbf24" /> Allow Pay in Cash at Venue (£{eventForm.ticketPrice})
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                    Members can reserve a spot and hand you cash directly on arrival.
                  </div>
                </div>
              </label>

              {/* Allow +1 Guest Pass Checkbox */}
              <label 
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  cursor: 'pointer'
                }}
              >
                <input
                  type="checkbox"
                  checked={eventForm.allowGuests ?? true}
                  onChange={e => setEventForm({ ...eventForm, allowGuests: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--teal-500)', cursor: 'pointer' }}
                />
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Users size={16} color="var(--teal-400)" /> Allow Attendees to Bring a +1 / Named Guest
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                    Members can reserve an extra spot for a friend without requiring them to sign up.
                  </div>
                </div>
              </label>

              {/* Community Carpool & Lift Sharing Toggle */}
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  cursor: 'pointer'
                }}
              >
                <input
                  type="checkbox"
                  checked={eventForm.allowCarpool ?? true}
                  onChange={e => setEventForm({ ...eventForm, allowCarpool: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--teal-500)', cursor: 'pointer' }}
                />
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Car size={16} color="var(--teal-400)" /> Community Carpool & Lift Sharing
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                    Allow attendees to offer spare seats and coordinate lifts on this event page.
                  </div>
                </div>
              </label>

              {/* Payout Account Status Banner */}
              <div style={{
                padding: '14px 16px',
                borderRadius: '14px',
                background: stripeConnected ? 'rgba(235, 87, 56, 0.08)' : (eventForm.allowCash ? 'rgba(245, 158, 11, 0.08)' : 'rgba(239, 68, 68, 0.1)'),
                border: stripeConnected ? '1px solid rgba(242, 114, 87, 0.3)' : (eventForm.allowCash ? '1px solid rgba(245, 158, 11, 0.25)' : '1px solid rgba(239, 68, 68, 0.3)'),
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                  <CreditCard size={18} color={stripeConnected ? 'var(--teal-400)' : (eventForm.allowCash ? '#fbbf24' : '#f87171')} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: stripeConnected ? 'var(--teal-200)' : (eventForm.allowCash ? '#fef08a' : '#fca5a5') }}>
                      {stripeConnected 
                        ? '✓ Payout Account Active (Faster Payments)' 
                        : (eventForm.allowCash ? 'Cash on Arrival Enabled' : 'Register a Payout Account to Sell Tickets Online')}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '2px', lineHeight: 1.4 }}>
                      {stripeConnected 
                        ? 'Ticket revenue transfers automatically to your registered UK bank account via Faster Payments within 24-48 hours after your event takes place.' 
                        : (eventForm.allowCash 
                            ? 'You can collect cash in person at the meetup. To also accept online card payments, register a payout account.' 
                            : `To charge £${eventForm.ticketPrice} online, register your UK bank account so ticket sales transfer to you directly.`)}
                    </div>
                  </div>
                </div>

                {!stripeConnected && (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={handleConnectStripe}
                      className="btn btn-primary interactive-press"
                      style={{ padding: '8px 14px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 700 }}
                    >
                      Register Payout Account
                    </button>
                    {!eventForm.allowCash && (
                      <button
                        type="button"
                        onClick={() => setEventForm({ ...eventForm, allowCash: true })}
                        className="btn btn-outline interactive-press"
                        style={{ padding: '8px 14px', borderRadius: '10px', fontSize: '0.82rem' }}
                      >
                        Allow Cash on Arrival
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="form-group">
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><ImageIcon size={14} color="#f59e0b" /> Cover Image</label>
            {eventForm.image && !imageFile && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px', padding: '8px', borderRadius: '10px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                <img src={eventForm.image} alt="Current cover" style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0 }} />
                <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', flex: 1 }}>Existing cover image will be kept unless you choose a new one.</div>
              </div>
            )}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input type="file" accept="image/*" ref={fileInputRef} onChange={e => setImageFile(e.target.files[0])} style={{ display: 'none' }} />
              <button type="button" onClick={() => fileInputRef.current?.click()} className="btn btn-outline interactive-press" style={{ flex: 1, minWidth: '150px', display: 'flex', alignItems: 'center', gap: '8px', padding: '12px', justifyContent: 'center', borderStyle: 'dashed', borderRadius: '12px' }}>
                <ImageIcon size={17} /> {imageFile ? imageFile.name : (eventForm.image ? 'Replace Image' : 'Upload Image')}
              </button>
              <button
                type="button"
                onClick={() => setShowAiCoverModal(true)}
                className="btn btn-primary interactive-press"
                style={{ flex: 1, minWidth: '150px', display: 'flex', alignItems: 'center', gap: '7px', padding: '12px', justifyContent: 'center', borderRadius: '12px', fontWeight: 800, color: '#FFFFFF' }}
              >
                <Sparkles size={16} /> Create Cover with AI
              </button>
            </div>
          </div>

          {/* Partner Community Co-Hosting & Cross-Promotion */}
          <div className="form-group" style={{ marginTop: '16px' }}>
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Users size={14} color="var(--teal-400)" /> Community Co-Hosting & Cross-Promotion
              </span>
              <span style={{ fontSize: '0.68rem', color: 'var(--teal-400)', fontWeight: 600 }}>Optional</span>
            </label>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginBottom: '10px', lineHeight: 1.4 }}>
              Select partner communities in Tunbridge Wells to co-host. This cross-promotes the event to their members and displays joint host branding.
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {communities
                .filter(c => c.id !== (community?.id || activeCommunityId))
                .map(partner => {
                  const isSelected = (eventForm.collabCommunityIds || []).includes(partner.id);
                  return (
                    <button
                      key={partner.id}
                      type="button"
                      onClick={() => {
                        const current = eventForm.collabCommunityIds || [];
                        const updated = isSelected 
                          ? current.filter(id => id !== partner.id)
                          : [...current, partner.id];
                        setEventForm({ ...eventForm, collabCommunityIds: updated });
                      }}
                      className="interactive-press"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '8px 12px',
                        borderRadius: '12px',
                        cursor: 'pointer',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        background: isSelected ? 'rgba(235, 87, 56,0.18)' : 'rgba(255,255,255,0.03)',
                        border: isSelected ? '1px solid var(--teal-400)' : '1px solid rgba(255,255,255,0.08)',
                        color: isSelected ? 'var(--teal-300)' : 'var(--ink-secondary)',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      {partner.image ? (
                        <img src={partner.image} alt="" style={{ width: '18px', height: '18px', borderRadius: '50%', objectFit: 'cover' }} />
                      ) : (
                        <div style={{ width: '18px', height: '18px', borderRadius: '50%', background: 'rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem' }}>
                          🤝
                        </div>
                      )}
                      <span>{partner.name}</span>
                      {isSelected && <Check size={13} color="var(--teal-400)" />}
                    </button>
                  );
                })}
            </div>
            {eventForm.collabCommunityIds?.length > 0 && (
              <div style={{ fontSize: '0.72rem', color: '#15803D', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Check size={12} /> {eventForm.collabCommunityIds.length} partner {eventForm.collabCommunityIds.length === 1 ? 'community' : 'communities'} selected for cross-promotion
              </div>
            )}
          </div>
          {/* Preview card */}
          {eventForm.title && (
            <div style={{ marginTop: '4px', padding: '16px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.65rem', fontWeight: 600, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Preview</span>
                {eventForm.resolvedDates && eventForm.resolvedDates.length > 1 && (
                  <span style={{ fontSize: '0.72rem', color: 'var(--teal-300)', background: 'rgba(235, 87, 56,0.15)', padding: '2px 8px', borderRadius: '99px', fontWeight: 600 }}>
                    🔁 {eventForm.recurrenceSummary || `${eventForm.resolvedDates.length} sessions`}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <div style={{ width: '44px', height: '48px', background: 'rgba(235, 87, 56,0.1)', borderRadius: '10px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--ink-primary)', lineHeight: 1 }}>{eventForm.date ? new Date(eventForm.date + 'T00:00:00').getDate() : ' - '}</div>
                  <div style={{ fontSize: '0.6rem', color: 'var(--teal-400)', fontWeight: 600, textTransform: 'uppercase' }}>{eventForm.date ? new Date(eventForm.date + 'T00:00:00').toLocaleDateString('en-GB', { month: 'short' }) : ''}</div>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.95rem', marginBottom: '2px' }}>{eventForm.title}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {eventForm.time && <span>🕐 {eventForm.time}</span>}
                    {eventForm.location && <span>📍 {cleanLocationName(eventForm.location)}</span>}
                    {eventForm.ticketPrice && parseFloat(eventForm.ticketPrice) > 0 ? <span>💷 £{eventForm.ticketPrice}</span> : <span>🎟️ Free</span>}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Step 3: Autopilot Triggers */}
      {eventStep === 3 && (
        <>
          <div style={{ background: 'rgba(235, 87, 56,0.05)', border: '1px solid rgba(235, 87, 56,0.15)', borderRadius: '12px', padding: '14px', marginBottom: '16px', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
            <Sparkles size={20} color="var(--teal-400)" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <div style={{ fontWeight: 600, color: 'var(--teal-400)', fontSize: '0.9rem', marginBottom: '4px' }}>AI-Configured Triggers</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                Based on your event details, the AI has pre-configured these automated CRM triggers. You can toggle them off if you prefer to manage communications manually.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div 
              className="interactive-press"
              onClick={() => setEventForm({...eventForm, autoReminders: !eventForm.autoReminders})}
              style={{ padding: '16px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', background: 'rgba(59,130,246,0.1)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <MessageCircle size={18} color="#3b82f6" />
                </div>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.9rem' }}>24h Event Reminder</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>Auto-message attendees 1 day before</div>
                </div>
              </div>
              <div style={{ width: '44px', height: '24px', background: eventForm.autoReminders ? 'var(--teal-500)' : 'rgba(255,255,255,0.1)', borderRadius: '12px', position: 'relative', transition: 'all 0.3s' }}>
                <div style={{ position: 'absolute', width: '20px', height: '20px', background: 'white', borderRadius: '50%', top: '2px', left: eventForm.autoReminders ? '22px' : '2px', transition: 'all 0.3s' }} />
              </div>
            </div>

            <div 
              className="interactive-press"
              onClick={() => setEventForm({...eventForm, autoFeedback: !eventForm.autoFeedback})}
              style={{ padding: '16px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', background: 'rgba(245,158,11,0.1)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Star size={18} color="#f59e0b" />
                </div>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.9rem' }}>Post-Event Feedback</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>Request a 5-star review 2h after event ends</div>
                </div>
              </div>
              <div style={{ width: '44px', height: '24px', background: eventForm.autoFeedback ? 'var(--teal-500)' : 'rgba(255,255,255,0.1)', borderRadius: '12px', position: 'relative', transition: 'all 0.3s' }}>
                <div style={{ position: 'absolute', width: '20px', height: '20px', background: 'white', borderRadius: '50%', top: '2px', left: eventForm.autoFeedback ? '22px' : '2px', transition: 'all 0.3s' }} />
              </div>
            </div>

            {/* Lu.ma Host Approval Mode */}
            <div 
              className="interactive-press"
              onClick={() => setEventForm({...eventForm, requireApproval: !eventForm.requireApproval})}
              style={{ padding: '16px', background: eventForm.requireApproval ? 'rgba(235, 87, 56,0.06)' : 'rgba(255,255,255,0.02)', border: eventForm.requireApproval ? '1px solid rgba(235, 87, 56,0.3)' : '1px solid rgba(255,255,255,0.05)', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', background: 'rgba(235, 87, 56,0.1)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Shield size={18} color="var(--teal-400)" />
                </div>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    Require Host Approval
                    <span style={{ fontSize: '0.68rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(235, 87, 56,0.2)', color: 'var(--teal-300)', fontWeight: 700 }}>LU.MA STYLE</span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>Shield exact meeting pin & coordinates until you approve each request</div>
                </div>
              </div>
              <div style={{ width: '44px', height: '24px', background: eventForm.requireApproval ? 'var(--teal-500)' : 'rgba(255,255,255,0.1)', borderRadius: '12px', position: 'relative', transition: 'all 0.3s' }}>
                <div style={{ position: 'absolute', width: '20px', height: '20px', background: 'white', borderRadius: '50%', top: '2px', left: eventForm.requireApproval ? '22px' : '2px', transition: 'all 0.3s' }} />
              </div>
            </div>

            {/* Lu.ma RSVP Micro-Question */}
            <div style={{ padding: '16px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <div style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <HelpCircle size={16} color="var(--teal-400)" /> Custom RSVP Question
                  <span style={{ fontSize: '0.68rem', padding: '1px 6px', borderRadius: '4px', background: 'var(--surface-elevated)', color: 'var(--ink-secondary)' }}>OPTIONAL</span>
                </div>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', marginBottom: '10px' }}>
                Ask attendees 1 question before they RSVP (answers appear on your door list)
              </div>
              <input
                type="text"
                placeholder="e.g. Any injuries or dietary needs? Bringing a dog?..."
                value={eventForm.rsvpQuestion || ''}
                onChange={e => setEventForm({ ...eventForm, rsvpQuestion: e.target.value })}
                style={{
                  width: '100%', padding: '10px 14px', borderRadius: '10px',
                  background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)', fontSize: '0.88rem', outline: 'none'
                }}
              />
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                {[
                  'Any dietary requirements?',
                  'Are you bringing a dog?',
                  'First time joining an event?',
                  'Pacing / distance preference?'
                ].map(q => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setEventForm({ ...eventForm, rsvpQuestion: q })}
                    style={{
                      padding: '3px 8px', borderRadius: '99px',
                      background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)',
                      color: 'var(--ink-secondary)', fontSize: '0.7rem', cursor: 'pointer'
                    }}
                  >
                    + {q}
                  </button>
                ))}
              </div>
            </div>

            {/* Private WhatsApp Carpool & Group Link */}
            <div style={{ padding: '16px', background: 'rgba(37,211,102,0.04)', border: '1px solid rgba(37,211,102,0.2)', borderRadius: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <div style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <MessageCircle size={16} color="#25D366" /> Private WhatsApp Carpool & Event Chat
                  <span style={{ fontSize: '0.68rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(37,211,102,0.15)', color: '#4ade80', fontWeight: 700 }}>AUTO-INVITE</span>
                </div>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', marginBottom: '10px' }}>
                Paste a WhatsApp invite link (e.g. chat.whatsapp.com/...). Auto-revealed on RSVP confirmation for carpools & event coordination.
              </div>
              <input
                type="text"
                placeholder="https://chat.whatsapp.com/..."
                value={eventForm.whatsappGroup || ''}
                onChange={e => setEventForm({ ...eventForm, whatsappGroup: e.target.value })}
                style={{
                  width: '100%', padding: '10px 14px', borderRadius: '10px',
                  background: 'var(--surface-elevated)', border: '1px solid rgba(37,211,102,0.25)',
                  color: 'var(--ink-primary)', fontSize: '0.88rem', outline: 'none'
                }}
              />
              {community?.whatsapp_group && !eventForm.whatsappGroup && (
                <div style={{ marginTop: '8px', fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                  Default: Will use community WhatsApp group <span style={{ color: '#4ade80', fontWeight: 600 }}>({community.whatsapp_group})</span>
                </div>
              )}
            </div>

            <button 
              type="button"
              role="switch"
              aria-checked={eventForm.requireWaiver !== false}
              className="interactive-press"
              onClick={() => setEventForm({...eventForm, requireWaiver: eventForm.requireWaiver === false ? true : false})}
              style={{ width: '100%', textAlign: 'left', padding: '16px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', background: 'var(--brand-accent-soft)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Shield size={18} color="var(--brand-accent)" />
                </div>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.9rem' }}>Attendee Safety & Liability Waiver</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>Require member safety declaration on RSVP</div>
                </div>
              </div>
              <div style={{ width: '44px', height: '24px', background: eventForm.requireWaiver !== false ? 'var(--brand-accent)' : 'var(--slate-700)', borderRadius: '12px', position: 'relative', transition: 'all 0.3s', flexShrink: 0 }}>
                <div style={{ position: 'absolute', width: '20px', height: '20px', background: '#FFFFFF', borderRadius: '50%', top: '2px', left: eventForm.requireWaiver !== false ? '22px' : '2px', transition: 'all 0.3s' }} />
              </div>
            </button>
          </div>
        </>
      )}

      {/* Spacer for bottom docked footer */}
      <div style={{ height: '24px' }} />
    </>
  );

  // ═══════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════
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
          </div>
          <div style={{ flex: 1 }}>
            {[
              { id: 'overview', icon: Activity, label: 'Overview' },
              {
                id: 'event-day',
                icon: Radio,
                label: 'Event Day',
                isLiveToday: communityEvents.some((e) => e.status !== 'cancelled' && e.status !== 'proposed' && isEventToday(e)),
              },
              { id: 'events', icon: Calendar, label: 'Events', badge: pendingProposedEvents.length + pendingCoHostSignoffs.length + (stats.pendingJoinRequestsCount || 0) },
              { id: 'people', icon: Users, label: 'People', badge: pendingJoinRequests.length },
              { id: 'social hub', icon: Megaphone, label: 'Announcements' },
              { id: 'monetisation', icon: PoundSterling, label: 'Finance' },
              { id: 'settings', icon: Settings, label: 'Settings', badge: pendingChapterApplications.length }
            ].map(tab => (
              <button 
                key={tab.id} 
                onClick={() => {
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
                ) : null}
              </button>
            ))}
          </div>
          <div style={{ paddingTop: '14px', marginTop: '14px', borderTop: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setShowAICoPilot(true)}
              className="btn btn-primary interactive-press"
              style={{
                width: '100%',
                padding: '11px 14px',
                borderRadius: '12px',
                fontSize: '0.82rem',
                fontWeight: 700,
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
              }}
            >
              <Sparkles size={15} /> AI Assistant
            </button>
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
              title="Dashboard" 
              showBack={true} 
              onBack={() => community?.id ? router.push(`/community/${getCommunitySlug(community, communities)}`) : router.back()} 
            />
            <div style={{ padding: '4px 20px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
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
                  onClick={() => setShowAICoPilot(true)}
                  className="btn btn-primary interactive-press"
                  style={{ padding: '6px 11px', borderRadius: '8px', fontSize: '0.74rem', fontWeight: 700, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <Sparkles size={13} /> AI
                </button>
                {user?.isAdmin && (
                  <button 
                    onClick={() => router.push('/admin')} 
                    className="btn btn-outline interactive-press"
                    style={{ padding: '6px 10px', borderRadius: '8px', fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '4px', borderColor: '#2563eb', color: '#2563eb' }}
                  >
                    <Shield size={12} /> Admin
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="dashboard-content-scroll">
          {/* Tab Navigation (Mobile) - Event Day Banner + Clean 3x2 Grid */}
          <div className="mobile-only" style={{ padding: '0 20px', marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {(() => {
              const isLiveToday = communityEvents.some((e) => e.status !== 'cancelled' && e.status !== 'proposed' && isEventToday(e));
              const isEventDayActive = activeTab === 'event-day';
              return (
                <button
                  type="button"
                  onClick={() => setActiveTab('event-day')}
                  className="interactive-press"
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '14px',
                    border: isEventDayActive
                      ? '1.5px solid var(--brand-accent)'
                      : isLiveToday
                        ? '1.5px solid rgba(16, 185, 129, 0.45)'
                        : '1px solid var(--hairline-border)',
                    background: isEventDayActive
                      ? 'var(--brand-accent-soft)'
                      : isLiveToday
                        ? 'rgba(16, 185, 129, 0.1)'
                        : 'var(--surface-card)',
                    color: isEventDayActive
                      ? 'var(--brand-accent)'
                      : isLiveToday
                        ? '#10b981'
                        : 'var(--ink-primary)',
                    fontWeight: 800,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                    <Radio size={16} color={isLiveToday ? '#10b981' : 'var(--brand-accent)'} />
                    <span>Event Day Hub</span>
                  </span>
                  <span
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: isLiveToday ? '#10b981' : 'var(--surface-elevated)',
                      color: isLiveToday ? '#FFFFFF' : 'var(--ink-muted)',
                    }}
                  >
                    {isLiveToday ? 'LIVE TODAY' : 'Check-In & ETAs'}
                  </span>
                </button>
              );
            })()}
            <div style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(3, 1fr)', 
              gap: '6px', 
              background: 'var(--surface-card)', 
              border: '1px solid var(--hairline-border)', 
              borderRadius: '16px', 
              padding: '6px' 
            }}>
              {[
                { id: 'overview', icon: Activity, label: 'Overview' },
                { id: 'events', icon: Calendar, label: 'Events', badge: pendingProposedEvents.length + pendingCoHostSignoffs.length + (stats.pendingJoinRequestsCount || 0) },
                { id: 'people', icon: Users, label: 'People', badge: pendingJoinRequests.length },
                { id: 'social hub', icon: Megaphone, label: 'Announcements' },
                { id: 'monetisation', icon: PoundSterling, label: 'Finance' },
                { id: 'settings', icon: Settings, label: 'Settings', badge: pendingChapterApplications.length }
              ].map(tab => {
                const isActive = activeTab === tab.id;
                const Icon = tab.icon;
                return (
                  <button 
                    key={tab.id} 
                    onClick={() => {
                      setActiveTab(tab.id);
                      if (tab.id === 'events') setEventsSubTab('my-events');
                    }}
                    className="interactive-press"
                    style={{
                      position: 'relative',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '4px',
                      padding: '9px 4px',
                      borderRadius: '10px',
                      border: isActive ? '1px solid rgba(235, 87, 56,0.32)' : '1px solid transparent',
                      background: isActive ? 'var(--brand-accent-soft)' : 'transparent',
                      color: isActive ? 'var(--teal-300)' : 'var(--ink-secondary)',
                      fontWeight: isActive ? 700 : 500,
                      fontSize: '0.74rem',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {tab.badge > 0 && (
                      <span style={{ position: 'absolute', top: '4px', right: '8px', minWidth: '16px', height: '16px', borderRadius: '99px', background: 'var(--brand-accent)', color: '#FFFFFF', fontSize: '0.62rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px' }}>
                        {tab.badge}
                      </span>
                    )}
                    <Icon size={16} color={isActive ? 'var(--brand-accent)' : 'var(--ink-secondary)'} />
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{tab.label}</span>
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
          {/* TAB: OVERVIEW  -  Command Centre                       */}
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
              cancelConfirmId={cancelConfirmId}
              cancelEvent={cancelEvent}
              checkInMember={checkInMember}
              communities={communities}
              community={community}
              communityEvents={communityEvents}
              communityIdLed={communityIdLed}
              dashboardEventFilter={dashboardEventFilter}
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
              setIsDiscoveryModalOpen={setIsDiscoveryModalOpen}
              setNetworkSearchQuery={setNetworkSearchQuery}
              setOpenEventMenuId={setOpenEventMenuId}
              setPhotoTargetEventId={setPhotoTargetEventId}
              setRollCallEvent={setRollCallEvent}
              setSelectedNetworkEvent={setSelectedNetworkEvent}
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
              router={router}
            />
          )}

          {/* ══════════════════════════════════════════════════════ */}
          {/* TAB: SETTINGS  -  Full Config                          */}
          {/* ══════════════════════════════════════════════════════ */}
          {activeTab === 'settings' && (
            <SettingsTab
              activeSisterChapters={activeSisterChapters}
              community={community}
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
      {(modalType === 'event' || modalType === 'edit-event') && (
        <EventStudioModal
          isOpen={true}
          isEditing={Boolean(editingEventId)}
          editingEventId={editingEventId}
          focusSection={eventModalFocusSection}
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
        <div className="modal-overlay" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', zIndex: 10000 }}>
          <div className="glass-panel" style={{
            width: '100%',
            maxWidth: modalType === 'whatsapp' ? '540px' : modalType === 'coleader' ? '540px' : (isEditing || modalType === 'event' || modalType === 'edit-event') ? '680px' : '580px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            borderRadius: '20px',
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border-strong)',
            boxShadow: '0 25px 60px rgba(0,0,0,0.7)',
            overflow: 'hidden'
          }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--hairline-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.2rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)' }}>
                {isEditing ? 'Edit Profile' : 
                 modalType === 'pitches-review' ? 'Guest Sessions & Sponsor Partnerships' :
                 modalType === 'chapter-info' ? 'Multi-Town Chapter Network' :
                 modalType === 'event' ? (eventForm.resolvedDates && eventForm.resolvedDates.length > 1 ? `Create Schedule (${eventForm.resolvedDates.length} Events)` : 'Create Event') : 
                 modalType === 'edit-event' ? 'Edit Event' :
                 modalType === 'members' ? 'Manage Members' : 
                 modalType === 'whatsapp' ? 'WhatsApp Integration' : 'Promote Co-Leader'}
              </h2>
              <button onClick={() => { setIsEditing(false); setModalType(null); setEditingEventId(null); setCoLeaderSearch(''); }} className="interactive-press" style={{ background: 'var(--surface-elevated)', border: 'none', color: 'var(--ink-primary)', cursor: 'pointer', width: '36px', height: '36px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <X size={18} />
              </button>
            </div>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1, overflowY: 'auto', padding: '20px' }}>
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
                  <div style={{ position: 'relative', width: '100%', height: '140px', borderRadius: '12px', overflow: 'hidden', background: 'var(--slate-800)', border: '1px dashed var(--slate-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '10px' }}>
                    {coverImagePreview ? (
                      <img src={coverImagePreview} alt="Community cover preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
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

            {/* Event Forms */}
            {(modalType === 'event' || modalType === 'edit-event') && renderEventForm()}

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

                {/* Partner & Specialist Pitches */}
                {communityPitches.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                      Guest Workshop & Sponsor Pitches ({communityPitches.length})
                    </div>
                    {communityPitches.map(p => (
                      <div key={p.id} style={{ padding: '14px', background: 'var(--surface-elevated)', borderRadius: '12px', border: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                          <div>
                            <div style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '0.95rem' }}>{p.title || p.businessName || 'Specialist Session'}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--teal-300)', marginTop: '2px' }}>
                              Type: {p.type || p.discipline || 'Workshop'} {p.fee ? `• Offer: £${p.fee}` : ''}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                              By: {p.authorName || p.contactName || 'Local Specialist'} ({p.contactEmail || p.email || 'Partner'})
                            </div>
                          </div>
                          {p.status === 'pending' ? (
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  updateServiceStatus(p.id, 'approved');
                                  toast.success('Pitch Approved! 🎉', 'Partner collaboration accepted.');
                                }}
                                className="btn btn-primary interactive-press"
                                style={{ padding: '6px 12px', fontSize: '0.78rem', borderRadius: '8px', background: 'var(--teal-500)' }}
                              >
                                Approve Pitch ✓
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  updateServiceStatus(p.id, 'rejected');
                                  toast.info('Pitch Declined', 'Pitch has been dismissed.');
                                }}
                                className="btn btn-outline interactive-press"
                                style={{ padding: '6px 10px', fontSize: '0.78rem', borderRadius: '8px', color: '#f87171', borderColor: 'rgba(239,68,68,0.3)' }}
                              >
                                Decline
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: '0.75rem', padding: '3px 8px', borderRadius: '6px', background: p.status === 'approved' ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)', color: p.status === 'approved' ? '#4ade80' : '#f87171', fontWeight: 600 }}>
                              {p.status === 'approved' ? 'Approved' : 'Declined'}
                            </span>
                          )}
                        </div>
                        {p.description && (
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.45, background: 'var(--surface-elevated)', padding: '8px 10px', borderRadius: '8px' }}>
                            {p.description}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  pendingProposedEvents.length === 0 && (
                    <div style={{ padding: '24px', textAlign: 'center', color: 'var(--ink-secondary)', background: 'var(--surface-elevated)', borderRadius: '12px', border: '1px dashed var(--hairline-border-strong)' }}>
                      No incoming pitches right now. When instructors, businesses, or members pitch sessions via your community page, they will appear here for 1-tap review.
                    </div>
                  )
                )}

                <div style={{ padding: '12px 14px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: '12px', fontSize: '0.8rem', color: '#fef08a', lineHeight: 1.45 }}>
                  💡 <strong>100% Leader Revenue Control:</strong> Any sponsorship or workshop fee you negotiate with local businesses or guides goes 100% to you and your community club fund.
                </div>
              </div>
            )}

            {modalType === 'chapter-info' && (
              <div style={{ color: 'var(--ink-primary)', display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px 20px', maxHeight: '75vh', overflowY: 'auto' }}>
                
                {/* Pending Applications Section */}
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
                            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                              <div>
                                <div style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '0.92rem' }}>
                                  {app.name}
                                </div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--teal-300)', marginTop: '2px' }}>
                                  📍 Proposed Town: {cleanLocationName(app.location_name) || 'Local Town'}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                                  Applicant: {applicantLeader?.name || 'Local Organizer'} ({applicantLeader?.email || 'Leader'})
                                </div>
                              </div>
                              <div style={{ display: 'flex', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (typeof approveChapter === 'function') {
                                      await approveChapter(app.id);
                                      toast.success('Chapter Approved! 🎉', `"${app.name}" is now active in the network.`);
                                    }
                                  }}
                                  className="btn btn-primary interactive-press"
                                  style={{ padding: '6px 12px', fontSize: '0.78rem', borderRadius: '8px', background: 'var(--teal-500)' }}
                                >
                                  Approve Chapter ✓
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
                              <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', lineHeight: 1.4, background: 'var(--surface-elevated)', padding: '6px 10px', borderRadius: '6px' }}>
                                &quot;{app.description.slice(0, 160)}...&quot;
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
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
                      When a local organizer clicks <em>Launch a Chapter</em>, their chapter is created in a <strong>&quot;Pending Approval&quot;</strong> state. It does <strong>not</strong> show on your public network until you review and approve it above. You hold complete veto power and can turn chapter applications on or off anytime using the slider.
                    </div>
                  </div>
                </div>

                {/* Section 3: How Payments & Revenue Splits Work */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '14px 16px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: '14px' }}>
                  <CreditCard size={22} color="#fbbf24" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--ink-primary)', marginBottom: '4px' }}>
                      3. How Payments & Revenue Splits Work (Transparent UK Bank Payouts)
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                      Ticket revenue and membership fees for each town are processed through Stripe Faster Payments:
                      <ul style={{ margin: '6px 0 0 16px', padding: 0 }}>
                        <li><strong>90% to Local Chapter Leader:</strong> Direct into their registered UK bank account within 24-48 hours.</li>
                        <li><strong>5% Founding Network Royalty:</strong> Allocated to the founding parent group for brand guidance, route templates, and collective insurance.</li>
                        <li><strong>5% Platform Fee (or 2% with Leader Pro):</strong> Covers card processing fees, VAT invoices, and attendee check-in systems.</li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Section 4: Franchise Benefits & Growth Clout */}
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--ink-primary)', marginBottom: '8px' }}>
                    🏛️ Why scale your community with multi-town chapters?
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ padding: '10px 12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '10px' }}>
                      <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--teal-300)', marginBottom: '2px' }}>
                        1. Scale your brand & mission without extra legwork
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                        Passionate leaders in nearby towns (e.g. Sevenoaks, Tonbridge, Maidstone) can launch a chapter of your community using your proven event format, branding, and guidance.
                      </div>
                    </div>

                    <div style={{ padding: '10px 12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '10px' }}>
                      <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--teal-300)', marginBottom: '2px' }}>
                        2. Higher sponsorship & commercial clout
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                        Regional outdoor brands, councils, and local businesses pay significantly more to sponsor a 5 to 10 chapter network than a single isolated local group.
                      </div>
                    </div>

                    <div style={{ padding: '10px 12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '10px' }}>
                      <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--teal-300)', marginBottom: '2px' }}>
                        3. Standardized safety & quality control
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                        New chapters follow your verified route templates, risk assessments, and co-leader wellbeing ratios, protecting your group reputation.
                      </div>
                    </div>
                  </div>
                </div>

                {/* Active Chapters Roster */}
                {activeSisterChapters.length > 0 && (
                  <div style={{ padding: '12px 14px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '12px' }}>
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '8px' }}>
                      Active Network Chapters ({activeSisterChapters.length})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {activeSisterChapters.map(sc => (
                        <div key={sc.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', background: 'var(--surface-elevated)', borderRadius: '8px', fontSize: '0.8rem' }}>
                          <span style={{ fontWeight: 600, color: 'var(--ink-primary)' }}>{sc.name} ({cleanLocationName(sc.location_name) || 'Town'})</span>
                          <span style={{ color: 'var(--teal-400)', fontSize: '0.74rem' }}>{sc.members || 1} members • Active</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ padding: '12px 14px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: '12px', fontSize: '0.8rem', color: '#fef08a', lineHeight: 1.45 }}>
                  💡 <strong>Want to keep it purely local?</strong> Turn the toggle off anytime in Settings. The chapter network banner and application button will disappear immediately from your public community page.
                </div>
              </div>
            )}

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
          {(modalType === 'event' || modalType === 'edit-event') ? (
            <div style={{ padding: '16px 20px', borderTop: '1px solid var(--hairline-border)', background: 'var(--surface-card)', position: 'sticky', bottom: 0, zIndex: 20, paddingBottom: 'max(16px, env(safe-area-inset-bottom, 16px))' }}>
              <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                {eventStep > 0 && (
                  <button onClick={() => setEventStep(eventStep - 1)} className="btn btn-outline interactive-press" style={{ padding: '14px', flex: 1, borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                    ← Back
                  </button>
                )}
                {eventStep < 3 ? (
                  <button 
                    onClick={() => setEventStep(eventStep + 1)} 
                    disabled={!canAdvanceStep()}
                    className="btn btn-primary interactive-press" 
                    style={{ padding: '14px', flex: 2, borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', opacity: canAdvanceStep() ? 1 : 0.4 }}
                  >
                    Next: {eventSteps[eventStep + 1].label} →
                  </button>
                ) : (
                  <button 
                    onClick={() => { if (editingEventId) handleSaveEvent(); else handleCreateEvent(); }}
                    disabled={isUploading || !canAdvanceStep()}
                    className="btn btn-primary interactive-press" 
                    style={{ padding: '14px', flex: 2, borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: 'linear-gradient(135deg, var(--brand-accent), var(--brand-accent-pressed))', opacity: isUploading ? 0.7 : 1 }}
                  >
                    <Check size={18} /> {isUploading ? 'Publishing...' : editingEventId ? 'Save Changes' : (eventForm.resolvedDates && eventForm.resolvedDates.length > 1 ? `Publish ${eventForm.resolvedDates.length} Events` : 'Publish Event')}
                  </button>
                )}
              </div>
            </div>
          ) : (isEditing || (modalType && modalType !== 'community' && modalType !== 'coleader')) ? (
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
        </div>
      )}

      {/* Heavy-Safeguard Community Deletion Modal */}
      {isDeleteModalOpen && community && (
        <div className="modal-overlay" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', zIndex: 10000 }}>
          <div className="glass-panel" style={{ width: '100%', maxWidth: '480px', borderRadius: '20px', border: '1px solid rgba(239,68,68,0.4)', background: 'linear-gradient(180deg, #1e1014 0%, #1B1B1B 100%)', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)', overflow: 'hidden' }}>
            
            {/* Header */}
            <div style={{ padding: '20px', borderBottom: '1px solid rgba(239,68,68,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(239,68,68,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }}>
                  <Trash2 size={22} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--ink-primary)', fontWeight: 700 }}>Delete Community</h3>
                  <div style={{ fontSize: '0.75rem', color: '#f87171', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Strict Safeguard Mode</div>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => { setIsDeleteModalOpen(false); setDeleteConfirmText(''); setDeleteConfirmChecked(false); }}
                style={{ background: 'none', border: 'none', color: 'var(--ink-secondary)', cursor: 'pointer', padding: '6px' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Warning Body */}
            <div style={{ padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div style={{ padding: '14px', borderRadius: '12px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: '#DC2626', fontSize: '0.85rem', lineHeight: 1.5 }}>
                <strong style={{ color: '#ef4444', display: 'block', marginBottom: '6px' }}>⚠️ Warning: This action cannot be reversed!</strong>
                Deleting <strong>{community.name}</strong> will permanently erase:
                <ul style={{ margin: '8px 0 0 16px', padding: 0 }}>
                  <li>All {memberList.length} member connections and roles</li>
                  <li>All past & upcoming events, RSVPs, and ticket records</li>
                  <li>All community feed posts, comments, and chat channels</li>
                  <li>The community public page and branding</li>
                </ul>
              </div>

              {/* Step 1: Type exact name */}
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--ink-primary)', marginBottom: '8px' }}>
                  1. To confirm, type <span style={{ color: '#ef4444', userSelect: 'all', background: 'rgba(239,68,68,0.15)', padding: '2px 6px', borderRadius: '4px' }}>{community.name}</span> below:
                </label>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={e => setDeleteConfirmText(e.target.value)}
                  placeholder={`Type "${community.name}"`}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'var(--slate-900)',
                    border: deleteConfirmText === community.name ? '1px solid #22c55e' : '1px solid rgba(255,255,255,0.15)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.95rem'
                  }}
                  autoFocus
                />
              </div>

              {/* Step 2: Confirmation Checkbox */}
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', userSelect: 'none' }}>
                <input
                  type="checkbox"
                  checked={deleteConfirmChecked}
                  onChange={e => setDeleteConfirmChecked(e.target.checked)}
                  style={{ marginTop: '3px', width: '18px', height: '18px', accentColor: '#ef4444' }}
                />
                <span style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                  I understand that this action is permanent, and that all data and members for <strong>{community.name}</strong> will be permanently destroyed.
                </span>
              </label>
            </div>

            {/* Actions */}
            <div style={{ padding: '16px 20px', borderTop: '1px solid var(--hairline-border)', background: 'var(--surface-elevated)', display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => { setIsDeleteModalOpen(false); setDeleteConfirmText(''); setDeleteConfirmChecked(false); }}
                className="btn btn-outline interactive-press"
                style={{ flex: 1, padding: '12px', borderRadius: '10px', color: 'var(--ink-secondary)' }}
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
                  borderRadius: '10px',
                  background: (deleteConfirmText === community.name && deleteConfirmChecked) ? '#ef4444' : 'rgba(239,68,68,0.2)',
                  color: 'var(--ink-primary)',
                  fontWeight: 700,
                  border: 'none',
                  cursor: (deleteConfirmText === community.name && deleteConfirmChecked && !isDeletingCommunity) ? 'pointer' : 'not-allowed',
                  opacity: (deleteConfirmText === community.name && deleteConfirmChecked && !isDeletingCommunity) ? 1 : 0.45,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px'
                }}
              >
                <Trash2 size={16} />
                {isDeletingCommunity ? 'Deleting Community...' : 'Permanently Delete'}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Remove Member Confirmation Modal */}
      {memberToRemove && community && (
        <div
          className="modal-overlay"
          onClick={() => !isRemovingMember && setMemberToRemove(null)}
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            zIndex: 10050,
            background: 'rgba(18, 18, 18, 0.72)',
            backdropFilter: 'blur(6px)',
          }}
        >
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '420px',
              borderRadius: '20px',
              background: 'var(--surface-card)',
              border: '1px solid rgba(220, 38, 38, 0.35)',
              padding: '22px',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <img
                src={resolveUserAvatar(memberToRemove)}
                alt={memberToRemove.name}
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '2px solid rgba(220, 38, 38, 0.35)',
                  flexShrink: 0,
                }}
              />
              <div>
                <h3
                  style={{
                    margin: 0,
                    fontFamily: 'var(--font-heading)',
                    fontSize: '1.08rem',
                    fontWeight: 700,
                    color: 'var(--ink-primary)',
                  }}
                >
                  Remove {memberToRemove.name}?
                </h3>
                <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: '2px' }}>
                  from {community.name}
                </div>
              </div>
            </div>

            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
              They will lose access to member-only community channels and updates. You can always welcome them back later if they rejoin.
            </p>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                disabled={isRemovingMember}
                onClick={() => setMemberToRemove(null)}
                className="btn btn-outline interactive-press"
                style={{ padding: '9px 16px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 700 }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isRemovingMember}
                onClick={confirmRemoveMember}
                className="btn btn-danger interactive-press"
                style={{
                  padding: '9px 16px',
                  borderRadius: '10px',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  opacity: isRemovingMember ? 0.65 : 1,
                }}
              >
                {isRemovingMember ? 'Removing...' : 'Yes, Remove Member'}
              </button>
            </div>
          </div>
        </div>
      )}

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
          <div
            onClick={() => !isRefundingEvent && setCancelConfirmId(null)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 100001,
              background: 'rgba(18, 18, 18, 0.82)',
              backdropFilter: 'blur(10px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '460px',
                background: 'var(--surface-card)',
                border: '1.5px solid rgba(239, 68, 68, 0.4)',
                borderRadius: '20px',
                padding: '22px',
                boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <h3 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                  Are you sure you want to cancel?
                </h3>
                <button
                  type="button"
                  disabled={isRefundingEvent}
                  onClick={() => setCancelConfirmId(null)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: '4px' }}
                >
                  <X size={18} />
                </button>
              </div>

              <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--ink-primary)' }}>{targetEv.title}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '3px' }}>
                  {targetEv.date}{targetEv.time ? ` at ${targetEv.time}` : ''} · {evRsvps.filter((r) => r.status === 'going' || r.status === 'checked_in').length} going
                </div>
              </div>

              {paidStripeRsvps.length > 0 ? (
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.35)', fontSize: '0.82rem', color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                  <strong>{paidStripeRsvps.length} online paid ticket{paidStripeRsvps.length === 1 ? '' : 's'}</strong> (est. <strong>£{estRefundTotal.toFixed(2)}</strong>) found on Stripe. Choose <strong>Cancel &amp; Refund All</strong> to automatically issue full refunds back to attendees&apos; cards (including platform fee).
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                  This will mark the event as cancelled and remove it from upcoming schedules. This action cannot be undone.
                </p>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
                {paidStripeRsvps.length > 0 && (
                  <button
                    type="button"
                    disabled={isRefundingEvent}
                    onClick={() => handleCancelEvent(targetEv.id, { refundPaid: true })}
                    className="btn btn-danger interactive-press"
                    style={{ width: '100%', padding: '11px 16px', borderRadius: '11px', fontSize: '0.88rem', fontWeight: 800, cursor: isRefundingEvent ? 'not-allowed' : 'pointer' }}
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
                    style={{ flex: 1, padding: '10px 14px', borderRadius: '11px', fontSize: '0.82rem', fontWeight: 700 }}
                  >
                    {paidStripeRsvps.length > 0 ? 'Cancel Without Refunding' : 'Yes, Cancel Event'}
                  </button>
                  <button
                    type="button"
                    disabled={isRefundingEvent}
                    onClick={() => setCancelConfirmId(null)}
                    className="btn btn-outline interactive-press"
                    style={{ flex: 1, padding: '10px 14px', borderRadius: '11px', fontSize: '0.82rem', fontWeight: 600 }}
                  >
                    Keep Event
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Attendee Check-In & Walk-Ins Modal */}
      {rollCallEvent && (
        <RollCallModal
          event={rollCallEvent}
          onClose={() => setRollCallEvent(null)}
        />
      )}

      {/* AI Event Cover Creator Modal */}
      {showAiCoverModal && (
        <AiCoverGeneratorModal
          isOpen={true}
          onClose={() => setShowAiCoverModal(false)}
          eventForm={eventForm}
          community={community}
          communityName={community?.name || ''}
          communityEvents={communityEvents}
          currentEventImage={eventForm?.image || ''}
          onSaveBrandKit={(brandKit) => {
            if (community?.id) {
              return updateCommunity(community.id, { cover_brand_kit: brandKit });
            }
          }}
          onApplyCover={(generatedUrl) => {
            setImageFile(null);
            setEventForm((prev) => ({ ...prev, image: generatedUrl }));
          }}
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
      {isDiscoveryModalOpen && (
        <div 
          className="modal-overlay" 
          onClick={() => setIsDiscoveryModalOpen(false)}
          style={{ 
            position: 'fixed', 
            inset: 0, 
            zIndex: 99999, 
            background: 'rgba(18, 18, 18, 0.85)', 
            backdropFilter: 'blur(8px)', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            padding: '16px' 
          }}
        >
          <div 
            onClick={e => e.stopPropagation()}
            className="modal-content"
            style={{ 
              background: '#1B1B1B', 
              border: '1px solid var(--hairline-border-strong)', 
              borderRadius: '20px', 
              maxWidth: '740px', 
              width: '100%', 
              maxHeight: '90vh', 
              display: 'flex', 
              flexDirection: 'column', 
              overflow: 'hidden', 
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.7)' 
            }}
          >
            {/* Header */}
            <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--hairline-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.2rem', fontFamily: 'Outfit, sans-serif', color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Globe color="#F27257" size={20} /> Third-Party Discovery
              </h2>
              <button 
                onClick={() => setIsDiscoveryModalOpen(false)} 
                className="interactive-press" 
                style={{ 
                  background: 'var(--surface-elevated)', 
                  border: '1px solid var(--hairline-border-strong)', 
                  color: 'var(--ink-muted)', 
                  cursor: 'pointer', 
                  borderRadius: '50%', 
                  width: '32px', 
                  height: '32px', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center' 
                }}
              >
                <X size={18} />
              </button>
            </div>
            
            {/* Scrollable Body */}
            <div style={{ padding: '20px 22px', flex: 1, overflowY: 'auto' }}>
              <p style={{ color: 'var(--ink-muted)', fontSize: '0.88rem', margin: '0 0 16px 0', lineHeight: 1.5 }}>
                Search for premium experiences from our partners to offer your community members.
              </p>
              
              {/* Responsive Search Controls - Fits width-ways cleanly on all screens */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '24px' }}>
                <select 
                  value={discoveryProvider} 
                  onChange={e => setDiscoveryProvider(e.target.value)}
                  style={{ flex: '1 1 140px', minWidth: '130px', padding: '12px 14px', background: '#1B1B1B', border: '1px solid #334155', color: 'var(--ink-primary)', borderRadius: '12px', fontSize: '0.9rem' }}
                >
                  <option value="viator">Viator Partner</option>
                  <option value="google">Google Places</option>
                </select>
                <input 
                  type="text" 
                  placeholder="Search destination (e.g. Tunbridge Wells)" 
                  value={discoverySearchTerm} 
                  onChange={e => setDiscoverySearchTerm(e.target.value)} 
                  onKeyDown={e => e.key === 'Enter' && handleSimulateApiSearch()}
                  style={{ flex: '2 1 200px', minWidth: '180px', padding: '12px 16px', background: '#1B1B1B', border: '1px solid #334155', color: 'var(--ink-primary)', borderRadius: '12px', fontSize: '0.9rem' }} 
                />
                <button 
                  onClick={handleSimulateApiSearch}
                  disabled={isDiscovering || !discoverySearchTerm.trim()}
                  className="btn btn-primary interactive-press" 
                  style={{ flex: '1 1 110px', minWidth: '100px', padding: '12px 20px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', opacity: (isDiscovering || !discoverySearchTerm.trim()) ? 0.7 : 1 }}
                >
                  {isDiscovering ? <span className="spinner" style={{ width: '16px', height: '16px', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: 'white', borderRadius: '50%', animation: 'spin 1s linear infinite' }}></span> : <Search size={16} />}
                  Search
                </button>
              </div>

              {isDiscovering && (
                <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--ink-muted)' }}>
                  <div className="spinner" style={{ width: '32px', height: '32px', border: '3px solid rgba(255,255,255,0.1)', borderTopColor: '#F27257', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 16px' }}></div>
                  Querying {discoveryProvider === 'viator' ? 'Viator Partner API' : 'Google Places API'}...
                </div>
              )}

              {!isDiscovering && discoveryResults && (
                <div>
                  <h3 style={{ fontSize: '1rem', color: 'var(--ink-primary)', marginBottom: '16px' }}>Results ({discoveryResults.length})</h3>
                  <div style={{ display: 'grid', gap: '14px' }}>
                    {discoveryResults.map(exp => (
                      <div key={exp.id} style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', padding: '14px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px', alignItems: 'center' }}>
                        <img src={exp.image} alt={exp.title} style={{ width: '90px', height: '90px', objectFit: 'cover', borderRadius: '10px', flexShrink: 0 }} />
                        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                          <div style={{ fontSize: '0.72rem', color: '#F27257', fontWeight: 600, textTransform: 'uppercase', marginBottom: '4px' }}>{exp.category} • {exp.source}</div>
                          <h4 style={{ color: 'var(--ink-primary)', margin: '0 0 4px 0', fontSize: '0.95rem', lineHeight: 1.3 }}>{exp.title}</h4>
                          <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginBottom: '8px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{exp.description}</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                            <span>{exp.duration}</span>
                            <span>⭐ {exp.rating}</span>
                            <span style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>£{exp.basePrice} base</span>
                          </div>
                        </div>
                        <div style={{ flexShrink: 0, width: '100%', maxWidth: '160px', display: 'flex', justifyContent: 'flex-end' }}>
                          <button onClick={() => handleImportExperience(exp)} className="btn btn-outline interactive-press" style={{ width: '100%', padding: '8px 14px', borderRadius: '8px', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                            Import
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <SpecialistVaultModal
        isOpen={specialistModalState.isOpen}
        onClose={() => setSpecialistModalState({ ...specialistModalState, isOpen: false })}
        specialist={specialistModalState.specialist}
        mode={specialistModalState.mode}
        onProposalSubmitted={() => {
          toast.success('Your specialist pitch has been dispatched to local leaders!');
        }}
      />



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

      

      {/* MARKUP MODAL FIXED VIEWPORT */}
      {markupInfoExp && (
                <div 
                  onClick={() => setMarkupInfoExp(null)}
                  style={{
                    position: 'fixed',
                    inset: 0,
                    zIndex: 99999,
                    background: 'rgba(18, 18, 18, 0.85)',
                    backdropFilter: 'blur(8px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '16px'
                  }}
                >
                  <div 
                    onClick={e => e.stopPropagation()}
                    style={{
                      background: '#1B1B1B',
                      border: '1px solid var(--hairline-border-strong)',
                      borderRadius: '20px',
                      maxWidth: '560px',
                      width: '100%',
                      maxHeight: '90vh',
                      overflowY: 'auto',
                      boxShadow: '0 25px 50px -12px rgba(0,0,0,0.7)',
                      padding: '24px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '20px',
                      position: 'relative'
                    }}
                  >
                    {/* Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--teal-400)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Transparent Financial Breakdown
                        </span>
                        <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--ink-primary)', margin: '4px 0 0', fontFamily: 'var(--font-heading)' }}>
                          How Your Markup Works
                        </h3>
                        <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', margin: '4px 0 0' }}>
                          {markupInfoExp.title}
                        </p>
                      </div>
                      <button 
                        onClick={() => setMarkupInfoExp(null)}
                        className="interactive-press"
                        style={{
                          width: '32px', height: '32px', borderRadius: '50%',
                          background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)',
                          color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                          cursor: 'pointer'
                        }}
                      >
                        <X size={18} />
                      </button>
                    </div>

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

                    {/* Close Button */}
                    <button
                      onClick={() => setMarkupInfoExp(null)}
                      className="btn btn-primary interactive-press"
                      style={{ width: '100%', padding: '12px', borderRadius: '12px', fontWeight: 700, fontSize: '0.9rem' }}
                    >
                      Got it, thanks!
                    </button>
                  </div>
                </div>
              )}

      {coverCropDraft && (
        <ImageCropModal
          isOpen={true}
          imageSrc={coverCropDraft.src}
          fileName={coverCropDraft.fileName}
          aspectRatio={2 / 1}
          title="Crop & Position Community Cover"
          subtitle="Drag to reposition your photo inside the wide club cover banner"
          onCancel={() => {
            if (coverCropDraft.revokeOnClose && coverCropDraft.src) URL.revokeObjectURL(coverCropDraft.src);
            setCoverCropDraft(null);
          }}
          onConfirm={handleConfirmCoverCrop}
        />
      )}

      {justPublishedEvent && (
        <div
          onClick={() => setJustPublishedEvent(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100000,
            background: 'rgba(18, 18, 18, 0.78)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '18px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '420px',
              borderRadius: '22px',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              padding: '24px 22px',
              boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '2.2rem', lineHeight: 1 }}>🎉</div>
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: '1.25rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)' }}>
                {justPublishedEvent.count > 1
                  ? `${justPublishedEvent.count} Events Are Live!`
                  : 'Your Event Is Live!'}
              </h3>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--brand-accent)' }}>
                {justPublishedEvent.title}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: '4px' }}>
                {justPublishedEvent.date}{justPublishedEvent.time ? ` · ${justPublishedEvent.time}` : ''} — share it now while momentum is fresh!
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
              <a
                href={getWhatsAppShareUrl(justPublishedEvent, community?.name, events)}
                target="_blank"
                rel="noopener noreferrer"
                className="interactive-press"
                style={{
                  width: '100%',
                  padding: '12px 16px',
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
                    borderRadius: '12px',
                    background: 'rgba(235, 87, 56, 0.12)',
                    border: '1px solid rgba(235, 87, 56, 0.35)',
                    color: '#EB5738',
                    fontWeight: 700,
                    fontSize: '0.8rem',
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
                      borderRadius: '12px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)',
                      fontWeight: 700,
                      fontSize: '0.8rem',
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

            <button
              type="button"
              onClick={() => setJustPublishedEvent(null)}
              style={{
                marginTop: '4px',
                background: 'none',
                border: 'none',
                color: 'var(--ink-muted)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {showClubQRModal && (
        <ConnectQRModal
          isOpen={showClubQRModal}
          onClose={() => setShowClubQRModal(false)}
          initialMode="community"
          initialCommunityId={community?.id || null}
        />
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
          isPro={Boolean(community?.is_insured || community?.insurance_tier === 'pro')}
          onJumpToUpgrade={() => {
            setShowAICoPilot(false);
            setShowShieldModal(true);
          }}
          onClose={() => setShowAICoPilot(false)}
        />
      )}

      {showPastDateConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="past-date-confirm-title"
          className="modal-overlay"
          onClick={() => setShowPastDateConfirm(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 100060,
            background: 'rgba(12, 12, 12, 0.72)', backdropFilter: 'blur(8px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '18px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: '420px', borderRadius: '22px', padding: '24px',
              background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)',
              boxShadow: '0 24px 60px rgba(0,0,0,0.45)'
            }}
          >
            <h3 id="past-date-confirm-title" style={{ margin: '0 0 10px', fontFamily: 'var(--font-heading)', fontSize: '1.2rem', color: 'var(--ink-primary)' }}>
              Publish Event in the Past?
            </h3>
            <p style={{ margin: '0 0 22px', fontSize: '0.9rem', lineHeight: 1.5, color: 'var(--ink-secondary)' }}>
              The date you selected has already passed. This event will be archived immediately under Past Events.
            </p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setShowPastDateConfirm(false)}
                className="btn interactive-press"
                style={{
                  flex: 1, padding: '12px 14px', borderRadius: '12px',
                  background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)', fontWeight: 600, cursor: 'pointer'
                }}
              >
                Change Date
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPastDateConfirm(false);
                  handleCreateEvent({ allowPastDate: true });
                }}
                className="btn btn-primary interactive-press"
                style={{
                  flex: 1, padding: '12px 14px', borderRadius: '12px',
                  fontWeight: 700, cursor: 'pointer'
                }}
              >
                Publish Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      <style dangerouslySetInnerHTML={{__html: `
        @keyframes spin { to { transform: rotate(360deg); } }
      `}} />
    </div>
  );
}
