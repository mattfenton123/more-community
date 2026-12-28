"use client";
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from './AuthContext';
import { initialExperiences } from '../lib/constants';
import { createEventAction, proposeEventAction, deleteProposedEventAction, deleteEventAction, bulkUpdateEventSeriesAction, deleteReviewAction, deleteEventPhotoAction, deleteChannelAction, approveChapterAction, declineChapterAction, unlinkChapterAction, reclaimChapterLeadershipAction, toggleChapterPauseAction, stepDownFromChapterAction, transferChapterLeadershipAction, generateChapterHandoverCodeAction, claimChapterHandoverAction, broadcastToChaptersAction, pushSafetyModulesToChaptersAction, createPrescribingLinkAction, deletePrescribingLinkAction, trackDirectoryClickAction, requestCommunityClaimOrRemovalAction, signCommunityWaiverAction, sendVenueWeatherAlertAction, saveEventCrewPlanAction, toggleCrewShiftSignupAction, toggleCrewTaskDoneAction, sendCrewBroadcastAction, createEventsBatchAction, joinCommunityAction, respondCommunityJoinRequestAction, leaveCommunityAction, rsvpToEventAction, updateAttendeeStatusAction, checkInAttendeeAction, addEventPhotoAction, createCommunityAction, uploadImageAction, updateEventAction, toggleEventCoHostAction, respondCoHostInviteAction, updateCommunityAction, deleteCommunityAction, deleteUserAction, createChannelAction, leaveChannelAction, markNotificationReadAction, markAllNotificationsReadAction, deleteNotificationAction, clearReadNotificationsAction, notifyCommunityLeadersAction, updateUserAction, adminVerifyCommunityAction, broadcastNotificationAction, promoteMemberAction, removeMemberAction, subscribeToPushNotificationsAction, ensureLeadersNetworkAction, sendEventReminderAction, createSelfNotificationAction, offerCarpoolAction, reserveCarpoolSeatAction, cancelCarpoolSeatAction, deleteCarpoolOfferAction, createEventCommentAction, deleteEventCommentAction, sendDirectMessageAction, getBlockedUsersAction, blockUserAction, unblockUserAction } from '../lib/actions';
import { isPlatformAdminEmail } from '../lib/adminAuth';
import { Capacitor } from '@capacitor/core';
import { cleanLocationName, resolveLocationStringCoords, resolveEntityCoords, haversineMiles, findNearestUkTown, resolveCoordsToUkPlaceName, DEFAULT_RADIUS_MILES } from '../lib/location';
import { resolveUserAvatar, getDefaultAvatar, isPlaceholderAvatar } from '../lib/avatar';
import { buildCarpoolsByEvent } from '../lib/carpool';
import { buildEventCommentsByEvent } from '../lib/eventCollaboration';
import { parseChannel, encodeChannelType } from '../lib/channelMeta';
import { sanitizeUserBio, sanitizeUserInterests, extractInternalEmail } from '../lib/profileSanitize';

const PROFILE_META_PREFIX = '__profile_meta:';

const PUBLIC_USER_COLUMNS =
  'id, name, role, joined, bio, avatar, interests, onboarded, gender, location, is_suspended, privacy_visibility, privacy_dms, privacy_activity';

const PUBLIC_COMMUNITY_COLUMNS =
  'id, name, description, tags, cover_image, lat, lng, created_at, image, leader_id, activity_level, instagram, website, cost, members, verified, instagram_handle, whatsapp_group, subscription_price, category, is_private, target_audience, location_name, gallery_photos, guidelines, highlights, welcome_video_url, visibility, require_approval, external_links, is_flagged, flag_reason, is_banned, is_insured, insurance_tier, insurance_expires_at, featured';

const PUBLIC_EVENT_COLUMNS =
  'id, community_id, title, date, time, location, image, attendees, created_at, description, status, max_capacity, ticket_price, cohost_community_ids, gallery_images, pending_cohost_community_ids, require_emergency_contact';

const PUBLIC_EVENT_RSVP_COLUMNS =
  'id, event_id, user_id, status, created_at, checked_in, ticket_type, referred_by, guest_name';

const PUBLIC_SPONSOR_COLUMNS =
  'id, name, logo, url, tier, created_at, tagline, bio, perk, category, location, hero_image, community_support_statement, cta_text, cta_url, status, owner_user_id, proposal_id';

function unpackUserWithProfileMeta(u) {
  if (!u) return u;
  const rawInterests = Array.isArray(u.interests) ? u.interests : [];
  let meta = {};

  rawInterests.forEach(item => {
    if (typeof item === 'string' && item.startsWith(PROFILE_META_PREFIX)) {
      try {
        const parsed = JSON.parse(item.slice(PROFILE_META_PREFIX.length));
        if (parsed && typeof parsed === 'object') meta = { ...meta, ...parsed };
      } catch (e) {}
    }
  });

  const cleanInterests = sanitizeUserInterests(rawInterests);
  const cleanBio = sanitizeUserBio(u.bio);
  const internalEmail = extractInternalEmail(u);

  if (typeof window !== 'undefined' && u.id) {
    try {
      const localRaw = localStorage.getItem(`more_user_profile_meta_${u.id}`);
      if (localRaw) {
        const localMeta = JSON.parse(localRaw);
        if (localMeta && typeof localMeta === 'object') {
          meta = { ...localMeta, ...meta };
        }
      }
    } catch (e) {}
  }

  return {
    ...u,
    bio: cleanBio,
    interests: cleanInterests,
    _guestEmail: internalEmail || undefined,
    headline: u.headline ?? meta.headline ?? '',
    location: u.location ?? meta.location ?? '',
    homeLat: u.homeLat ?? meta.homeLat ?? null,
    homeLng: u.homeLng ?? meta.homeLng ?? null,
    homeRadiusMiles: u.homeRadiusMiles ?? meta.homeRadiusMiles ?? DEFAULT_RADIUS_MILES,
    banner: u.banner || meta.banner || '',
    vibes: Array.isArray(u.vibes) ? u.vibes : (Array.isArray(meta.vibes) ? meta.vibes : []),
    instagram: u.instagram ?? meta.instagram ?? '',
    website: u.website ?? meta.website ?? '',
    is_suspended: Boolean(u.is_suspended ?? meta.is_suspended ?? u.role === 'Suspended'),
  };
}

const AppContext = createContext();

export function AppProvider({ children }) {
  const { authUser, session } = useAuth();
  

  // Auto-sync offline trail check-ins whenever mobile signal returns
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleSignalRestored = async () => {
      const synced = await flushOfflineCheckinQueue();
      if (synced > 0) {
        console.info(`Signal Restored: Synced ${synced} offline trail check-in(s) to server.`);
      }
    };

    window.addEventListener('online', handleSignalRestored);
    // Also run an initial flush on mount if online
    if (navigator.onLine) {
      flushOfflineCheckinQueue();
    }

    // Capture PWA beforeinstallprompt globally so Settings / Home can trigger native install any time
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      window.deferredPrompt = e;
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener('online', handleSignalRestored);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  // Accessibility & Theme State
  const [theme, setThemeState] = useState('dark'); // 'light', 'dark', 'system'
  const [highContrast, setHighContrastState] = useState(false);
  const [textScale, setTextScaleState] = useState('standard'); // 'standard' | 'large' | 'xlarge'
  const [reduceMotion, setReduceMotionState] = useState(false);
  const [extraHints, setExtraHintsState] = useState(false);
  const [prefsHydrated, setPrefsHydrated] = useState(false);

  const largeText = textScale !== 'standard';

  const setTheme = useCallback((next) => {
    setPrefsHydrated(true);
    setThemeState(prev => {
      const value = typeof next === 'function' ? next(prev) : next;
      if (typeof window !== 'undefined') localStorage.setItem('more_theme', value);
      return value;
    });
  }, []);

  const setHighContrast = useCallback((next) => {
    setPrefsHydrated(true);
    setHighContrastState(prev => {
      const value = typeof next === 'function' ? next(prev) : next;
      if (typeof window !== 'undefined') localStorage.setItem('more_high_contrast', String(value));
      return value;
    });
  }, []);

  const setTextScale = useCallback((next) => {
    setPrefsHydrated(true);
    setTextScaleState(prev => {
      const value = typeof next === 'function' ? next(prev) : next;
      const safe = value === 'xlarge' || value === 'large' ? value : 'standard';
      if (typeof window !== 'undefined') {
        localStorage.setItem('more_text_scale', safe);
        localStorage.setItem('more_large_text', String(safe !== 'standard'));
      }
      return safe;
    });
  }, []);

  const setLargeText = useCallback((next) => {
    setPrefsHydrated(true);
    setTextScaleState(prev => {
      const currentlyLarge = prev !== 'standard';
      const wantLarge = typeof next === 'function' ? next(currentlyLarge) : Boolean(next);
      const safe = wantLarge ? (prev === 'xlarge' ? 'xlarge' : 'large') : 'standard';
      if (typeof window !== 'undefined') {
        localStorage.setItem('more_text_scale', safe);
        localStorage.setItem('more_large_text', String(wantLarge));
      }
      return safe;
    });
  }, []);

  const setReduceMotion = useCallback((next) => {
    setPrefsHydrated(true);
    setReduceMotionState(prev => {
      const value = typeof next === 'function' ? next(prev) : next;
      if (typeof window !== 'undefined') localStorage.setItem('more_reduce_motion', String(value));
      return value;
    });
  }, []);

  const setExtraHints = useCallback((next) => {
    setPrefsHydrated(true);
    setExtraHintsState(prev => {
      const value = typeof next === 'function' ? next(prev) : next;
      if (typeof window !== 'undefined') localStorage.setItem('more_extra_hints', String(value));
      return value;
    });
  }, []);

  // Perspective Simulator & Impersonation State
  const [simulatedPersona, setSimulatedPersonaState] = useState(() => {
    if (typeof window !== 'undefined') {
      return sessionStorage.getItem('mc_simulated_persona') || 'real';
    }
    return 'real';
  });

  const [impersonatedUserId, setImpersonatedUserIdState] = useState(() => {
    if (typeof window !== 'undefined') {
      return sessionStorage.getItem('mc_impersonated_user_id') || null;
    }
    return null;
  });

  const setSimulatedPersona = (persona) => {
    setSimulatedPersonaState(persona);
    if (typeof window !== 'undefined') {
      if (persona === 'real' || persona === 'admin') sessionStorage.removeItem('mc_simulated_persona');
      else sessionStorage.setItem('mc_simulated_persona', persona);
    }
  };

  const setImpersonatedUserId = (id) => {
    setImpersonatedUserIdState(id);
    if (typeof window !== 'undefined') {
      if (!id) sessionStorage.removeItem('mc_impersonated_user_id');
      else sessionStorage.setItem('mc_impersonated_user_id', id);
    }
  };

  const exitSimulator = () => {
    setSimulatedPersona('real');
    setImpersonatedUserId(null);
  };

  const [communities, setCommunities] = useState([]);
  const [events, setEvents] = useState([]);
  const [channels, setChannels] = useState([]);
  const [messages, setMessages] = useState([]);
  const [directMessages, setDirectMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [communityMemberships, setCommunityMemberships] = useState({});
  const [eventRsvps, setEventRsvps] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [feedPosts, setFeedPosts] = useState([]);
  const [experiences, setExperiences] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [prescribingLinks, setPrescribingLinks] = useState([]);
  const [simulatorReadOnly, setSimulatorReadOnly] = useState(true);
  const [polls, setPolls] = useState([]);
  const [pollVotes, setPollVotes] = useState({});
  const [savedItems, setSavedItems] = useState([]);
  
  // Sponsors
  const [sponsors, setSponsors] = useState([]);
  const [sponsorshipAssignments, setSponsorshipAssignments] = useState([]);

  const [services, setServices] = useState([]);

  const refreshPartnerProposals = useCallback(async () => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) {
        setServices([]);
        return [];
      }
      const headers = { Authorization: `Bearer ${token}` };
      const [mineRes, leaderRes] = await Promise.all([
        fetch('/api/partner-proposals?scope=mine', { headers }).then((r) => (r.ok ? r.json() : { proposals: [] })).catch(() => ({ proposals: [] })),
        fetch('/api/partner-proposals?scope=leader_all', { headers }).then((r) => (r.ok ? r.json() : { proposals: [] })).catch(() => ({ proposals: [] })),
      ]);
      const byId = new Map();
      [...(mineRes?.proposals || []), ...(leaderRes?.proposals || [])].forEach((p) => {
        if (p?.id) byId.set(p.id, p);
      });
      const merged = Array.from(byId.values()).sort(
        (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      );
      setServices(merged);
      return merged;
    } catch (err) {
      console.warn('Could not refresh partner proposals:', err?.message || err);
      return [];
    }
  }, []);

  const pitchService = (serviceData) => {
    const newService = {
      id: `srv-${Date.now()}`,
      ...serviceData,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    setServices(prev => [newService, ...prev]);
  };

  const updateServiceStatus = async (serviceId, newStatus) => {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(serviceId || ''));
    if (isUuid) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (token) {
          const action = newStatus === 'approved' || newStatus === 'active' ? 'approve' : 'decline';
          const res = await fetch('/api/partner-proposals', {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ proposalId: serviceId, action }),
          });
          if (res.ok) {
            const json = await res.json();
            if (json?.proposal) {
              setServices((prev) => prev.map((s) => (s.id === serviceId ? json.proposal : s)));
              return json.proposal;
            }
          }
        }
      } catch (err) {
        console.error('updateServiceStatus API error:', err);
      }
    }
    setServices(prev => prev.map(s => s.id === serviceId ? { ...s, status: newStatus } : s));
  };

  const addReview = useCallback((newReview) => {
    setReviews(prev => [newReview, ...prev]);
  }, []);

  const [connectedSocialAccounts, setConnectedSocialAccounts] = useState({
    instagram: { connected: true, handle: '@more.community' },
    x: { connected: false, handle: '' },
    linkedin: { connected: false, handle: '' },
    facebook: { connected: true, handle: 'More Community' }
  });
  const [whatsappSettings, setWhatsappSettings] = useState({});
  const [broadcastHistory, setBroadcastHistory] = useState([]);
  const [chatReadReceipts, setChatReadReceipts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Compute full user object with memberships based on real authUser
  const rawDbUser = users.find(u => u.id === authUser?.id) || {
    id: authUser?.id,
    name: authUser?.user_metadata?.full_name || authUser?.user_metadata?.name || authUser?.email || 'New User',
    role: 'Member',
    avatar: authUser?.user_metadata?.avatar_url || authUser?.user_metadata?.picture || '',
    bio: 'New here.',
    joined: new Date().toISOString(),
    onboarded: !authUser ? true : false,
    interests: [],
    affinityProfile: { tagScores: {}, likedCommunityIds: [], passedCommunityIds: [] }
  };
  const dbUser = { ...rawDbUser, avatar: resolveUserAvatar(rawDbUser) };

  const user = { ...dbUser, joinedCommunities: [], pendingCommunities: [], ledCommunities: [], savedItems: savedItems, isAdmin: false, leaderOf: null };
    if (authUser?.email) {
      const email = authUser.email.toLowerCase();
      if (isPlatformAdminEmail(email)) {
        user.isAdmin = true;
      }
      if (email === 'alex@morecommunity.app' || email === 'alex@morecommunity.co.uk') {
        if (!user.ledCommunities.includes('more-leaders-network')) user.ledCommunities.push('more-leaders-network');
        if (!user.joinedCommunities.includes('more-leaders-network')) user.joinedCommunities.push('more-leaders-network');
      }
    }

  if (user.id) {
    Object.keys(communityMemberships).forEach(communityId => {
      const mems = communityMemberships[communityId];
      const myMem = mems.find(m => m.userId === user.id || m.user_id === user.id);
      if (myMem) {
        if (myMem.role === 'Pending') {
          if (!user.pendingCommunities.includes(communityId)) user.pendingCommunities.push(communityId);
        } else {
          if (!user.joinedCommunities.includes(communityId)) user.joinedCommunities.push(communityId);
          if (myMem.role === 'Leader' || myMem.role === 'Co-Leader') {
            if (!user.ledCommunities.includes(communityId)) user.ledCommunities.push(communityId);
          }
        }
      }
    });

    // Ensure any communities created by or led by this user are included
    communities.forEach(c => {
      if (c.leader_id === user.id || c.creator_id === user.id || c.creatorId === user.id) {
        if (!user.ledCommunities.includes(c.id)) user.ledCommunities.push(c.id);
        if (!user.joinedCommunities.includes(c.id)) user.joinedCommunities.push(c.id);
      }
    });

    user.leaderOf = user.ledCommunities[0] || null;
  }

  // Calculate Effective User for Global Simulator
  const realUser = { ...user };
  let effectiveUser = { ...user };

  if (realUser.isAdmin) {
    if (impersonatedUserId) {
      const impUser = users.find(u => u.id === impersonatedUserId);
      if (impUser) {
        effectiveUser = {
          ...impUser,
          isAdmin: false,
          joinedCommunities: [],
          pendingCommunities: [],
          ledCommunities: [],
          isSimulated: true,
          realAdminEmail: authUser?.email
        };
        Object.keys(communityMemberships).forEach(communityId => {
          const mems = communityMemberships[communityId] || [];
          const myMem = mems.find(m => m.userId === impUser.id || m.user_id === impUser.id);
          if (myMem) {
            if (myMem.role === 'Pending') {
              effectiveUser.pendingCommunities.push(communityId);
            } else {
              effectiveUser.joinedCommunities.push(communityId);
              if (myMem.role === 'Leader' || myMem.role === 'Co-Leader') {
                effectiveUser.ledCommunities.push(communityId);
              }
            }
          }
        });
        communities.forEach(c => {
          if (c.leader_id === impUser.id || c.creator_id === impUser.id) {
            if (!effectiveUser.ledCommunities.includes(c.id)) effectiveUser.ledCommunities.push(c.id);
            if (!effectiveUser.joinedCommunities.includes(c.id)) effectiveUser.joinedCommunities.push(c.id);
          }
        });
        effectiveUser.leaderOf = effectiveUser.ledCommunities[0] || null;
      }
    } else if (simulatedPersona === 'member') {
      effectiveUser = {
        ...user,
        isAdmin: false,
        ledCommunities: [],
        leaderOf: null,
        isSimulated: true
      };
    } else if (simulatedPersona === 'leader') {
      const targetCommId = user.ledCommunities?.[0] || communities[0]?.id || 'mankind-heathfield-ymow0';
      effectiveUser = {
        ...user,
        isAdmin: false,
        ledCommunities: user.ledCommunities?.length > 0 ? user.ledCommunities : [targetCommId],
        leaderOf: targetCommId,
        isSimulated: true
      };
    } else if (simulatedPersona === 'sponsor') {
      effectiveUser = {
        ...user,
        isAdmin: false,
        ledCommunities: [],
        leaderOf: null,
        isSimulated: true,
        isSponsor: true
      };
    } else if (simulatedPersona === 'partner') {
      effectiveUser = {
        ...user,
        isAdmin: false,
        ledCommunities: [],
        leaderOf: null,
        isSimulated: true,
        isPartner: true
      };
    }
  }

  const isSimulating =
    Boolean(realUser.isAdmin) &&
    ((simulatedPersona !== 'real' && simulatedPersona !== 'admin') || Boolean(impersonatedUserId));

  // Shared National UK Area & Radius Filter (synced across /discover, /events, /app, MapView)
  // First-time guests default to All UK with a clear "Set your town (20 mi)" prompt;
  // signed-in users with a profile location automatically default to 20 miles around home.
  const [areaFilter, setAreaFilterState] = useState({
    label: 'All UK',
    lat: null,
    lng: null,
    radiusMiles: 'all',
    region: null,
    isUserSet: false,
  });
  const [deviceLocation, setDeviceLocation] = useState(null); // { label, lat, lng, source: 'gps' | 'ip' }
  const [isLocatingDevice, setIsLocatingDevice] = useState(false);
  const areaHydratedRef = useRef(false);
  const autoGeoTriedRef = useRef(false);

  const setAreaFilter = useCallback((next) => {
    setAreaFilterState((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : { ...prev, ...next };
      const clean = {
        label: resolved.label || (resolved.region || 'All UK'),
        lat: resolved.lat != null && !Number.isNaN(Number(resolved.lat)) ? Number(resolved.lat) : null,
        lng: resolved.lng != null && !Number.isNaN(Number(resolved.lng)) ? Number(resolved.lng) : null,
        radiusMiles: resolved.radiusMiles === 'all' ? 'all' : (Number(resolved.radiusMiles) || DEFAULT_RADIUS_MILES),
        region: resolved.region || null,
        isUserSet: resolved.isUserSet !== false,
      };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('more_area_filter_v1', JSON.stringify(clean));
        } catch {}
      }
      return clean;
    });
  }, []);

  const clearAreaFilter = useCallback(() => {
    setAreaFilter({
      label: 'All UK',
      lat: null,
      lng: null,
      radiusMiles: 'all',
      region: null,
      isUserSet: true,
    });
  }, [setAreaFilter]);

  /**
   * Requests browser/phone geolocation (or falls back to zero-permission IP city if interactive=false),
   * resolves the real UK town name, and optionally applies it to the global areaFilter.
   */
  const detectDeviceLocation = useCallback(
    async ({ interactive = true, applyToFilter = true, radiusMiles = null } = {}) => {
      if (typeof window === 'undefined') return { ok: false, error: 'Unavailable' };

      const applyResolved = (lat, lng, label, source, isUserInitiated) => {
        const locObj = { label: label || 'Near You', lat, lng, source };
        setDeviceLocation(locObj);
        if (applyToFilter) {
          setAreaFilter((prev) => ({
            label: locObj.label,
            lat,
            lng,
            radiusMiles:
              radiusMiles ??
              (prev.radiusMiles === 'all' ? DEFAULT_RADIUS_MILES : prev.radiusMiles || DEFAULT_RADIUS_MILES),
            region: null,
            source,
            isUserSet: Boolean(isUserInitiated),
          }));
        }
        return locObj;
      };

      if (interactive) {
        if (!navigator?.geolocation) {
          // Graceful PC fallback: try Vercel IP geolocation
          try {
            const ipRes = await fetch('/api/geo/me');
            const ipData = ipRes.ok ? await ipRes.json() : null;
            if (ipData?.available && ipData.lat != null && ipData.lng != null) {
              const loc = applyResolved(ipData.lat, ipData.lng, ipData.label, 'ip', true);
              return { ok: true, ...loc };
            }
          } catch {}
          return { ok: false, error: 'Location services are unavailable in this browser. Type your UK town or postcode instead.' };
        }

        setIsLocatingDevice(true);
        return await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              const lat = pos.coords.latitude;
              const lng = pos.coords.longitude;
              const instantNearest = findNearestUkTown(lat, lng, 8)?.name || 'Near You';
              // Apply instantly for snappy UX, then refine to exact town name via reverse-geocode
              applyResolved(lat, lng, instantNearest, 'gps', true);
              setIsLocatingDevice(false);
              try {
                const exactLabel = await resolveCoordsToUkPlaceName(lat, lng);
                if (exactLabel && exactLabel !== instantNearest) {
                  applyResolved(lat, lng, exactLabel, 'gps', true);
                }
                resolve({ ok: true, label: exactLabel || instantNearest, lat, lng, source: 'gps' });
              } catch {
                resolve({ ok: true, label: instantNearest, lat, lng, source: 'gps' });
              }
            },
            async (geoErr) => {
              setIsLocatingDevice(false);
              // If user denied GPS on desktop/phone, offer clear message (and fallback to IP city only on timeout/unavailable)
              if (geoErr?.code !== 1) {
                try {
                  const ipRes = await fetch('/api/geo/me');
                  const ipData = ipRes.ok ? await ipRes.json() : null;
                  if (ipData?.available && ipData.lat != null && ipData.lng != null) {
                    const loc = applyResolved(ipData.lat, ipData.lng, ipData.label, 'ip', true);
                    resolve({ ok: true, ...loc });
                    return;
                  }
                } catch {}
              }
              const msg =
                geoErr?.code === 1
                  ? 'Location permission was blocked. Allow location in your browser settings, or type your UK town/postcode.'
                  : 'Could not get your GPS location right now. Type your UK town or postcode instead.';
              resolve({ ok: false, error: msg });
            },
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
          );
        });
      }

      // Passive (non-interactive) detection: never triggers a browser permission prompt!
      try {
        if (navigator?.permissions?.query && navigator?.geolocation) {
          const perm = await navigator.permissions.query({ name: 'geolocation' }).catch(() => null);
          if (perm?.state === 'granted') {
            return await new Promise((resolve) => {
              navigator.geolocation.getCurrentPosition(
                async (pos) => {
                  const lat = pos.coords.latitude;
                  const lng = pos.coords.longitude;
                  const exactLabel = await resolveCoordsToUkPlaceName(lat, lng);
                  const loc = applyResolved(lat, lng, exactLabel, 'gps', false);
                  resolve({ ok: true, ...loc });
                },
                () => resolve({ ok: false }),
                { enableHighAccuracy: false, timeout: 6000, maximumAge: 600000 }
              );
            });
          }
        }
      } catch {}

      // Fallback: zero-permission Vercel IP geolocation (works instantly on PC & phone in UK)
      try {
        const ipRes = await fetch('/api/geo/me');
        const ipData = ipRes.ok ? await ipRes.json() : null;
        if (ipData?.available && ipData.lat != null && ipData.lng != null) {
          const loc = applyResolved(ipData.lat, ipData.lng, ipData.label, 'ip', false);
          return { ok: true, ...loc };
        }
      } catch {}

      return { ok: false };
    },
    [setAreaFilter]
  );

  useEffect(() => {
    if (typeof window === 'undefined' || areaHydratedRef.current) return;
    areaHydratedRef.current = true;
    try {
      const saved = localStorage.getItem('more_area_filter_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          setAreaFilterState({
            label: parsed.label || 'All UK',
            lat: parsed.lat != null ? Number(parsed.lat) : null,
            lng: parsed.lng != null ? Number(parsed.lng) : null,
            radiusMiles: parsed.radiusMiles === 'all' ? 'all' : (Number(parsed.radiusMiles) || DEFAULT_RADIUS_MILES),
            region: parsed.region || null,
            isUserSet: Boolean(parsed.isUserSet),
          });
        }
      }
    } catch {}
  }, []);

  // Silent phone/PC location detection on first visit (never triggers a popup; only auto-filters if clubs exist within 25 mi)
  useEffect(() => {
    if (typeof window === 'undefined' || autoGeoTriedRef.current) return;
    if (areaFilter.isUserSet) return;
    if (communities.length === 0) return;
    // Skip if signed-in user already has a saved home town
    if (effectiveUser?.id && (effectiveUser.location || effectiveUser.homeLat != null)) return;

    autoGeoTriedRef.current = true;
    detectDeviceLocation({ interactive: false, applyToFilter: false }).then((res) => {
      if (!res?.ok || res.lat == null || res.lng == null) return;
      // Only auto-apply a 25-mile filter when there's at least 1 active club nearby so visitors never land on an empty screen
      const hasNearbyClub = communities.some((c) => {
        const coords = resolveEntityCoords(c);
        if (!coords) return false;
        return haversineMiles(res.lat, res.lng, coords.lat, coords.lng) <= 25;
      });
      if (hasNearbyClub) {
        setAreaFilterState((prev) =>
          prev.isUserSet
            ? prev
            : {
                label: res.label || 'Near You',
                lat: res.lat,
                lng: res.lng,
                radiusMiles: 25,
                region: null,
                source: res.source,
                isUserSet: false,
              }
        );
      }
    });
  }, [communities, areaFilter.isUserSet, effectiveUser?.id, effectiveUser?.location, effectiveUser?.homeLat, detectDeviceLocation]);

  // Auto-default signed-in user to 20 miles around their profile home town if they haven't explicitly picked another area
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (areaFilter.isUserSet) return;
    if (!effectiveUser?.id) return;

    const rawLoc = cleanLocationName(effectiveUser.location || '');
    if (effectiveUser.homeLat != null && effectiveUser.homeLng != null) {
      setAreaFilterState({
        label: rawLoc || 'Near You',
        lat: Number(effectiveUser.homeLat),
        lng: Number(effectiveUser.homeLng),
        radiusMiles: effectiveUser.homeRadiusMiles === 'all' ? 'all' : (Number(effectiveUser.homeRadiusMiles) || DEFAULT_RADIUS_MILES),
        region: null,
        isUserSet: false,
      });
      return;
    }

    if (!rawLoc) return;

    const syncMatch = resolveLocationStringCoords(rawLoc);
    if (syncMatch) {
      setAreaFilterState({
        label: syncMatch.name || rawLoc,
        lat: syncMatch.lat,
        lng: syncMatch.lng,
        radiusMiles: DEFAULT_RADIUS_MILES,
        region: null,
        isUserSet: false,
      });
      return;
    }

    let cancelled = false;
    fetch(`/api/places/search?q=${encodeURIComponent(rawLoc)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        const hit = data?.results?.[0];
        if (hit && hit.lat != null && hit.lon != null) {
          setAreaFilterState((prev) =>
            prev.isUserSet
              ? prev
              : {
                  label: rawLoc.split(',')[0].trim() || hit.name || rawLoc,
                  lat: Number(hit.lat),
                  lng: Number(hit.lon),
                  radiusMiles: DEFAULT_RADIUS_MILES,
                  region: null,
                  isUserSet: false,
                }
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [effectiveUser?.id, effectiveUser?.location, effectiveUser?.homeLat, effectiveUser?.homeLng, effectiveUser?.homeRadiusMiles, areaFilter.isUserSet]);

  // Track daily user login / active session for investor analytics
  useEffect(() => {
    if (typeof window === 'undefined' || !user?.id) return;
    try {
      const today = new Date().toISOString().split('T')[0];
      const storageKey = 'more_daily_active_sessions';
      const stored = localStorage.getItem(storageKey);
      let sessionMap = stored ? JSON.parse(stored) : {};
      if (!sessionMap[today]) sessionMap[today] = [];
      if (!sessionMap[today].includes(user.id)) {
        sessionMap[today].push(user.id);
        localStorage.setItem(storageKey, JSON.stringify(sessionMap));
      }
    } catch {
      // Non-blocking
    }
  }, [user?.id]);

  const [waConfig, setWaConfig] = useState(null);

  // Initialize Push Notifications on Native platforms
  useEffect(() => {
    if (Capacitor.isNativePlatform() && user?.id) {
      const initPush = async () => {
        try {
          const { PushNotifications } = await import('@capacitor/push-notifications');
          
          const permStatus = await PushNotifications.requestPermissions();
          if (permStatus.receive === 'granted') {
            await PushNotifications.register();
          }

          PushNotifications.addListener('registration', async (token) => {
            console.log('Push registration success, token: ' + token.value);
            // Save token to DB
            if (session?.access_token) {
              try {
                await subscribeToPushNotificationsAction(user.id, token.value, session.access_token);
              } catch (e) {
                console.error("Failed to save push token", e);
              }
            }
          });

          PushNotifications.addListener('registrationError', (error) => {
            console.error('Error on registration: ' + JSON.stringify(error));
          });

          PushNotifications.addListener('pushNotificationReceived', (notification) => {
            console.log('Push received: ' + JSON.stringify(notification));
          });

          PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
            console.log('Push action performed: ' + JSON.stringify(notification));
          });
        } catch (e) {
          console.error("Push Notifications init failed", e);
        }
      };
      
      initPush();
    }
  }, [user?.id, session?.access_token]);

  // Hydrate theme & accessibility preferences once on mount (never overwrite saved preference with initial default)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedTheme = localStorage.getItem('more_theme') || 'dark';
    const savedHighContrast = localStorage.getItem('more_high_contrast') === 'true';
    const savedScaleRaw = localStorage.getItem('more_text_scale');
    const savedLargeText = localStorage.getItem('more_large_text') === 'true';
    const savedTextScale =
      savedScaleRaw === 'xlarge' || savedScaleRaw === 'large' || savedScaleRaw === 'standard'
        ? savedScaleRaw
        : savedLargeText
          ? 'large'
          : 'standard';
    const savedReduceMotion = localStorage.getItem('more_reduce_motion') === 'true';
    const savedExtraHints = localStorage.getItem('more_extra_hints') === 'true';

    setThemeState(savedTheme);
    setHighContrastState(savedHighContrast);
    setTextScaleState(savedTextScale);
    setReduceMotionState(savedReduceMotion);
    setExtraHintsState(savedExtraHints);
    setPrefsHydrated(true);
  }, []);

  // Load saved items and merge with DB when user changes
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const localSavedItems = localStorage.getItem('more_saved_items');
      let initialSaved = [];
      if (localSavedItems) {
        try {
          initialSaved = JSON.parse(localSavedItems);
        } catch(e) {}
      }
      
      // Merge with DB saved items if available
      const dbSavedItems = user?.affinityProfile?.savedEventIds || [];
      const mergedSavedItems = [...new Set([...initialSaved, ...dbSavedItems])];
      setSavedItems(mergedSavedItems);
      if (mergedSavedItems.length > 0) {
        localStorage.setItem('more_saved_items', JSON.stringify(mergedSavedItems));
      }
    }
  }, [user?.id]);

  useEffect(() => {
    if (typeof document === 'undefined' || !prefsHydrated) return;
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: light)');

    const applyTheme = () => {
      const effectiveTheme = theme === 'system' ? (mq.matches ? 'light' : 'dark') : theme;
      root.setAttribute('data-theme', effectiveTheme);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', effectiveTheme === 'light' ? '#F7F3EC' : '#121212');
      }
    };

    applyTheme();
    if (theme === 'system' && mq.addEventListener) {
      mq.addEventListener('change', applyTheme);
    }

    if (highContrast) root.setAttribute('data-high-contrast', 'true');
    else root.removeAttribute('data-high-contrast');

    if (textScale !== 'standard') {
      root.setAttribute('data-text-scale', textScale);
      root.setAttribute('data-large-text', 'true');
    } else {
      root.removeAttribute('data-text-scale');
      root.removeAttribute('data-large-text');
    }

    if (reduceMotion) root.setAttribute('data-reduce-motion', 'true');
    else root.removeAttribute('data-reduce-motion');

    if (extraHints) root.setAttribute('data-extra-hints', 'true');
    else root.removeAttribute('data-extra-hints');

    localStorage.setItem('more_theme', theme);
    localStorage.setItem('more_high_contrast', String(highContrast));
    localStorage.setItem('more_text_scale', textScale);
    localStorage.setItem('more_large_text', String(textScale !== 'standard'));
    localStorage.setItem('more_reduce_motion', String(reduceMotion));
    localStorage.setItem('more_extra_hints', String(extraHints));

    return () => {
      if (theme === 'system' && mq.removeEventListener) {
        mq.removeEventListener('change', applyTheme);
      }
    };
  }, [theme, highContrast, textScale, reduceMotion, extraHints, prefsHydrated]);

  const [blockedUserIds, setBlockedUserIds] = useState([]);
  const [blockedByUserIds, setBlockedByUserIds] = useState([]);

  const refreshBlockedUsers = useCallback(async () => {
    if (!authUser?.id) {
      setBlockedUserIds([]);
      setBlockedByUserIds([]);
      return;
    }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await getBlockedUsersAction(session.access_token);
      setBlockedUserIds(Array.isArray(res?.blockedIds) ? res.blockedIds : []);
      setBlockedByUserIds(Array.isArray(res?.blockedByIds) ? res.blockedByIds : []);
    } catch {
      // Non-fatal
    }
  }, [authUser?.id]);

  useEffect(() => {
    refreshBlockedUsers();
  }, [refreshBlockedUsers]);

  const isUserBlocked = useCallback(
    (targetId) => Boolean(targetId && (blockedUserIds.includes(targetId) || blockedByUserIds.includes(targetId))),
    [blockedUserIds, blockedByUserIds]
  );

  const blockUser = useCallback(async (targetUserId) => {
    if (!targetUserId || !authUser?.id) throw new Error('Sign in required');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Sign in required');
    await blockUserAction(targetUserId, session.access_token);
    setBlockedUserIds((prev) => (prev.includes(targetUserId) ? prev : [...prev, targetUserId]));
    return true;
  }, [authUser?.id]);

  const unblockUser = useCallback(async (targetUserId) => {
    if (!targetUserId || !authUser?.id) throw new Error('Sign in required');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Sign in required');
    await unblockUserAction(targetUserId, session.access_token);
    setBlockedUserIds((prev) => prev.filter((id) => id !== targetUserId));
    return true;
  }, [authUser?.id]);

  const usersRef = useRef([]);
  const privateUserFieldsRef = useRef(null);
  const ledCommunitySecretsRef = useRef({});
  const crewPlansByCommRef = useRef({});
  const joinedCommunitiesRef = useRef(new Set());
  const userIsAdminRef = useRef(false);
  useEffect(() => {
    usersRef.current = users;
    joinedCommunitiesRef.current = new Set(user?.joinedCommunities || []);
    userIsAdminRef.current = Boolean(user?.isAdmin);
  });

  const fetchAllDataRef = useRef(null);
  const refreshData = async () => {
    if (fetchAllDataRef.current) {
      await fetchAllDataRef.current({ silent: true });
    }
  };

  // Supabase Real-time Setup & Initial Fetch
  useEffect(() => {
    let isMounted = true;
    const ALEX_ID = 'a31edbf0-db87-4a32-b108-c13d365adbf8';

    const hydrateCommunities = (commsData, memData) => {
      let comms = commsData.map(c => {
        if (c.id === 'more-leaders-network') {
          return {
            ...c,
            name: (c.name && c.name !== 'more community Network' && c.name !== 'The More. Community Leaders Network')
              ? c.name
              : 'More Community Leaders Network',
            leader_id: c.leader_id || ALEX_ID
          };
        }
        return c;
      });

      // Ensure Leaders Network is in state (and seed DB if missing)
      if (!comms.find(c => c.id === 'more-leaders-network')) {
        const leadersComm = {
           id: 'more-leaders-network',
           name: 'More Community Leaders Network',
           description: 'A private space for More Community leaders to collaborate, share tips, and organize cross-community events.',
           tags: ['leadership', 'network'],
           image: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80',
           category: 'leadership',
           leader_id: ALEX_ID,
           is_private: true
        };
        comms.push(leadersComm);
        if (authUser?.email && ['msf199@hotmail.com', 'mattfenton123@gmail.com', 'matthewfenton123@gmail.com', 'matt@inspiredventures.co.uk', 'alex@morecommunity.co.uk', 'matt@morecommunity.app', 'alex@morecommunity.app'].includes(authUser.email.toLowerCase())) {
          supabase.auth.getSession().then(({ data: { session } }) => {
            if (session?.access_token) {
              ensureLeadersNetworkAction(session.access_token).catch(e => console.error("Error ensuring leaders network:", e));
            }
          }).catch(() => {});
        }
      }

      const memberCountsMap = {};
      if (memData) {
        memData.forEach(m => {
          if (m.community_id && !String(m.community_id).startsWith('_')) {
            memberCountsMap[m.community_id] = (memberCountsMap[m.community_id] || 0) + 1;
          }
        });
      }

      setCommunities(comms.map((c) => {
        let storedGuidelines = [];
        if (Array.isArray(c.guidelines) && c.guidelines.length > 0) {
          storedGuidelines = c.guidelines;
        } else if (typeof window !== 'undefined') {
          try {
            const raw = localStorage.getItem(`more_community_guidelines_${c.id}`);
            if (raw) storedGuidelines = JSON.parse(raw);
          } catch (e) {}
        }

        const count = memberCountsMap[c.id] || (c.leader_id ? 1 : 1);

        const rawTags = Array.isArray(c.tags) ? c.tags : [];
        const cfgTag = rawTags.find(t => typeof t === 'string' && t.startsWith('__cfg:'));
        const visibleTags = rawTags.filter(t => !(typeof t === 'string' && t.startsWith('__cfg:')));
        const tagSettingsObj = {};
        if (cfgTag) {
          cfgTag.replace('__cfg:', '').split(',').forEach(pair => {
            const [k, v] = pair.split('=');
            if (k === 'chapters') tagSettingsObj.allow_chapters = v === '1' || v === 'true';
            if (k === 'pitches') tagSettingsObj.accepts_pitches = v === '1' || v === 'true';
            if (k === 'carpool') tagSettingsObj.allow_carpool = v === '1' || v === 'true';
            if (k === 'guests') tagSettingsObj.allow_guests = v === '1' || v === 'true';
            if (k === 'member_groups') tagSettingsObj.allow_member_groups = v === '1' || v === 'true';
            if (k === 'parent') tagSettingsObj.parent_community_id = v;
            if (k === 'status') tagSettingsObj.chapter_status = v;
            if (k === 'royalty') tagSettingsObj.chapter_royalty = Number(v);
            if (k === 'umbrella_pli') tagSettingsObj.umbrella_pli_covers_chapters = v === '1' || v === 'true';
            if (k === 'mode' && (v === 'hosted' || v === 'directory' || v === 'draft')) tagSettingsObj.listing_mode = v;
          });
        }

        const rawLinks = Array.isArray(c.external_links) ? c.external_links : [];
        const dbSettingsObj = rawLinks.find(item => item && item.__type === 'community_settings') || {};
        const waiverSigEntry = rawLinks.find(item => item && item.__type === 'waiver_signatures') || {};
        const crewPlansEntry = rawLinks.find(item => item && item.__type === 'event_crew_plans') || {};
        const handoverInviteEntry = rawLinks.find(item => item && item.__type === 'handover_invite') || null;
        const cleanExternalLinks = rawLinks.filter(
          item => !item || (item.__type !== 'community_settings' && item.__type !== 'waiver_signatures' && item.__type !== 'event_crew_plans' && item.__type !== 'handover_invite')
        );

        let localSettingsObj = {};
        if (typeof window !== 'undefined') {
          try {
            const rawSettings = localStorage.getItem(`more_community_settings_${c.id}`);
            if (rawSettings) localSettingsObj = JSON.parse(rawSettings);
          } catch (e) {}
        }

        // Priority: localSettingsObj (latest on this device) + tagSettingsObj / dbSettingsObj (persisted in Supabase)
        const mergedSettings = { ...localSettingsObj, ...dbSettingsObj, ...tagSettingsObj };
        const defaultAllowChapters = c.id === 'more-leaders-network' ? false : true;
        const allowChaptersVal = mergedSettings.allow_chapters !== undefined
          ? Boolean(mergedSettings.allow_chapters)
          : (c.allow_chapters !== undefined ? Boolean(c.allow_chapters) : defaultAllowChapters);
        const acceptsPitchesVal = mergedSettings.accepts_pitches !== undefined
          ? Boolean(mergedSettings.accepts_pitches)
          : (c.accepts_pitches !== undefined ? Boolean(c.accepts_pitches) : (c.id === 'more-leaders-network' ? false : true));
        const allowCarpoolVal = mergedSettings.allow_carpool !== undefined
          ? Boolean(mergedSettings.allow_carpool)
          : (c.allow_carpool !== undefined ? Boolean(c.allow_carpool) : true);
        const allowGuestsVal = mergedSettings.allow_guests !== undefined
          ? Boolean(mergedSettings.allow_guests)
          : (c.allow_guests !== undefined ? Boolean(c.allow_guests) : true);
        const allowMemberGroupsVal = mergedSettings.allow_member_groups !== undefined
          ? Boolean(mergedSettings.allow_member_groups)
          : (c.allow_member_groups !== undefined ? Boolean(c.allow_member_groups) : true);

        return {
          ...c, // pass through public columns from Supabase
          ...(ledCommunitySecretsRef.current[c.id] || {}),
          external_links: cleanExternalLinks,
          _handover_invite_entry: handoverInviteEntry,
          waiver_signatures: waiverSigEntry.byUser && typeof waiverSigEntry.byUser === 'object' ? waiverSigEntry.byUser : {},
          event_crew_plans: {
            ...(crewPlansEntry.byEvent && typeof crewPlansEntry.byEvent === 'object' ? crewPlansEntry.byEvent : {}),
            ...(crewPlansByCommRef.current[c.id] || {}),
          },
          enabled_modules: Array.isArray(mergedSettings.enabled_modules) ? mergedSettings.enabled_modules : [],
          require_waiver: Boolean(mergedSettings.require_waiver),
          waiver_text: mergedSettings.waiver_text || '',
          safeguarding_enabled: Boolean(mergedSettings.safeguarding_enabled),
          safeguarding_lead_name: mergedSettings.safeguarding_lead_name || '',
          show_helpline_footer: Boolean(mergedSettings.show_helpline_footer),
          first_timer_rhythm: Array.isArray(mergedSettings.first_timer_rhythm) ? mergedSettings.first_timer_rhythm : [],
          first_timer_kit: Array.isArray(mergedSettings.first_timer_kit) ? mergedSettings.first_timer_kit : [],
          support_enabled: Boolean(mergedSettings.support_enabled),
          donate_url: mergedSettings.donate_url || '',
          shop_url: mergedSettings.shop_url || '',
          support_pitch: mergedSettings.support_pitch || '',
          logo_url: mergedSettings.logo_url || '',
          allow_chapters: allowChaptersVal,
          allowChapters: allowChaptersVal,
          chapters_invite_only: Boolean(mergedSettings.chapters_invite_only),
          chapter_application_note: mergedSettings.chapter_application_note || '',
          accepts_pitches: acceptsPitchesVal,
          allow_carpool: allowCarpoolVal,
          allowCarpool: allowCarpoolVal,
          allow_guests: allowGuestsVal,
          allowGuests: allowGuestsVal,
          allow_member_groups: allowMemberGroupsVal,
          allowMemberGroups: allowMemberGroupsVal,
          parent_community_id: mergedSettings.parent_community_id || c.parent_community_id || null,
          chapter_status: mergedSettings.chapter_status || (mergedSettings.parent_community_id || c.parent_community_id ? 'pending_approval' : 'approved'),
          chapter_royalty: mergedSettings.chapter_royalty !== undefined && !Number.isNaN(Number(mergedSettings.chapter_royalty)) ? Number(mergedSettings.chapter_royalty) : 5,
          umbrella_pli_covers_chapters: Boolean(mergedSettings.umbrella_pli_covers_chapters),
          listing_mode: mergedSettings.listing_mode === 'draft' || mergedSettings.listing_mode === 'directory' ? mergedSettings.listing_mode : 'hosted',
          organiser_display_label: mergedSettings.organiser_display_label || '',
          external_join_url: mergedSettings.external_join_url || '',
          directory_click_count: Math.max(0, Number(mergedSettings.directory_click_count) || 0),
          cover_brand_kit: mergedSettings.cover_brand_kit || c.cover_brand_kit || null,
          members: count,
          memberCount: count,
          guidelines: storedGuidelines,
          tags: visibleTags,
          image: c.image || c.cover_image, // support both column names
          category: visibleTags.length > 0 ? visibleTags[0] : 'All',
          metrics: { members: count, cost: c.cost || 'Free', eventsRun: 0 },
          colors: ['#3b82f6', '#EB5738'], // fallback gradient
          highlights: Array.isArray(c.highlights) ? c.highlights : []
        };
      }));
    };

    const hydrateEvents = (evData) => {
      setEvents(evData.map(e => ({
        id: e.id,
        communityId: e.community_id,
        collabCommunityIds: e.cohost_community_ids || [],
        pendingCollabCommunityIds: e.pending_cohost_community_ids || [],
        title: e.title,
        description: e.description || '',
        date: e.date,
        time: e.time,
        location: e.location,
        image: e.image,
        attendees: e.attendees,
        status: e.status || 'published',
        maxCapacity: e.max_capacity || null,
        ticketPrice: e.ticket_price || 0,
        meetingPoint: e.meeting_point || '',
        itinerary: e.itinerary || '',
        whatToBring: e.what_to_bring || '',
        activityLevel: e.activity_level || 'All Levels',
        profitShareEnabled: e.profit_share_enabled || false,
        profitShareAmount: e.profit_share_amount || 0,
        requireApproval: Boolean(e.require_approval || (e.description && e.description.includes('[Host Approval Required]'))),
        requireEmergencyContact: Boolean(e.require_emergency_contact || (e.description && e.description.includes('[Emergency Contact Required]'))),
        rsvpQuestion: e.rsvp_question || (e.description?.match(/\[RSVP Question: ([^\]]+)\]/)?.[1] || ''),
          whatsappGroup: e.whatsapp_group || (e.description?.match(/\[WhatsApp: ([^\]]+)\]/)?.[1] || ''),
        allowCarpool: e.allow_carpool !== undefined ? Boolean(e.allow_carpool) : (e.description && e.description.includes('[Carpool: disabled]') ? false : true),
        allowGuests: e.allow_guests !== undefined ? Boolean(e.allow_guests) : (e.description && e.description.includes('[Guests: disabled]') ? false : true),
        galleryImages: Array.isArray(e.gallery_images) ? e.gallery_images : (Array.isArray(e.galleryImages) ? e.galleryImages : []),
        createdAt: e.created_at
      })));
    };

    const hydrateCarpools = (cpData, cpPassData, usersList) => {
      const syncedCarpools = buildCarpoolsByEvent(cpData, cpPassData || [], usersList || []);
      setCarpools(syncedCarpools);
      if (typeof window !== 'undefined') {
        try {
          Object.entries(syncedCarpools).forEach(([evId, list]) => {
            localStorage.setItem(`more_event_carpools_${evId}`, JSON.stringify(list));
          });
        } catch (e) {}
      }
    };

    const hydrateEventComments = (evCommentsData, usersList) => {
      const syncedComments = buildEventCommentsByEvent(evCommentsData, usersList || []);
      setEventComments(syncedComments);
      if (typeof window !== 'undefined') {
        try {
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (key && key.startsWith('more_event_comments_')) {
              const evId = key.replace('more_event_comments_', '');
              if (!syncedComments[evId]) localStorage.removeItem(key);
            }
          }
          Object.entries(syncedComments).forEach(([evId, list]) => {
            localStorage.setItem(`more_event_comments_${evId}`, JSON.stringify(list));
          });
        } catch (e) {}
      }
    };

    const hydrateEventRsvps = (rsvpData) => {
      const rsvpMap = {};
      rsvpData.forEach(r => {
        if (!rsvpMap[r.event_id]) rsvpMap[r.event_id] = [];
        let guestName = r.guest_name || null;
        let answer = r.answer || null;
        let refBy = r.referred_by || null;
        if (r.referred_by?.startsWith('meta:')) {
          const parts = r.referred_by.replace('meta:', '').split(';;');
          for (const p of parts) {
            if (p.startsWith('guest:')) guestName = p.replace('guest:', '');
            if (p.startsWith('ans:')) answer = p.replace('ans:', '');
            if (p.startsWith('ref:')) refBy = p.replace('ref:', '');
          }
        }
        rsvpMap[r.event_id].push({
          userId: r.user_id,
          status: r.status,
          referredBy: refBy,
          guestName: guestName,
          answer: answer,
          ticketType: r.ticket_type || 'free',
          paymentStatus: r.payment_status || 'unpaid',
          payment_status: r.payment_status || 'unpaid',
          hasStripeSession: Boolean(r.stripe_session_id && String(r.stripe_session_id).startsWith('cs_')),
          checkedIn: Boolean(r.checked_in || r.checkedIn),
          createdAt: r.created_at || null
        });
      });
      setEventRsvps(rsvpMap);
    };

    const hydrateMemberships = (memData) => {
      const memMap = {};
      memData.forEach(m => {
        if (!m.community_id || String(m.community_id).startsWith('_')) return;
        if (!memMap[m.community_id]) memMap[m.community_id] = [];
        memMap[m.community_id].push({ userId: m.user_id, role: m.role, joinedAt: m.created_at || m.joined_at || null, createdAt: m.created_at || null });
      });

      // Ensure Alex is always registered as Leader in more-leaders-network
      if (!memMap['more-leaders-network']) memMap['more-leaders-network'] = [];
      if (!memMap['more-leaders-network'].some(m => m.userId === ALEX_ID)) {
        memMap['more-leaders-network'].push({ userId: ALEX_ID, role: 'Leader' });
      }

      // --- Leaders Network Auto-Join Logic ---
      if (authUser?.id && user?.ledCommunities?.length > 0) {
        if (!memMap['more-leaders-network']) memMap['more-leaders-network'] = [];

        // If they aren't in the network yet, add them optimistically and in DB
        if (!memMap['more-leaders-network'].some(m => m.userId === authUser.id)) {
          memMap['more-leaders-network'].push({ userId: authUser.id, role: 'Member' });

          // Fire and forget join action
          joinCommunityAction(authUser.id, 'more-leaders-network', session?.access_token)
            .catch(e => console.error('Failed auto-join Leaders Network:', e));

          // Also ensure it's in their local user profile joined list
          if (!user.joinedCommunities.includes('more-leaders-network')) {
            user.joinedCommunities.push('more-leaders-network');
          }
        }
      }

      setCommunityMemberships(memMap);
    };

    const fetchAllData = async ({ silent = false } = {}) => {
      if (!silent) setIsLoading(true);

      // Batch 1 (Critical Path — 5 core tables needed for immediate first paint; events bounded to recent 90d + upcoming)
      const ninetyDaysAgoIso = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const [usersRes, commsRes, evRes, rsvpRes, memRes] =
        await Promise.all([
          supabase.from('users').select(PUBLIC_USER_COLUMNS),
          supabase.from('communities').select(PUBLIC_COMMUNITY_COLUMNS),
          supabase.from('events').select(PUBLIC_EVENT_COLUMNS).gte('date', ninetyDaysAgoIso),
          supabase.from('event_rsvps').select(PUBLIC_EVENT_RSVP_COLUMNS),
          supabase.from('community_memberships').select('*'),
        ]);
      if (!isMounted) return;

      // Process critical results
      if (usersRes.data) {
        const privMe = privateUserFieldsRef.current;
        const processedUsers = usersRes.data.map(rawU => {
          const u = unpackUserWithProfileMeta(rawU);
          const withPriv = privMe && u.id === privMe.id
            ? {
                ...u,
                dob: privMe.dob,
                calendar_token: privMe.calendar_token,
                emergencyContactName: privMe.emergency_contact_name ?? u.emergencyContactName ?? '',
                emergencyContactPhone: privMe.emergency_contact_phone ?? u.emergencyContactPhone ?? '',
              }
            : u;
          if (withPriv.id === ALEX_ID) {
            const alexName = (withPriv.name === 'alex@morecommunity.app' || !withPriv.name) ? 'Alex' : withPriv.name;
            return {
              ...withPriv,
              name: alexName,
              avatar: resolveUserAvatar({ ...withPriv, name: alexName }),
              role: 'Leader'
            };
          }
          return { ...withPriv, avatar: resolveUserAvatar(withPriv) };
        });
        if (!processedUsers.some(u => u.id === ALEX_ID)) {
          processedUsers.push({
            id: ALEX_ID,
            name: 'Alex',
            role: 'Leader',
            avatar: getDefaultAvatar('Alex'),
            bio: 'Community Leader & Founder at More Community.',
            onboarded: true
          });
        }
        usersRef.current = processedUsers;
        setUsers(processedUsers);
      }

      if (commsRes.data) hydrateCommunities(commsRes.data, memRes?.data || null);
      if (evRes.data) hydrateEvents(evRes.data);
      if (rsvpRes.data) hydrateEventRsvps(rsvpRes.data);
      if (memRes.data) hydrateMemberships(memRes.data);

      // Unblock UI immediately once critical tables are loaded!
      setIsLoading(false);

      // Experiences marketplace is paused while multi-supplier catalog is prepared
      setExperiences(initialExperiences);

      // Batch 2 (Non-blocking background hydration of secondary tables + crew shifts + live sponsors + auth notifications)
      const rawUsersList = usersRes?.data || usersRef.current;
      Promise.all([
        supabase.from('channels').select('*'),
        supabase.from('reviews').select('*'),
        supabase.from('polls').select('*'),
        supabase.from('poll_votes').select('*'),
        supabase.from('event_carpools').select('*'),
        supabase.from('event_carpool_passengers').select('*'),
        supabase.from('event_comments').select('*'),
        supabase.from('sponsors').select(PUBLIC_SPONSOR_COLUMNS),
        supabase.from('sponsorship_assignments').select('*'),
        supabase.from('prescribing_links').select('*').order('created_at', { ascending: false }),
        supabase.from('event_crew_plans').select('event_id, community_id, roles, tasks, updated_at'),
        supabase.from('event_crew_signups').select('event_id, community_id, role_id, user_id, user_name, signed_up_at'),
      ])
        .then(([chanRes, revRes, pollsRes, pollVotesRes, cpRes, cpPassRes, evCommentsRes, sponsorsRes, assignRes, rxLinksRes, crewPlansRes, crewSignupsRes]) => {
          if (!isMounted) return;
          if (chanRes && !chanRes.error && Array.isArray(chanRes.data)) {
            setChannels(chanRes.data.map(parseChannel).filter(Boolean));
          }
          if (revRes && revRes.data) setReviews(revRes.data);
          if (pollsRes && pollsRes.data) setPolls(pollsRes.data);
          if (pollVotesRes && pollVotesRes.data) {
            const pVotes = {};
            pollVotesRes.data.forEach(pv => {
              if (!pVotes[pv.poll_id]) pVotes[pv.poll_id] = [];
              pVotes[pv.poll_id].push(pv);
            });
            setPollVotes(pVotes);
          }
          if (cpRes && !cpRes.error && Array.isArray(cpRes.data)) {
            hydrateCarpools(cpRes.data, cpPassRes && !cpPassRes.error ? cpPassRes.data : [], rawUsersList);
          }
          if (evCommentsRes && !evCommentsRes.error && Array.isArray(evCommentsRes.data)) {
            hydrateEventComments(evCommentsRes.data, rawUsersList);
          }
          if (sponsorsRes && !sponsorsRes.error && Array.isArray(sponsorsRes.data)) {
            setSponsors(
              sponsorsRes.data
                .filter((s) => s.status !== 'cancelled')
                .map((s) => ({
                  ...s,
                  heroImage: s.hero_image || s.heroImage || '',
                  ctaText: s.cta_text || s.ctaText || '',
                  ctaUrl: s.cta_url || s.ctaUrl || s.url || '',
                }))
            );
          }
          if (assignRes && !assignRes.error && Array.isArray(assignRes.data)) {
            setSponsorshipAssignments(assignRes.data);
          }
          if (rxLinksRes && !rxLinksRes.error && Array.isArray(rxLinksRes.data)) {
            setPrescribingLinks(
              rxLinksRes.data.map((row) => ({
                id: row.id,
                name: row.label,
                label: row.label,
                communityId: row.community_id || null,
                uses: Number(row.uses || 0),
                created: row.created_at ? String(row.created_at).slice(0, 10) : '',
              }))
            );
          }
          if (crewPlansRes && !crewPlansRes.error && Array.isArray(crewPlansRes.data) && crewPlansRes.data.length > 0) {
            const signupsByEventRole = {};
            (crewSignupsRes?.data || []).forEach((s) => {
              if (!s?.event_id || !s?.role_id || !s?.user_id) return;
              const k = `${s.event_id}::${s.role_id}`;
              if (!signupsByEventRole[k]) signupsByEventRole[k] = [];
              signupsByEventRole[k].push({
                userId: s.user_id,
                name: s.user_name || 'Volunteer',
                signedUpAt: s.signed_up_at || new Date().toISOString(),
              });
            });
            const byComm = {};
            crewPlansRes.data.forEach((row) => {
              if (!row?.community_id || !row?.event_id) return;
              if (!byComm[row.community_id]) byComm[row.community_id] = {};
              byComm[row.community_id][row.event_id] = {
                roles: (Array.isArray(row.roles) ? row.roles : []).map((r) => ({
                  ...r,
                  volunteers: signupsByEventRole[`${row.event_id}::${r.id}`] || [],
                })),
                tasks: Array.isArray(row.tasks) ? row.tasks : [],
                updatedAt: row.updated_at || new Date().toISOString(),
              };
            });
            crewPlansByCommRef.current = byComm;
            setCommunities((prev) =>
              prev.map((c) =>
                byComm[c.id]
                  ? { ...c, event_crew_plans: { ...(c.event_crew_plans || {}), ...byComm[c.id] } }
                  : c
              )
            );
          }
        })
        .catch((err) => console.warn('Background secondary batch error:', err));

      if (authUser?.id) {
        refreshPartnerProposals();
        Promise.all([
          supabase
            .from('notifications')
            .select('*')
            .eq('user_id', authUser.id)
            .order('created_at', { ascending: false }),
          supabase
            .from('chat_read_receipts')
            .select('*')
            .eq('user_id', authUser.id),
          supabase.rpc('get_my_private_user_fields'),
          supabase.rpc('get_my_led_community_secrets'),
          supabase.rpc('get_my_emergency_contact'),
          supabase.rpc('get_my_accessible_waiver_signatures'),
          supabase.rpc('get_my_accessible_community_private_meta'),
          supabase.rpc('get_my_accessible_rsvp_private_fields'),
        ])
          .then(([notifRes, readRes, privUserRes, ledSecretsRes, ecRes, waiverSigsRes, commPrivMetaRes, rsvpPrivRes]) => {
            if (!isMounted) return;
            if (!notifRes.error && notifRes.data) {
              setNotifications(notifRes.data);
            }
            if (!readRes.error && readRes.data) {
              setChatReadReceipts(readRes.data);
            }
            const privRow = Array.isArray(privUserRes?.data) ? privUserRes.data[0] : privUserRes?.data;
            const ecRow = Array.isArray(ecRes?.data) ? ecRes.data[0] : ecRes?.data;
            if ((!privUserRes?.error && privRow?.id) || (!ecRes?.error && ecRow?.id)) {
              const targetId = privRow?.id || ecRow?.id;
              const mergedPriv = {
                ...(privateUserFieldsRef.current || {}),
                ...(privRow || {}),
                ...(ecRow ? {
                  emergency_contact_name: ecRow.emergency_contact_name || '',
                  emergency_contact_phone: ecRow.emergency_contact_phone || '',
                } : {}),
              };
              privateUserFieldsRef.current = mergedPriv;
              setUsers(prev => prev.map(u => (
                u.id === targetId
                  ? {
                      ...u,
                      dob: mergedPriv.dob ?? u.dob,
                      calendar_token: mergedPriv.calendar_token ?? u.calendar_token,
                      emergencyContactName: mergedPriv.emergency_contact_name ?? u.emergencyContactName ?? '',
                      emergencyContactPhone: mergedPriv.emergency_contact_phone ?? u.emergencyContactPhone ?? '',
                    }
                  : u
              )));
            }
            if (!ledSecretsRes?.error && Array.isArray(ledSecretsRes.data)) {
              const secretsMap = {};
              ledSecretsRes.data.forEach(row => {
                if (row?.id) secretsMap[row.id] = row;
              });
              ledCommunitySecretsRef.current = secretsMap;
              if (Object.keys(secretsMap).length > 0) {
                setCommunities(prev => prev.map(c => (
                  secretsMap[c.id] ? { ...c, ...secretsMap[c.id] } : c
                )));
              }
            }
            // Merge RLS-scoped waiver signatures & private community metadata (only for caller + led clubs)
            const waiversByComm = {};
            if (!waiverSigsRes?.error && Array.isArray(waiverSigsRes.data)) {
              waiverSigsRes.data.forEach((row) => {
                if (!row?.community_id || !row?.user_id) return;
                if (!waiversByComm[row.community_id]) waiversByComm[row.community_id] = {};
                waiversByComm[row.community_id][row.user_id] = {
                  signed_at: row.signed_at,
                  name: row.name,
                  typed_name: row.typed_name,
                  photo_opt_out: Boolean(row.photo_opt_out),
                  waiver_version: row.waiver_version || 'v1',
                };
              });
            }
            const privMetaByComm = {};
            if (!commPrivMetaRes?.error && Array.isArray(commPrivMetaRes.data)) {
              commPrivMetaRes.data.forEach((row) => {
                if (row?.community_id) privMetaByComm[row.community_id] = row;
              });
            }
            if (Object.keys(waiversByComm).length > 0 || Object.keys(privMetaByComm).length > 0) {
              setCommunities((prev) =>
                prev.map((c) => {
                  const nextWaivers = waiversByComm[c.id];
                  const nextPriv = privMetaByComm[c.id];
                  if (!nextWaivers && !nextPriv) return c;
                  return {
                    ...c,
                    ...(nextWaivers ? { waiver_signatures: { ...(c.waiver_signatures || {}), ...nextWaivers } } : {}),
                    ...(nextPriv?.chapter_application_note ? { chapter_application_note: nextPriv.chapter_application_note } : {}),
                    ...(nextPriv?.has_active_handover !== undefined ? { has_active_handover: Boolean(nextPriv.has_active_handover) } : {}),
                  };
                })
              );
            }
            // Merge RLS-scoped private RSVP answers & payment status (only for caller + led events)
            if (!rsvpPrivRes?.error && Array.isArray(rsvpPrivRes.data) && rsvpPrivRes.data.length > 0) {
              const privByKey = new Map();
              rsvpPrivRes.data.forEach((row) => {
                if (row?.event_id && row?.user_id) {
                  privByKey.set(`${row.event_id}::${row.user_id}`, row);
                }
              });
              setEventRsvps((prev) => {
                const next = { ...prev };
                Object.keys(next).forEach((evId) => {
                  let changed = false;
                  const updatedList = (next[evId] || []).map((r) => {
                    const hit = privByKey.get(`${evId}::${r.userId}`);
                    if (!hit) return r;
                    changed = true;
                    const ps = hit.payment_status || r.paymentStatus || 'unpaid';
                    return {
                      ...r,
                      answer: hit.answer ?? r.answer ?? null,
                      paymentStatus: ps,
                      payment_status: ps,
                      hasStripeSession: r.hasStripeSession || (ps === 'paid' && r.ticketType === 'paid'),
                    };
                  });
                  if (changed) next[evId] = updatedList;
                });
                return next;
              });
            }
          })
          .catch((err) => console.warn('Background auth batch error:', err));
      } else {
        privateUserFieldsRef.current = null;
        ledCommunitySecretsRef.current = {};
      }
    };

    fetchAllDataRef.current = fetchAllData;
    fetchAllData();

    // Safe notification helper  -  uses Service Worker on mobile, falls back to Notification API
    const showSafeNotification = async (title, options = {}) => {
      try {
        if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
          const registration = await navigator.serviceWorker.ready;
          await registration.showNotification(title, { icon: '/logo.png', badge: '/logo.png', ...options });
        } else {
          new Notification(title, { icon: '/logo.png', ...options });
        }
      } catch (e) { /* Notification not supported */ }
    };

    // Automated reminders are handled server-side by /api/cron/reminders so users never receive duplicates.

    // Realtime Subscriptions
    const subMessages = supabase.channel('public:messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
        const isMember = joinedCommunitiesRef.current.has(payload.new?.community_id);
        if (!userIsAdminRef.current && !isMember) return;
        setMessages(prev => {
          if (prev.find(m => m.id === payload.new.id)) return prev;
          // Fire browser notification only for joined communities when message is from someone else
          if (authUser?.id && isMember && payload.new.author_id !== authUser.id && 'Notification' in window && Notification.permission === 'granted') {
            showSafeNotification('New message in More Community', {
              body: payload.new.text?.substring(0, 100) || 'New message',
            });
          }
          return [...prev, {
            id: payload.new.id,
            communityId: payload.new.community_id,
            channel: payload.new.channel,
            authorId: payload.new.author_id,
            text: payload.new.text,
            image: payload.new.image,
            timestamp: payload.new.timestamp
          }];
        });
      })
      .subscribe();

    const subDMs = supabase.channel('public:direct_messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages' }, payload => {
        if (!authUser?.id || (payload.new.sender_id !== authUser.id && payload.new.receiver_id !== authUser.id)) return;
        setDirectMessages(prev => {
          if (prev.find(m => m.id === payload.new.id)) return prev;
          return [...prev, {
            id: payload.new.id,
            senderId: payload.new.sender_id,
            receiverId: payload.new.receiver_id,
            text: payload.new.text,
            image: payload.new.image,
            created_at: payload.new.created_at,
            timestamp: new Date(payload.new.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }];
        });
      })
      .subscribe();

    const subFeed = supabase.channel('public:feed_posts')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'feed_posts' }, payload => {
        setFeedPosts(prev => {
          if (prev.find(m => m.id === payload.new.id)) return prev;
          return [{
            id: payload.new.id,
            communityId: payload.new.community_id,
            authorId: payload.new.author_id,
            text: payload.new.text,
            media: payload.new.media,
            likes: payload.new.likes,
            comments: payload.new.comments,
            timestamp: payload.new.created_at
          }, ...prev];
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'feed_posts' }, payload => {
        setFeedPosts(prev => prev.map(p => p.id === payload.new.id ? {
          id: payload.new.id,
          communityId: payload.new.community_id,
          authorId: payload.new.author_id,
          text: payload.new.text,
          media: payload.new.media,
          likes: payload.new.likes,
          comments: payload.new.comments,
          timestamp: payload.new.created_at
        } : p));
      })
      .subscribe();
      
    const subReads = supabase.channel('public:chat_read_receipts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_read_receipts', filter: `user_id=eq.${authUser?.id}` }, payload => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          setChatReadReceipts(prev => {
            const exists = prev.find(r => r.user_id === payload.new.user_id && r.community_id === payload.new.community_id && r.channel_id === payload.new.channel_id);
            if (exists) return prev.map(r => r.id === payload.new.id ? payload.new : r);
            return [...prev, payload.new];
          });
        }
      })
      .subscribe();

    const subNotifs = supabase.channel('public:notifications')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${authUser?.id}` }, payload => {
        setNotifications(prev => {
          if (prev.find(n => n.id === payload.new.id)) return prev;
          if ('Notification' in window && Notification.permission === 'granted') {
            showSafeNotification(payload.new.title, { body: payload.new.message });
          }
          return [payload.new, ...prev];
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${authUser?.id}` }, payload => {
        setNotifications(prev => prev.map(n => n.id === payload.new.id ? payload.new : n));
      })
      .subscribe();

    // Debounced, table-scoped realtime refreshes (prevents 12-table refetch storms & loading flashes)
    let domainRefreshTimer = null;
    const pendingDomains = new Set();

    const flushDomainRefreshes = async () => {
      if (!isMounted || pendingDomains.size === 0) return;
      const domains = new Set(pendingDomains);
      pendingDomains.clear();
      try {
        const tasks = [];
        if (domains.has('events')) {
          tasks.push(
            Promise.all([
              supabase.from('events').select(PUBLIC_EVENT_COLUMNS),
              supabase.from('event_rsvps').select(PUBLIC_EVENT_RSVP_COLUMNS),
            ]).then(([evRes, rsvpRes]) => {
              if (!isMounted) return;
              if (!evRes.error && evRes.data) hydrateEvents(evRes.data);
              if (!rsvpRes.error && rsvpRes.data) hydrateEventRsvps(rsvpRes.data);
            })
          );
        }
        if (domains.has('communities')) {
          tasks.push(
            Promise.all([
              supabase.from('communities').select(PUBLIC_COMMUNITY_COLUMNS),
              supabase.from('community_memberships').select('*'),
            ]).then(([commsRes, memRes]) => {
              if (!isMounted) return;
              if (!commsRes.error && commsRes.data) hydrateCommunities(commsRes.data, memRes?.data || null);
              if (!memRes.error && memRes.data) hydrateMemberships(memRes.data);
            })
          );
        }
        if (domains.has('carpools')) {
          tasks.push(
            Promise.all([
              supabase.from('event_carpools').select('*'),
              supabase.from('event_carpool_passengers').select('*'),
            ]).then(([cpRes, cpPassRes]) => {
              if (!isMounted) return;
              if (!cpRes.error && Array.isArray(cpRes.data)) {
                hydrateCarpools(cpRes.data, !cpPassRes.error ? cpPassRes.data : [], usersRef.current);
              }
            })
          );
        }
        if (domains.has('comments')) {
          tasks.push(
            supabase.from('event_comments').select('*').then((evCommentsRes) => {
              if (!isMounted) return;
              if (!evCommentsRes.error && Array.isArray(evCommentsRes.data)) {
                hydrateEventComments(evCommentsRes.data, usersRef.current);
              }
            })
          );
        }
        await Promise.all(tasks);
      } catch (err) {
        console.warn('Scoped realtime refresh failed:', err);
      }
    };

    const scheduleDomainRefresh = (domain) => {
      pendingDomains.add(domain);
      if (domainRefreshTimer) clearTimeout(domainRefreshTimer);
      domainRefreshTimer = setTimeout(() => {
        domainRefreshTimer = null;
        flushDomainRefreshes();
      }, 1500);
    };

    const subOther = supabase.channel('public:other')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => scheduleDomainRefresh('events'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'community_memberships' }, () => scheduleDomainRefresh('communities'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'communities' }, () => scheduleDomainRefresh('communities'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_carpools' }, () => scheduleDomainRefresh('carpools'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_carpool_passengers' }, () => scheduleDomainRefresh('carpools'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_comments' }, () => scheduleDomainRefresh('comments'))
      .subscribe();

    return () => {
      isMounted = false;
      if (domainRefreshTimer) clearTimeout(domainRefreshTimer);
      supabase.removeChannel(subMessages);
      supabase.removeChannel(subDMs);
      supabase.removeChannel(subFeed);
      supabase.removeChannel(subReads);
      supabase.removeChannel(subNotifs);
      supabase.removeChannel(subOther);
    };
  }, [authUser]);

  // Actions
  const toggleUserRole = () => {
    // Deprecated. Role is now derived from database.
  };

  const canManageCommunity = (communityId) => {
    return user.ledCommunities?.includes(communityId) || user.isAdmin;
  };

  const saveItem = async (itemId) => {
    let next = [];
    setSavedItems(prev => {
      if (prev.includes(itemId)) {
        next = prev;
        return prev;
      }
      next = [...prev, itemId];
      if (typeof window !== 'undefined') localStorage.setItem('more_saved_items', JSON.stringify(next));
      return next;
    });
    
    if (user?.id && next.includes(itemId)) {
      const currentAp = user.affinityProfile || { tagScores: {}, likedCommunityIds: [], passedCommunityIds: [] };
      const newAp = { ...currentAp, savedEventIds: next };
      try {
        const { updateUserAction } = await import('../lib/actions');
        await updateUserAction(user.id, { affinityProfile: newAp }, session?.access_token);
      } catch(e) { console.error("Failed to sync saved items to DB", e); }
    }
  };

  const unsaveItem = async (itemId) => {
    let next = [];
    setSavedItems(prev => {
      next = prev.filter(id => id !== itemId);
      if (typeof window !== 'undefined') localStorage.setItem('more_saved_items', JSON.stringify(next));
      return next;
    });
    
    if (user?.id) {
      const currentAp = user.affinityProfile || { tagScores: {}, likedCommunityIds: [], passedCommunityIds: [] };
      const newAp = { ...currentAp, savedEventIds: next };
      try {
        const { updateUserAction } = await import('../lib/actions');
        await updateUserAction(user.id, { affinityProfile: newAp }, session?.access_token);
      } catch(e) { console.error("Failed to sync unsaved items to DB", e); }
    }
  };

  const joinCommunity = async (communityId, options = {}) => {
    if (!user?.id) throw new Error("Please sign in to join a community");
    if (user.joinedCommunities.includes(communityId)) return { pending: false };

    const targetComm = communities.find(c => c.id === communityId);
    const vis = String(targetComm?.visibility || (targetComm?.is_private ? 'private' : 'public')).toLowerCase();
    const hasInvite = Boolean(
      options?.inviteCode && String(options.inviteCode).trim().length > 0
    );
    const optimisticRole =
      !user.isAdmin && !hasInvite && (Boolean(targetComm?.require_approval) || vis === 'private')
        ? 'Pending'
        : 'Member';

    // Optimistic update (only if not invite-only without invite)
    const prevMems = communityMemberships[communityId] || [];
    if (vis !== 'invite-only' || hasInvite || user.isAdmin) {
      const tempMem = { userId: user.id, user_id: user.id, role: optimisticRole };
      setCommunityMemberships(prev => ({
        ...prev,
        [communityId]: [...(prev[communityId] || []).filter(m => (m.userId || m.user_id) !== user.id), tempMem]
      }));
    }

    try {
      const { data: { session: freshSession } } = await supabase.auth.getSession();
      const token = freshSession?.access_token || session?.access_token;
      const result = await joinCommunityAction(user.id, communityId, token, options);
      if (result && result.error) throw new Error(result.error);

      const finalRole = result?.pending ? 'Pending' : (result?.data?.role || 'Member');
      setCommunityMemberships(prev => ({
        ...prev,
        [communityId]: [
          ...(prev[communityId] || []).filter(m => (m.userId || m.user_id) !== user.id),
          { userId: user.id, user_id: user.id, role: finalRole }
        ]
      }));
      return { pending: finalRole === 'Pending', data: result?.data };
    } catch (err) {
      console.error(err);
      setCommunityMemberships(prev => ({
        ...prev,
        [communityId]: prevMems
      }));
      throw err;
    }
  };

  const respondCommunityJoinRequest = async (communityId, targetUserId, approve) => {
    const prevMems = communityMemberships[communityId] || [];
    setCommunityMemberships(prev => ({
      ...prev,
      [communityId]: approve
        ? (prev[communityId] || []).map(m => (m.userId === targetUserId || m.user_id === targetUserId) ? { ...m, role: 'Member' } : m)
        : (prev[communityId] || []).filter(m => (m.userId || m.user_id) !== targetUserId)
    }));
    try {
      const { data: { session: freshSession } } = await supabase.auth.getSession();
      const token = freshSession?.access_token || session?.access_token;
      const res = await respondCommunityJoinRequestAction(communityId, targetUserId, approve, token);
      if (res?.error) throw new Error(res.error);
      return res;
    } catch (err) {
      setCommunityMemberships(prev => ({ ...prev, [communityId]: prevMems }));
      throw err;
    }
  };

  const leaveCommunity = async (communityId) => {
    // Optimistic update
    const prevMems = communityMemberships[communityId] || [];
    setCommunityMemberships(prev => ({
      ...prev,
      [communityId]: prevMems.filter(m => m.userId !== user.id)
    }));

    try {
      const { data: { session: freshSession } } = await supabase.auth.getSession();
      const token = freshSession?.access_token || session?.access_token;
      const result = await leaveCommunityAction(user.id, communityId, token);
      if (result && result.error) throw new Error(result.error);
    } catch (err) {
      console.error(err);
      // Revert on failure
      setCommunityMemberships(prev => ({
        ...prev,
        [communityId]: prevMems
      }));
      throw err;
    }
  };

  const promoteMember = async (communityId, memberId, newRole) => {
    setCommunityMemberships(prev => {
      const commMembers = prev[communityId] || [];
      const exists = commMembers.some(m => m.userId === memberId || m.user_id === memberId);
      if (exists) {
        return {
          ...prev,
          [communityId]: commMembers.map(m => (m.userId === memberId || m.user_id === memberId) ? { ...m, role: newRole, userId: memberId, user_id: memberId } : m)
        };
      } else {
        return {
          ...prev,
          [communityId]: [...commMembers, { userId: memberId, user_id: memberId, role: newRole, communityId, community_id: communityId }]
        };
      }
    });
    try {
      await promoteMemberAction(communityId, memberId, newRole, session?.access_token);
    } catch (err) {
      console.error('Failed to promote member', err);
      throw err;
    }
  };

  const removeMember = async (communityId, memberId) => {
    if (isSimulating && simulatorReadOnly) {
      throw new Error('Read-Only Simulation Mode is active — tap "🔒 Safe" in the top bar to enable live writes.');
    }
    setCommunityMemberships(prev => {
      const commMembers = prev[communityId] || [];
      return {
        ...prev,
        [communityId]: commMembers.filter(m => m.userId !== memberId)
      };
    });
    try {
      await removeMemberAction(communityId, memberId, session?.access_token);
    } catch (err) {
      console.error('Failed to remove member', err);
    }
  };

  const sendMessage = async (communityId, channel, text, image = '') => {
    const tempId = 'temp-' + Date.now();
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newMessage = {
      id: tempId,
      communityId: communityId,
      channel: channel,
      authorId: user.id,
      text: text,
      image: image,
      timestamp: timestamp,
      created_at: new Date().toISOString()
    };

    setMessages(prev => [...prev, newMessage]);

    try {
      const { data, error } = await supabase.from('messages').insert([{
        community_id: communityId,
        channel: channel,
        author_id: user.id,
        text: text,
        image: image,
        timestamp: timestamp
      }]).select().single();
      
      if (error) throw error;
      
      setMessages(prev => {
        if (prev.some(m => m.id === data.id && m.id !== tempId)) {
          return prev.filter(m => m.id !== tempId);
        }
        return prev.map(m => m.id === tempId ? {
          ...m,
          id: data.id,
          created_at: data.created_at
        } : m);
      });
      
      // Auto-mark as read for sender
      markChatRead(communityId, channel);
    } catch (err) {
      console.error(err);
      setMessages(prev => prev.filter(m => m.id !== tempId));
    }
  };

  const sendDirectMessage = async (receiverId, text, image = '') => {
    const tempId = 'temp-' + Date.now();
    const newMessage = {
      id: tempId,
      senderId: user.id,
      receiverId: receiverId,
      text: text,
      image: image,
      created_at: new Date().toISOString(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    
    setDirectMessages(prev => [...prev, newMessage]);

    try {
      const token = await getActiveToken();
      const data = await sendDirectMessageAction(user.id, receiverId, text, image, null, token);

      setDirectMessages(prev => {
        if (prev.some(m => m.id === data.id && m.id !== tempId)) {
          return prev.filter(m => m.id !== tempId);
        }
        return prev.map(m => m.id === tempId ? {
          ...m,
          id: data.id,
          created_at: data.created_at,
          timestamp: new Date(data.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        } : m);
      });
      
      // Auto-mark as read for sender
      markChatRead(null, receiverId);
    } catch (err) {
      console.error(err);
      setDirectMessages(prev => prev.filter(m => m.id !== tempId));
      throw err;
    }
  };

  const markChatRead = async (communityId, channelId) => {
    if (!user.id) return;
    
    // Optimistic Update
    setChatReadReceipts(prev => {
      const exists = prev.find(r => r.community_id === communityId && r.channel_id === channelId);
      if (exists) {
        return prev.map(r => r.id === exists.id ? { ...r, last_read_at: new Date().toISOString() } : r);
      } else {
        return [...prev, { id: 'temp_'+Date.now(), user_id: user.id, community_id: communityId, channel_id: channelId, last_read_at: new Date().toISOString() }];
      }
    });

    const normCommId = communityId || null;
    const readIso = new Date().toISOString();
    try {
      if (!normCommId) {
        const { data: updatedRows, error: updateErr } = await supabase
          .from('chat_read_receipts')
          .update({ last_read_at: readIso })
          .eq('user_id', user.id)
          .is('community_id', null)
          .eq('channel_id', channelId)
          .select('id');
        if (updateErr) throw updateErr;
        if (!updatedRows || updatedRows.length === 0) {
          await supabase.from('chat_read_receipts').insert([{
            user_id: user.id,
            community_id: null,
            channel_id: channelId,
            last_read_at: readIso
          }]);
        }
      } else {
        await supabase.from('chat_read_receipts').upsert([{
          user_id: user.id,
          community_id: normCommId,
          channel_id: channelId,
          last_read_at: readIso
        }], { onConflict: 'user_id,community_id,channel_id' });
      }
    } catch (err) {
      console.error('Failed to mark read', err);
    }
  };

  const createFeedPost = async (communityId, text, media = null, isAnnouncement = false, isPinned = false) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { createFeedPostAction } = await import('../lib/actions');
      const res = await createFeedPostAction(
        communityId,
        session?.user?.id || user?.id,
        text,
        media,
        isAnnouncement,
        isPinned,
        session?.access_token
      );
      if (res?.error) throw new Error(res.error);
      return res?.data;
    } catch (err) {
      console.error(err);
      throw err;
    }
  };

  const likeFeedPost = async (postId) => {
    const post = feedPosts.find(p => p.id === postId);
    if (!post) return;
    
    const isLiked = Boolean(post.liked);
    const nextLiked = !isLiked;
    const increment = nextLiked ? 1 : -1;
    
    // Optimistic update
    setFeedPosts(prev => prev.map(p => p.id === postId ? { ...p, likes: Math.max(0, (p.likes || 0) + increment), liked: nextLiked } : p));
    
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { toggleFeedPostLikeAction } = await import('../lib/actions');
      const res = await toggleFeedPostLikeAction(postId, session?.user?.id, nextLiked, session?.access_token);
      if (res?.error) throw new Error(res.error);
      if (typeof res?.likes === 'number') {
        setFeedPosts(prev => prev.map(p => p.id === postId ? { ...p, likes: res.likes, liked: Boolean(res.liked) } : p));
      }
    } catch (err) {
      console.error(err);
      // Revert on failure
      setFeedPosts(prev => prev.map(p => p.id === postId ? { ...p, likes: Math.max(0, (p.likes || 0) - increment), liked: isLiked } : p));
    }
  };

  const createFeedComment = async (postId, text, communityId, mediaUrl = null) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { createFeedPostCommentAction } = await import('../lib/actions');
      await createFeedPostCommentAction(postId, communityId, session?.user?.id, text, mediaUrl, session?.access_token);
      setFeedPosts(prev => prev.map(p => p.id === postId ? { ...p, comments: (p.comments || 0) + 1 } : p));
    } catch (err) {
      console.error(err);
      throw err;
    }
  };


  const updateAttendeeStatus = async (eventId, attendeeUserId, newStatus) => {
    setEventRsvps(prev => {
      const currentList = prev[eventId] || [];
      let updatedList;
      if (newStatus === 'declined' || newStatus === 'not_going') {
        updatedList = currentList.filter(r => r.userId !== attendeeUserId);
      } else {
        const exists = currentList.some(r => r.userId === attendeeUserId);
        if (exists) {
          updatedList = currentList.map(r => r.userId === attendeeUserId ? { ...r, status: newStatus } : r);
        } else {
          updatedList = [...currentList, { userId: attendeeUserId, status: newStatus }];
        }
      }
      return { ...prev, [eventId]: updatedList };
    });

    try {
      let token = session?.access_token;
      if (!token) {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token;
      }
      await updateAttendeeStatusAction(eventId, attendeeUserId, newStatus, token);
    } catch (err) {
      console.error('updateAttendeeStatus error:', err);
      throw err;
    }
  };

  const rsvpToEvent = async (eventId, status, ticketType = 'free', referredBy = null, metadata = {}) => {
    const prevListSnapshot = eventRsvps[eventId] ? [...eventRsvps[eventId]] : [];
    // Optimistic update
    setEventRsvps(prev => {
      const eventRsvpsList = prev[eventId] || [];
      const existing = eventRsvpsList.find(r => r.userId === user.id);
      const updatedList = eventRsvpsList.filter(r => r.userId !== user.id);
      if (status === 'not_going' && (existing?.paymentStatus === 'paid' || existing?.payment_status === 'paid')) {
        updatedList.push({ ...existing, status: 'declined' });
      } else if (status !== 'not_going') {
        updatedList.push({
          ...existing,
          userId: user.id,
          status,
          ticketType,
          referredBy,
          guestName: metadata.guestName || null,
          answer: metadata.answer || null,
          createdAt: new Date().toISOString()
        });
      }
      return { ...prev, [eventId]: updatedList };
    });

    try {
      let token = session?.access_token;
      if (!token) {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token;
      }
      await rsvpToEventAction(user.id, eventId, status, ticketType, referredBy, token, metadata);
    } catch (err) {
      console.error('RSVP error:', err);
      setEventRsvps(prev => ({ ...prev, [eventId]: prevListSnapshot }));
      throw err;
    }
  };

  const addEventPhoto = async (eventId, photoFileOrFiles, onProgress = null) => {
    try {
      const fileList = Array.isArray(photoFileOrFiles)
        ? photoFileOrFiles
        : photoFileOrFiles instanceof FileList
          ? Array.from(photoFileOrFiles)
          : photoFileOrFiles
            ? [photoFileOrFiles]
            : [];
      if (fileList.length === 0) return [];

      let token = session?.access_token;
      if (!token) {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token;
      }

      const uploadedUrls = [];
      for (let i = 0; i < fileList.length; i++) {
        if (typeof onProgress === 'function') onProgress(i + 1, fileList.length);
        const url = await uploadImage(fileList[i], 'events');
        if (url) uploadedUrls.push(url);
      }
      if (uploadedUrls.length === 0) return [];

      await addEventPhotoAction(eventId, uploadedUrls, token);
      setEvents(prev => prev.map(e => {
        if (e.id === eventId) {
          const gallery = Array.isArray(e.galleryImages) ? e.galleryImages : [];
          return { ...e, galleryImages: [...gallery, ...uploadedUrls] };
        }
        return e;
      }));
      return fileList.length === 1 ? uploadedUrls[0] : uploadedUrls;
    } catch (err) {
      console.error('addEventPhoto error:', err);
      throw err;
    }
  };

  const updateCommunityProfile = (communityId, updates) => {
    setCommunities(communities.map(c => 
      c.id === communityId ? { ...c, ...updates } : c
    ));
    // In a full app, this would also POST to an update endpoint
  };

  const adminVerifyCommunity = async (communityId, isVerified) => {
    // Optimistic UI update
    setCommunities(prev => prev.map(c => c.id === communityId ? { ...c, verified: isVerified } : c));
    try {
      let token = session?.access_token;
      if (!token) {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token;
      }
      await adminVerifyCommunityAction(communityId, isVerified, token);
    } catch (err) {
      console.error('adminVerifyCommunity failed:', err);
      // Revert optimistic update on failure
      setCommunities(prev => prev.map(c => c.id === communityId ? { ...c, verified: !isVerified } : c));
      throw err;
    }
  };

  const broadcastNotification = async (communityId, title, message, targetUserIds = null, customLink = null) => {
    if (isSimulating && simulatorReadOnly) {
      throw new Error('Read-Only Simulation Mode is active — tap "🔒 Safe" in the top bar to send live broadcasts.');
    }
    let recipientIds = [];
    if (Array.isArray(targetUserIds) && targetUserIds.length > 0) {
      recipientIds = targetUserIds;
    } else {
      const members = communityMemberships[communityId] || [];
      recipientIds = members.map(m => m.userId || m.user_id).filter(Boolean);
    }
    const notifications = recipientIds.map(uid => ({
      user_id: uid,
      type: 'broadcast',
      title: title,
      message: message,
      link: customLink || `/community/${communityId}`,
      is_read: false
    }));
    
    if (notifications.length === 0) return;
    
    try {
      await broadcastNotificationAction(notifications, session?.access_token, communityId);
    } catch (err) {
      console.error('Broadcast failed:', err);
      throw err;
    }
  };

  const notifyCommunityLeaders = async (communityId, title, message, link = `/dashboard?tab=overview&community=${communityId}`, type = 'alert') => {
    try {
      const token = await getActiveToken();
      if (!token) return;
      await notifyCommunityLeadersAction(communityId, { title, message, link, type }, token);
    } catch (err) {
      console.error('notifyCommunityLeaders failed:', err);
    }
  };

  const platformBroadcast = async (title, message, targetUserIds = null) => {
    const recipients = Array.isArray(targetUserIds) && targetUserIds.length > 0
      ? users.filter(u => targetUserIds.includes(u.id))
      : users;
    const notifications = recipients.map(u => ({
      user_id: u.id,
      type: 'broadcast',
      title: title,
      message: message,
      link: Array.isArray(targetUserIds) ? '/dashboard' : '/app',
      is_read: false
    }));

    if (notifications.length === 0) return 0;
    
    try {
      await broadcastNotificationAction(notifications, session?.access_token);
      return notifications.length;
    } catch (err) {
      console.error('Platform broadcast failed:', err);
      throw err;
    }
  };

  const sendEventReminder = async (eventId, customMessage = null) => {
    if (isSimulating && simulatorReadOnly) {
      throw new Error('Read-Only Simulation Mode is active — tap "🔒 Safe" in the top bar to send live reminders.');
    }
    let token = session?.access_token;
    if (!token) {
      const { data: sessionData } = await supabase.auth.getSession();
      token = sessionData?.session?.access_token;
    }
    if (!token) throw new Error("Authentication required to send event reminders");
    return await sendEventReminderAction(eventId, customMessage, token);
  };

  // ─── Offline Trail Mode Check-in & Walk-In Queue ─────────────────────────
  const flushOfflineCheckinQueue = async () => {
    if (typeof window === 'undefined') return 0;
    try {
      const token = await getActiveToken();
      if (!token) return 0;

      let syncedCount = 0;

      // 1. Flush offline member check-ins
      const rawCheckins = localStorage.getItem('more_offline_checkin_queue');
      const checkinQueue = rawCheckins ? JSON.parse(rawCheckins) : [];
      if (Array.isArray(checkinQueue) && checkinQueue.length > 0) {
        const remainingCheckins = [];
        for (const item of checkinQueue) {
          try {
            const checkedVal = item.checkedIn !== undefined ? Boolean(item.checkedIn) : true;
            await checkInAttendeeAction(item.eventId, item.userId, checkedVal, token, {
              collectCash: Boolean(item.collectCash),
            });
            syncedCount++;
          } catch {
            remainingCheckins.push(item);
          }
        }
        localStorage.setItem('more_offline_checkin_queue', JSON.stringify(remainingCheckins));
      }

      // 2. Flush offline walk-in guest registrations recorded in RollCallModal
      const rawWalkIns = localStorage.getItem('more_offline_walkin_guest_queue');
      const walkInQueue = rawWalkIns ? JSON.parse(rawWalkIns) : [];
      let syncedWalkIns = 0;
      if (Array.isArray(walkInQueue) && walkInQueue.length > 0) {
        const remainingWalkIns = [];
        for (const item of walkInQueue) {
          try {
            const res = await fetch('/api/events/guest-rsvp', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify(item),
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            syncedCount++;
            syncedWalkIns++;
          } catch {
            remainingWalkIns.push(item);
          }
        }
        localStorage.setItem('more_offline_walkin_guest_queue', JSON.stringify(remainingWalkIns));
      }

      if (syncedWalkIns > 0 && typeof refreshData === 'function') {
        refreshData().catch(() => {});
      }
      return syncedCount;
    } catch (err) {
      console.warn('Could not flush offline checkin queue:', err);
      return 0;
    }
  };

  const checkInMember = async (eventId, userId, targetCheckedIn = null, options = {}) => {
    const collectCash = Boolean(options?.collectCash);
    let nextCheckedState = true;
    // 1. Instant optimistic in-memory check-in (also registers walk-ins who hadn't RSVP'd in advance!)
    setEventRsvps(prev => {
      const currentList = prev[eventId] || [];
      const existing = currentList.find(r => r.userId === userId);
      if (existing) {
        nextCheckedState = targetCheckedIn !== null ? Boolean(targetCheckedIn) : !existing.checkedIn;
        return {
          ...prev,
          [eventId]: currentList.map(r =>
            r.userId === userId
              ? {
                  ...r,
                  status: r.status === 'declined' ? 'going' : (r.status || 'going'),
                  checkedIn: nextCheckedState,
                  checked_in: nextCheckedState,
                  ...(collectCash ? { paymentStatus: 'paid', payment_status: 'paid', ticketType: 'paid' } : {}),
                }
              : r
          )
        };
      } else {
        nextCheckedState = targetCheckedIn !== null ? Boolean(targetCheckedIn) : true;
        return {
          ...prev,
          [eventId]: [
            ...currentList,
            {
              userId,
              status: 'going',
              ticketType: collectCash ? 'paid' : 'free',
              paymentStatus: collectCash ? 'paid' : 'unpaid',
              payment_status: collectCash ? 'paid' : 'unpaid',
              checkedIn: nextCheckedState,
              checked_in: nextCheckedState,
            }
          ]
        };
      }
    });

    // 2. Queue locally for zero-signal trail reliability
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('more_offline_checkin_queue');
        const queue = raw ? JSON.parse(raw) : [];
        const filtered = queue.filter(q => !(q.eventId === eventId && q.userId === userId));
        filtered.push({ eventId, userId, checkedIn: nextCheckedState, collectCash, scannedAt: Date.now() });
        localStorage.setItem('more_offline_checkin_queue', JSON.stringify(filtered));
      } catch (e) {}
    }

    // 3. Attempt direct server-verified sync if online (supports primary host, co-host leaders & self check-in)
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const token = await getActiveToken();
        if (token) {
          await checkInAttendeeAction(eventId, userId, nextCheckedState, token, { collectCash });
          if (typeof window !== 'undefined') {
            try {
              const raw = localStorage.getItem('more_offline_checkin_queue');
              const queue = raw ? JSON.parse(raw) : [];
              const filtered = queue.filter(q => !(q.eventId === eventId && q.userId === userId));
              localStorage.setItem('more_offline_checkin_queue', JSON.stringify(filtered));
            } catch (e) {}
          }
        }
      } catch (err) {
        console.warn('Network sync failed; item safely retained in offline trail queue:', err);
      }
    }
  };


  // ─── Carpool & Event Discussion State & Actions ──────────
  const [carpools, setCarpools] = useState({});
  const [eventComments, setEventComments] = useState({});

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const loaded = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('more_event_carpools_')) {
          const eventId = key.replace('more_event_carpools_', '');
          const raw = localStorage.getItem(key);
          if (raw) loaded[eventId] = JSON.parse(raw);
        }
      }
      if (Object.keys(loaded).length > 0) {
        setCarpools(loaded);
      }

      const loadedComments = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('more_event_comments_')) {
          const eventId = key.replace('more_event_comments_', '');
          const raw = localStorage.getItem(key);
          if (raw) loadedComments[eventId] = JSON.parse(raw);
        }
      }
      if (Object.keys(loadedComments).length > 0) {
        setEventComments(loadedComments);
      }
    } catch (e) {}
  }, []);

  const getActiveToken = async () => {
    try {
      const { data } = await supabase.auth.getSession();
      if (data?.session?.access_token) return data.session.access_token;
    } catch (e) {}
    return session?.access_token || null;
  };

  const offerCarpool = async (eventId, offerData) => {
    if (!user?.id) throw new Error('Please sign in to offer a carpool ride.');
    const newOffer = {
      id: `cp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      eventId,
      driverId: user.id,
      driverName: user?.name || 'Community Member',
      driverAvatar: resolveUserAvatar(user, 'Driver'),
      origin: offerData.origin,
      time: offerData.time,
      seatsTotal: Number(offerData.seatsTotal) || 3,
      seatsAvailable: Number(offerData.seatsTotal) || 3,
      passengers: [],
      flexibleOnRoute: Boolean(offerData.flexibleOnRoute),
      notes: offerData.notes || '',
      chipIn: offerData.chipIn || 'Free',
      createdAt: new Date().toISOString()
    };

    const previousList = carpools[eventId] || [];
    const nextList = [newOffer, ...previousList.filter(c => c.driverId !== user.id)];
    setCarpools(prev => {
      if (typeof window !== 'undefined') {
        try { localStorage.setItem(`more_event_carpools_${eventId}`, JSON.stringify(nextList)); } catch (e) {}
      }
      return { ...prev, [eventId]: nextList };
    });

    const token = await getActiveToken();
    if (token) {
      try {
        await offerCarpoolAction(eventId, newOffer, token);
      } catch (err) {
        setCarpools(prev => ({ ...prev, [eventId]: previousList }));
        throw err;
      }
    }
    return newOffer;
  };

  const reserveCarpoolSeat = async (eventId, carpoolId) => {
    if (!user?.id) throw new Error('Must be signed in to reserve a seat');
    let snapshot = [];
    setCarpools(prev => {
      let currentList = prev[eventId];
      if (!currentList && typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem(`more_event_carpools_${eventId}`);
          if (raw) currentList = JSON.parse(raw);
        } catch (e) {}
      }
      currentList = currentList || [];
      snapshot = currentList;

      const updated = currentList.map(c => {
        if (c.id === carpoolId) {
          const isAlreadyPassenger = (c.passengers || []).some(p => p.userId === user.id);
          if (isAlreadyPassenger) return c;
          if (c.seatsAvailable <= 0) return c;

          const newPassengers = [...(c.passengers || []), {
            userId: user.id,
            name: user.name || 'Community Member',
            avatar: resolveUserAvatar(user, 'Rider'),
            reservedAt: new Date().toISOString()
          }];
          return {
            ...c,
            passengers: newPassengers,
            seatsAvailable: Math.max(0, c.seatsTotal - newPassengers.length)
          };
        }
        return c;
      });

      if (typeof window !== 'undefined') {
        try { localStorage.setItem(`more_event_carpools_${eventId}`, JSON.stringify(updated)); } catch (e) {}
      }
      return { ...prev, [eventId]: updated };
    });

    const token = await getActiveToken();
    if (token) {
      try {
        await reserveCarpoolSeatAction(eventId, carpoolId, token);
      } catch (err) {
        setCarpools(prev => ({ ...prev, [eventId]: snapshot }));
        if (typeof window !== 'undefined') {
          try { localStorage.setItem(`more_event_carpools_${eventId}`, JSON.stringify(snapshot)); } catch (e) {}
        }
        throw err;
      }
    }
  };

  const cancelCarpoolSeat = async (eventId, carpoolId) => {
    if (!user?.id) return;
    let snapshot = [];
    setCarpools(prev => {
      let currentList = prev[eventId];
      if (!currentList && typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem(`more_event_carpools_${eventId}`);
          if (raw) currentList = JSON.parse(raw);
        } catch (e) {}
      }
      currentList = currentList || [];
      snapshot = currentList;

      const updated = currentList.map(c => {
        if (c.id === carpoolId) {
          const newPassengers = (c.passengers || []).filter(p => p.userId !== user.id);
          return {
            ...c,
            passengers: newPassengers,
            seatsAvailable: Math.max(0, c.seatsTotal - newPassengers.length)
          };
        }
        return c;
      });

      if (typeof window !== 'undefined') {
        try { localStorage.setItem(`more_event_carpools_${eventId}`, JSON.stringify(updated)); } catch (e) {}
      }
      return { ...prev, [eventId]: updated };
    });

    const token = await getActiveToken();
    if (token) {
      try {
        await cancelCarpoolSeatAction(carpoolId, token);
      } catch (err) {
        setCarpools(prev => ({ ...prev, [eventId]: snapshot }));
        throw err;
      }
    }
  };

  const deleteCarpoolOffer = async (eventId, carpoolId) => {
    let snapshot = [];
    setCarpools(prev => {
      let currentList = prev[eventId];
      if (!currentList && typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem(`more_event_carpools_${eventId}`);
          if (raw) currentList = JSON.parse(raw);
        } catch (e) {}
      }
      currentList = currentList || [];
      snapshot = currentList;

      const updated = currentList.filter(c => c.id !== carpoolId);
      if (typeof window !== 'undefined') {
        try { localStorage.setItem(`more_event_carpools_${eventId}`, JSON.stringify(updated)); } catch (e) {}
      }
      return { ...prev, [eventId]: updated };
    });

    const token = await getActiveToken();
    if (token) {
      try {
        await deleteCarpoolOfferAction(carpoolId, token);
      } catch (err) {
        setCarpools(prev => ({ ...prev, [eventId]: snapshot }));
        throw err;
      }
    }
  };

  const persistEventCommentsCache = (eventId, list) => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(`more_event_comments_${eventId}`, JSON.stringify(list));
    } catch (e) {}
  };

  const addEventComment = async (eventId, text) => {
    if (!user?.id) throw new Error('Please sign in to post a message.');
    const cleanedText = String(text || '').trim();
    if (!cleanedText) throw new Error('Please enter a message first.');

    const commentId = `ec_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newComment = {
      id: commentId,
      eventId,
      authorId: user.id,
      authorName: user.name || 'Community Member',
      authorAvatar: resolveUserAvatar(user, 'Member'),
      text: cleanedText,
      createdAt: new Date().toISOString(),
    };

    let snapshot = [];
    setEventComments(prev => {
      snapshot = prev[eventId] || [];
      const next = [...snapshot, newComment];
      persistEventCommentsCache(eventId, next);
      return { ...prev, [eventId]: next };
    });

    const token = await getActiveToken();
    if (token) {
      try {
        await createEventCommentAction(eventId, cleanedText, token, commentId);
      } catch (err) {
        setEventComments(prev => ({ ...prev, [eventId]: snapshot }));
        persistEventCommentsCache(eventId, snapshot);
        throw err;
      }
    }
    return newComment;
  };

  const deleteEventComment = async (eventId, commentId) => {
    if (!user?.id) return;
    let snapshot = [];
    setEventComments(prev => {
      snapshot = prev[eventId] || [];
      const next = snapshot.filter(c => c.id !== commentId);
      persistEventCommentsCache(eventId, next);
      return { ...prev, [eventId]: next };
    });

    const token = await getActiveToken();
    if (token) {
      try {
        await deleteEventCommentAction(commentId, token);
      } catch (err) {
        setEventComments(prev => ({ ...prev, [eventId]: snapshot }));
        persistEventCommentsCache(eventId, snapshot);
        throw err;
      }
    }
  };

  const createEvent = async (communityId, eventData) => {
    try {
      let token = session?.access_token;
      if (!token) {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token;
      }

      let desc = eventData.description || '';
      if (eventData.requireApproval && !desc.includes('[Host Approval Required]')) {
        desc = (desc ? desc + '\n\n' : '') + '[Host Approval Required]';
      }
      if (eventData.requireEmergencyContact && !desc.includes('[Emergency Contact Required]')) {
        desc = (desc ? desc + '\n\n' : '') + '[Emergency Contact Required]';
      }
      if (eventData.rsvpQuestion?.trim() && !desc.includes('[RSVP Question:')) {
        desc = (desc ? desc + '\n\n' : '') + `[RSVP Question: ${eventData.rsvpQuestion.trim()}]`;
      }
      if (eventData.whatsappGroup?.trim() && !desc.includes('[WhatsApp:')) {
        desc = (desc ? desc + '\n\n' : '') + `[WhatsApp: ${eventData.whatsappGroup.trim()}]`;
      }
      if (eventData.allowCarpool === false && !desc.includes('[Carpool: disabled]')) {
        desc = (desc ? desc + '\n\n' : '') + '[Carpool: disabled]';
      }
      if (eventData.allowGuests === false && !desc.includes('[Guests: disabled]')) {
        desc = (desc ? desc + '\n\n' : '') + '[Guests: disabled]';
      }
      const newEvent = {
        communityId: communityId,
        collabCommunityIds: eventData.collabCommunityIds || [],
        title: eventData.title,
        description: desc,
        requireApproval: Boolean(eventData.requireApproval),
        requireEmergencyContact: Boolean(eventData.requireEmergencyContact),
        date: eventData.date,
        time: eventData.time,
        ticketPrice: eventData.ticketPrice || eventData.ticket_price || 0,
        location: eventData.location,
        image: eventData.image || null,
        attendees: 0,
        status: eventData.status || 'published',
        maxCapacity: eventData.maxCapacity || null,
      };

      const data = await createEventAction(newEvent, token);
      
      // Optimistic UI update
      if (data) {
        const e = data;
        setEvents(prev => [...prev, {
          id: e.id,
          communityId: e.community_id,
          collabCommunityIds: e.cohost_community_ids || [],
          pendingCollabCommunityIds: e.pending_cohost_community_ids || [],
          title: e.title,
          description: e.description || '',
          date: e.date,
          time: e.time,
          location: e.location,
          image: e.image,
          attendees: e.attendees || 0,
          status: e.status || 'published',
          maxCapacity: e.max_capacity || null,
          ticketPrice: e.ticket_price || 0,
          requireApproval: Boolean(e.require_approval || (e.description && e.description.includes('[Host Approval Required]')) || newEvent.requireApproval),
          requireEmergencyContact: Boolean(e.require_emergency_contact || (e.description && e.description.includes('[Emergency Contact Required]')) || newEvent.requireEmergencyContact),
          rsvpQuestion: eventData.rsvpQuestion?.trim() || '',
          whatsappGroup: eventData.whatsappGroup?.trim() || '',
          allowCarpool: eventData.allowCarpool !== false,
          allowGuests: eventData.allowGuests !== false,
          galleryImages: [],
          createdAt: e.created_at
        }]);
      }
      if (data && data[0]?.id) {
        triggerSearchEmbed({ eventId: data[0].id });
      }
      return data;
    } catch (err) {
      console.error(err);
      throw err;
    }
  };

  const triggerSearchEmbed = (payload) => {
    (async () => {
      try {
        let token = session?.access_token;
        if (!token) {
          const { data: sessionData } = await supabase.auth.getSession();
          token = sessionData?.session?.access_token;
        }
        if (!token) return;
        fetch('/api/search/semantic', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        }).catch(() => {});
      } catch {}
    })();
  };

  const proposeEvent = async (communityId, eventData) => {
    try {
      let token = session?.access_token;
      if (!token) {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token;
      }
      const data = await proposeEventAction({
        communityId,
        title: eventData.title,
        description: eventData.description || '',
        date: eventData.date,
        time: eventData.time || '10:00',
        location: eventData.location || 'Local Area',
        proposerName: user?.name || 'Member',
      }, token);
      if (data) {
        setEvents(prev => [...prev, {
          id: data.id,
          communityId: data.community_id,
          collabCommunityIds: [],
          title: data.title,
          description: data.description || '',
          date: data.date,
          time: data.time,
          location: data.location,
          image: data.image,
          attendees: 0,
          status: 'proposed',
          maxCapacity: null,
          ticketPrice: 0,
          galleryImages: [],
          createdAt: data.created_at,
        }]);
      }
      return data;
    } catch (err) {
      console.error(err);
      throw err;
    }
  };

  const createEventsBatch = async (communityId, eventsList) => {
    try {
      if (!Array.isArray(eventsList) || eventsList.length === 0) return [];
      let token = session?.access_token;
      if (!token) {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token;
      }

      const formattedEvents = eventsList.map(item => {
        let itemDesc = item.description || '';
        if (item.requireEmergencyContact && !itemDesc.includes('[Emergency Contact Required]')) {
          itemDesc = (itemDesc ? itemDesc + '\n\n' : '') + '[Emergency Contact Required]';
        }
        return {
        communityId: communityId,
        collabCommunityIds: item.collabCommunityIds || [],
        title: item.title,
        description: itemDesc,
        requireEmergencyContact: Boolean(item.requireEmergencyContact),
        date: item.date,
        time: item.time,
        ticketPrice: item.ticketPrice || item.ticket_price || 0,
        location: item.location,
        image: item.image || null,
        attendees: 0,
        status: 'published',
        maxCapacity: item.maxCapacity || null,
      };
      });

      const data = await createEventsBatchAction(formattedEvents, token);

      if (data && Array.isArray(data)) {
        const mapped = data.map((e, idx) => {
          const item = eventsList[idx] || {};
          return {
            id: e.id,
            communityId: e.community_id,
            collabCommunityIds: Array.isArray(e.cohost_community_ids) ? e.cohost_community_ids : [],
            pendingCollabCommunityIds: Array.isArray(e.pending_cohost_community_ids) ? e.pending_cohost_community_ids : [],
            title: e.title,
            description: e.description || '',
            date: e.date,
            time: e.time,
            location: e.location,
            image: e.image,
            attendees: e.attendees || 0,
            status: e.status || 'published',
            maxCapacity: e.max_capacity || null,
            ticketPrice: e.ticket_price || 0,
            requireApproval: Boolean(e.require_approval || (e.description && e.description.includes('[Host Approval Required]')) || item.requireApproval),
            requireEmergencyContact: Boolean(e.require_emergency_contact || (e.description && e.description.includes('[Emergency Contact Required]')) || item.requireEmergencyContact),
            rsvpQuestion: item.rsvpQuestion?.trim() || '',
            whatsappGroup: item.whatsappGroup?.trim() || '',
            allowCarpool: item.allowCarpool !== false,
            allowGuests: item.allowGuests !== false,
            galleryImages: [],
            createdAt: e.created_at
          };
        });
        setEvents(prev => [...prev, ...mapped]);
        triggerSearchEmbed({ eventIds: mapped.map(m => m.id).filter(Boolean) });
      }
      return data;
    } catch (err) {
      console.error('Batch creation error:', err);
      throw err;
    }
  };

  const markNotificationRead = async (id) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
    try {
      const token = await getActiveToken();
      await markNotificationReadAction(id, token);
    } catch (err) { console.error(err); }
  };

  const markAllNotificationsRead = async () => {
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    try {
      const token = await getActiveToken();
      await markAllNotificationsReadAction(token);
    } catch (err) { console.error(err); }
  };

  const deleteNotification = async (id) => {
    const prevList = notifications;
    setNotifications(prev => prev.filter(n => n.id !== id));
    try {
      const token = await getActiveToken();
      await deleteNotificationAction(id, token);
    } catch (err) {
      console.error(err);
      setNotifications(prevList);
    }
  };

  const clearReadNotifications = async () => {
    const prevList = notifications;
    setNotifications(prev => prev.filter(n => !n.is_read));
    try {
      const token = await getActiveToken();
      await clearReadNotificationsAction(token);
    } catch (err) {
      console.error(err);
      setNotifications(prevList);
    }
  };

  // Sync PWA home-screen app icon badge on supported iOS/Android/Desktop browsers
  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const unread = (notifications || []).filter(n => !n.is_read).length;
    try {
      if (unread > 0 && typeof navigator.setAppBadge === 'function') {
        navigator.setAppBadge(unread).catch(() => {});
      } else if (unread === 0 && typeof navigator.clearAppBadge === 'function') {
        navigator.clearAppBadge().catch(() => {});
      }
    } catch {}
  }, [notifications]);

  const toggleEventCoHost = async (eventId, partnerCommunityId, shouldCoHost = true) => {
    const token = await getActiveToken();
    const res = await toggleEventCoHostAction(eventId, partnerCommunityId, shouldCoHost, token);
    const nextIds = Array.isArray(res?.cohost_community_ids) ? res.cohost_community_ids : [];
    const nextPending = Array.isArray(res?.pending_cohost_community_ids) ? res.pending_cohost_community_ids : [];
    setEvents(prev => prev.map(e => e.id === eventId ? { ...e, collabCommunityIds: nextIds, pendingCollabCommunityIds: nextPending } : e));
    return res;
  };

  const respondCoHostInvite = async (eventId, partnerCommunityId, accept, options = {}) => {
    const token = await getActiveToken();
    const res = await respondCoHostInviteAction(eventId, partnerCommunityId, accept, token, options);
    const nextIds = Array.isArray(res?.cohost_community_ids) ? res.cohost_community_ids : [];
    const nextPending = Array.isArray(res?.pending_cohost_community_ids) ? res.pending_cohost_community_ids : [];
    setEvents(prev => prev.map(e => e.id === eventId ? { ...e, collabCommunityIds: nextIds, pendingCollabCommunityIds: nextPending } : e));
    return res;
  };

  const updateEvent = async (eventId, updates, { throwOnError = false } = {}) => {
    let finalUpdates = { ...updates };
    if (updates.requireApproval !== undefined) {
      const existing = events.find(e => e.id === eventId);
      let desc = updates.description !== undefined ? updates.description : (existing?.description || '');
      if (updates.requireApproval && !desc.includes('[Host Approval Required]')) {
        desc = (desc ? desc + '\n\n' : '') + '[Host Approval Required]';
      } else if (!updates.requireApproval && desc.includes('[Host Approval Required]')) {
        desc = desc.replace(/\[Host Approval Required\]/g, '').trim();
      }
      finalUpdates.description = desc;
      finalUpdates.requireApproval = updates.requireApproval;
    }
    if (updates.requireEmergencyContact !== undefined) {
      const existing = events.find(e => e.id === eventId);
      let desc = finalUpdates.description !== undefined ? finalUpdates.description : (updates.description !== undefined ? updates.description : (existing?.description || ''));
      if (updates.requireEmergencyContact && !desc.includes('[Emergency Contact Required]')) {
        desc = (desc ? desc + '\n\n' : '') + '[Emergency Contact Required]';
      } else if (!updates.requireEmergencyContact && desc.includes('[Emergency Contact Required]')) {
        desc = desc.replace(/\[Emergency Contact Required\]/g, '').trim();
      }
      finalUpdates.description = desc;
      finalUpdates.requireEmergencyContact = Boolean(updates.requireEmergencyContact);
      finalUpdates.require_emergency_contact = Boolean(updates.requireEmergencyContact);
    }
    if (updates.whatsappGroup !== undefined) {
      const existing = events.find(e => e.id === eventId);
      let desc = finalUpdates.description !== undefined ? finalUpdates.description : (updates.description !== undefined ? updates.description : (existing?.description || ''));
      desc = desc.replace(/\[WhatsApp: [^\]]+\]/g, '').trim();
      if (updates.whatsappGroup?.trim()) {
        desc = (desc ? desc + '\n\n' : '') + `[WhatsApp: ${updates.whatsappGroup.trim()}]`;
      }
      finalUpdates.description = desc;
      finalUpdates.whatsappGroup = updates.whatsappGroup.trim();
    }
    if (updates.rsvpQuestion !== undefined) {
      const existing = events.find(e => e.id === eventId);
      let desc = finalUpdates.description !== undefined ? finalUpdates.description : (updates.description !== undefined ? updates.description : (existing?.description || ''));
      desc = desc.replace(/\[RSVP Question: [^\]]+\]/g, '').trim();
      if (updates.rsvpQuestion?.trim()) {
        desc = (desc ? desc + '\n\n' : '') + `[RSVP Question: ${updates.rsvpQuestion.trim()}]`;
      }
      finalUpdates.description = desc;
      finalUpdates.rsvpQuestion = updates.rsvpQuestion.trim();
    }
    if (updates.allowCarpool !== undefined) {
      const existing = events.find(e => e.id === eventId);
      let desc = finalUpdates.description !== undefined ? finalUpdates.description : (updates.description !== undefined ? updates.description : (existing?.description || ''));
      if (!updates.allowCarpool && !desc.includes('[Carpool: disabled]')) {
        desc = (desc ? desc + '\n\n' : '') + '[Carpool: disabled]';
      } else if (updates.allowCarpool && desc.includes('[Carpool: disabled]')) {
        desc = desc.replace(/\[Carpool: disabled\]/g, '').trim();
      }
      finalUpdates.description = desc;
      finalUpdates.allowCarpool = updates.allowCarpool;
      finalUpdates.allow_carpool = updates.allowCarpool;
    }
    if (updates.allowGuests !== undefined) {
      const existing = events.find(e => e.id === eventId);
      let desc = finalUpdates.description !== undefined ? finalUpdates.description : (updates.description !== undefined ? updates.description : (existing?.description || ''));
      if (!updates.allowGuests && !desc.includes('[Guests: disabled]')) {
        desc = (desc ? desc + '\n\n' : '') + '[Guests: disabled]';
      } else if (updates.allowGuests && desc.includes('[Guests: disabled]')) {
        desc = desc.replace(/\[Guests: disabled\]/g, '').trim();
      }
      finalUpdates.description = desc;
      finalUpdates.allowGuests = updates.allowGuests;
      finalUpdates.allow_guests = updates.allowGuests;
    }
    const prevEvents = events;
    setEvents(prev => prev.map(e => e.id === eventId ? { ...e, ...finalUpdates } : e));
    
    try {
      let token = null;
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token || null;
      } catch (e) {}
      if (!token) token = session?.access_token;
      const saved = await updateEventAction(eventId, finalUpdates, token);
      if (saved && (Array.isArray(saved.cohost_community_ids) || Array.isArray(saved.pending_cohost_community_ids))) {
        setEvents(prev => prev.map(e => e.id === eventId ? {
          ...e,
          ...(Array.isArray(saved.cohost_community_ids) ? { collabCommunityIds: saved.cohost_community_ids } : {}),
          ...(Array.isArray(saved.pending_cohost_community_ids) ? { pendingCollabCommunityIds: saved.pending_cohost_community_ids } : {}),
        } : e));
      }
      if (updates.title || updates.description || updates.location) {
        triggerSearchEmbed({ eventId });
      }
      return true;
    } catch (err) {
      console.error('updateEvent error:', err);
      setEvents(prevEvents);
      if (throwOnError) throw err;
      return false;
    }
  };

  const cancelEvent = async (eventId) => {
    if (isSimulating && simulatorReadOnly) {
      throw new Error('Read-Only Simulation Mode is active — tap "🔒 Safe" in the top bar to cancel live events.');
    }
    return await updateEvent(eventId, { status: 'cancelled' });
  };

  const createCommunity = async (communityData) => {
    const baseSlug = communityData.name
      .toLowerCase()
      .trim()
      .replace(/&/g, ' and ')
      .replace(/['’`.]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const slugTaken = communities.some(
      c => c.id === baseSlug || String(c.id || '').replace(/-[a-z0-9]{5}$/i, '') === baseSlug
    );
    const newId = slugTaken ? `${baseSlug}-${Math.random().toString(36).substring(2, 6)}` : baseSlug;
    const rawParentId = communityData.parent_community_id || null;
    const rawParentComm = rawParentId ? communities.find(c => c.id === rawParentId) : null;
    const parentId = rawParentComm?.parent_community_id || rawParentId;
    const rootParentComm = parentId ? communities.find(c => c.id === parentId) : null;
    const chapterStatus = parentId ? (communityData.chapter_status || 'pending_approval') : 'approved';
    const inheritedRoyalty = rootParentComm?.chapter_royalty !== undefined ? Number(rootParentComm.chapter_royalty) : 5;
    const royaltyPercent = communityData.chapter_royalty !== undefined
      ? Math.min(25, Math.max(0, Number(communityData.chapter_royalty)))
      : (parentId ? inheritedRoyalty : (communityData.cost === 'Free' ? 0 : 5));

    const initialEnabledModules = Array.isArray(communityData.enabled_modules)
      ? communityData.enabled_modules
      : (Array.isArray(rootParentComm?.enabled_modules) ? rootParentComm.enabled_modules : []);
    const initialSettings = {
      __type: "community_settings",
      allow_chapters: communityData.allow_chapters !== undefined ? Boolean(communityData.allow_chapters) : false,
      chapters_invite_only: Boolean(communityData.chapters_invite_only),
      accepts_pitches: communityData.accepts_pitches !== undefined ? Boolean(communityData.accepts_pitches) : true,
      allow_carpool: communityData.allow_carpool !== undefined ? Boolean(communityData.allow_carpool) : true,
      allow_guests: communityData.allow_guests !== undefined ? Boolean(communityData.allow_guests) : true,
      allow_member_groups: communityData.allow_member_groups !== undefined ? Boolean(communityData.allow_member_groups) : true,
      parent_community_id: parentId,
      chapter_status: chapterStatus,
      chapter_royalty: royaltyPercent,
      umbrella_pli_covers_chapters: Boolean(communityData.umbrella_pli_covers_chapters),
      chapter_application_note: String(communityData.chapter_application_note || '').trim().slice(0, 500),
      enabled_modules: initialEnabledModules,
      require_waiver: Boolean(communityData.require_waiver || initialEnabledModules.includes('waiver')),
      safeguarding_enabled: Boolean(communityData.safeguarding_enabled || initialEnabledModules.includes('safeguarding')),
      show_helpline_footer: Boolean(communityData.show_helpline_footer || initialEnabledModules.includes('safeguarding')),
      support_enabled: Boolean(communityData.support_enabled || initialEnabledModules.includes('fundraising')),
    };
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(`more_community_settings_${newId}`, JSON.stringify(initialSettings));
      } catch (e) {}
    }
    const newCommunity = {
      id: newId,
      ...communityData,
      allow_chapters: initialSettings.allow_chapters,
      allowChapters: initialSettings.allow_chapters,
      accepts_pitches: initialSettings.accepts_pitches,
      acceptsPitches: initialSettings.accepts_pitches,
      allow_carpool: initialSettings.allow_carpool,
      allowCarpool: initialSettings.allow_carpool,
      allow_guests: initialSettings.allow_guests,
      allowGuests: initialSettings.allow_guests,
      allow_member_groups: initialSettings.allow_member_groups,
      allowMemberGroups: initialSettings.allow_member_groups,
      parent_community_id: parentId,
      chapter_status: chapterStatus,
      chapter_royalty: royaltyPercent,
      enabled_modules: initialSettings.enabled_modules,
      require_waiver: initialSettings.require_waiver,
      safeguarding_enabled: initialSettings.safeguarding_enabled,
      show_helpline_footer: initialSettings.show_helpline_footer,
      support_enabled: initialSettings.support_enabled,
      leader_id: user.id
    };
    
    // Optimistic UI update
    setCommunities(prev => [...prev, newCommunity]);
    setCommunityMemberships(prev => ({
      ...prev,
      [newId]: [{ userId: user.id, role: 'Leader' }]
    }));

    try {
      // Create the community using Server Action
      await createCommunityAction({
        id: newId,
        name: communityData.name,
        description: communityData.description,
        tags: [
          ...(Array.isArray(communityData.tags) ? communityData.tags.filter(t => !(typeof t === 'string' && t.startsWith('__cfg:'))) : []),
          `__cfg:chapters=${initialSettings.allow_chapters ? 1 : 0},pitches=${initialSettings.accepts_pitches ? 1 : 0},carpool=${initialSettings.allow_carpool ? 1 : 0},guests=${initialSettings.allow_guests ? 1 : 0},member_groups=${initialSettings.allow_member_groups ? 1 : 0},royalty=${royaltyPercent},umbrella_pli=${initialSettings.umbrella_pli_covers_chapters ? 1 : 0}${parentId ? `,parent=${parentId},status=${chapterStatus}` : ''}`
        ],
        cover_image: communityData.image || communityData.cover_image || null,
        creatorId: user.id,
        whatsapp_group: communityData.whatsapp_group || null,
        instagram_handle: communityData.instagram_handle || null,
        cost: communityData.cost || 'Free',
        target_audience: communityData.target_audience || null,
        location_name: communityData.location_name || null,
        lat: communityData.lat || null,
        lng: communityData.lng || null,
        activity_level: communityData.activity_level || 'Active',
        parent_community_id: parentId,
        chapter_application_note: initialSettings.chapter_application_note,
        external_links: [...(Array.isArray(communityData.external_links) ? communityData.external_links : []), initialSettings]
      }, session?.access_token);
      
      if (parentId) {
        const parentComm = communities.find(c => c.id === parentId);
        if (parentComm) {
          try {
            const token = await getActiveToken();
            await notifyCommunityLeadersAction(
              parentId,
              {
                title: 'New Chapter Application 🏛️',
                message: `${user?.name || 'A local leader'} applied to launch a chapter of "${parentComm.name}" in ${cleanLocationName(communityData.location_name) || 'their town'}. Review and approve in your dashboard.`,
                type: 'chapter',
                link: `/dashboard?tab=settings&community=${parentId}`,
              },
              token
            ).catch(() => {});
          } catch (e) {}
        }
      }

      triggerSearchEmbed({ communityId: newId });
      return newId;
    } catch (err) {
      console.error(err);
      setCommunities(prev => prev.filter(c => c.id !== newId));
      throw err;
    }
  };

  const createPost = async (communityId, text, media = null, destinations = { app: true }, audience = null) => {
    const { data: { session: curSession } } = await supabase.auth.getSession();
    const token = curSession?.access_token;
    
    let dbPost = null;
    // 1. Post to internal feed if app destination selected
    if (destinations?.app) {
      try {
        const { createFeedPostAction } = await import('../lib/actions');
        const res = await createFeedPostAction(
          communityId,
          user.id,
          text,
          media,
          true, // isAnnouncement
          false, // isPinned
          token
        );
        if (res?.data) {
          dbPost = res.data;
          setFeedPosts(prev => [{
            id: dbPost.id,
            communityId,
            authorId: user.id,
            text,
            media,
            likes: 0,
            comments: 0,
            is_announcement: true,
            timestamp: dbPost.created_at || new Date().toISOString()
          }, ...prev]);
        }
      } catch (feedErr) {
        console.error('Error in createPost feed insert:', feedErr);
      }
      
      // Also broadcast an in-app notification to all community members
      try {
        const preview = text.length > 100 ? text.slice(0, 97) + '...' : text;
        const notifTitle = audience?.title || '📢 Community Announcement';
        await broadcastNotification(communityId, notifTitle, preview, audience?.targetUserIds, audience?.link);
      } catch (notifErr) {
        console.warn('Could not broadcast notification to community members:', notifErr);
      }
    }

    // 2. Capture external syndication
    const selectedSocials = Object.keys(destinations || {}).filter(k => k !== 'app' && destinations[k]);
    const record = {
      id: dbPost?.id || `broadcast_${Date.now()}`,
      communityId,
      text,
      media,
      destinations: { ...destinations },
      syndicatedTo: selectedSocials,
      timestamp: new Date().toISOString(),
      status: 'published'
    };
    setBroadcastHistory(prev => [record, ...prev]);

    // Simulate short network delay for external platforms if selected
    if (selectedSocials.length > 0) {
      await new Promise(res => setTimeout(res, 600));
    }

    return {
      success: true,
      post: dbPost,
      destinations,
      socialCount: selectedSocials.length,
      selectedSocials
    };
  };

  const createChannel = async (communityId, channelName, type = 'text', memberIds = null) => {
    const newId = `ch_${Date.now()}`;
    const encodedType = encodeChannelType(type, memberIds, user?.id);
    const optimisticChannel = parseChannel({
      id: newId,
      community_id: communityId,
      name: channelName,
      type: encodedType,
      member_ids: memberIds,
      created_at: new Date().toISOString(),
    });
    setChannels(prev => [...prev, optimisticChannel]);

    try {
      let token = session?.access_token;
      if (!token) {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token;
      }
      const createdRow = await createChannelAction({ id: newId, communityId, name: channelName, type, memberIds }, token);
      const normalized = parseChannel(createdRow || optimisticChannel);
      setChannels(prev => prev.map(c => (c.id === newId ? normalized : c)));
      return normalized;
    } catch (err) {
      console.error(err);
      setChannels(prev => prev.filter(c => c.id !== newId));
      throw err;
    }
  };

  const leaveChannel = async (channelId) => {
    if (!channelId || !user?.id) return false;
    try {
      let token = session?.access_token;
      if (!token) {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token;
      }
      const res = await leaveChannelAction(channelId, token);
      if (res?.deleted) {
        setChannels(prev => prev.filter(c => c.id !== channelId));
      } else if (res) {
        setChannels(prev =>
          prev.map(c =>
            c.id === channelId
              ? parseChannel({ ...c, type: res.type || c.rawType || c.type, member_ids: res.memberIds })
              : c
          )
        );
      }
      return true;
    } catch (err) {
      console.error('leaveChannel error:', err);
      throw err;
    }
  };

  const uploadImage = async (file, bucketOrOptions) => {
    try {
      if (!file) throw new Error("No file provided");

      // 50MB limit check
      const maxSizeInBytes = 50 * 1024 * 1024;
      if (file.size > maxSizeInBytes) {
        throw new Error("File exceeds the 50MB limit. Please choose a smaller file.");
      }

      // High-resolution options for banners, covers, and retina screens
      const isBannerOrCover = typeof bucketOrOptions === 'string' && (
        bucketOrOptions.includes('cover') || bucketOrOptions.includes('banner') || bucketOrOptions.includes('event')
      );

      // Compress with high fidelity (up to 2560px for banners, 3.5MB max size, 92% quality)
      const options = {
        maxSizeMB: isBannerOrCover ? 3.5 : 2.0,
        maxWidthOrHeight: isBannerOrCover ? 2560 : 1800,
        initialQuality: 0.92,
        useWebWorker: true,
        fileType: "image/webp",
      };
      
      let fileToCompress = file;

      // Handle HEIC/HEIF files from iOS
      if (file.type === 'image/heic' || file.type === 'image/heif' || file.name.toLowerCase().endsWith('.heic') || file.name.toLowerCase().endsWith('.heif')) {
        try {
          // Dynamically import heic2any to avoid bloating the initial client bundle
          const heic2any = (await import('heic2any')).default;
          console.log("Converting HEIC to JPEG...");
          const conversionResult = await heic2any({
            blob: file,
            toType: "image/jpeg",
            quality: 0.92
          });
          
          const jpegBlob = Array.isArray(conversionResult) ? conversionResult[0] : conversionResult;
          const newName = file.name.replace(/\.[^/.]+$/, "") + ".jpeg";
          fileToCompress = new File([jpegBlob], newName, { type: 'image/jpeg' });
          console.log("Converted HEIC to JPEG successfully");
        } catch (heicError) {
          console.error("HEIC conversion failed:", heicError);
        }
      }

      let finalFile = fileToCompress;
      if (fileToCompress.type.startsWith('image/')) {
        try {
          const imageCompression = (await import('browser-image-compression')).default;
          const result = await imageCompression(fileToCompress, options);
          
          // Rename the file to .webp to ensure the server action gets the correct extension
          const newName = fileToCompress.name.replace(/\.[^/.]+$/, "") + ".webp";
          finalFile = new File([result], newName, { type: 'image/webp' });
          
          console.log(`Compressed image from ${fileToCompress.size / 1024}KB to ${finalFile.size / 1024}KB`);
        } catch (error) {
          console.error("Compression failed, using original file", error);
        }
      } else if (fileToCompress.type.startsWith('video/')) {
        console.log(`Uploading raw video: ${finalFile.size / 1024 / 1024} MB`);
      }

      const sessionResponse = await supabase.auth.getSession();
      const session = sessionResponse.data.session;
      const uid = user?.id || session?.user?.id || 'member';

      // Videos upload directly to Supabase Storage so clips > 4MB don't hit serverless payload limits
      if (finalFile.type?.startsWith('video/')) {
        const rawExt = (finalFile.name || 'video.mp4').includes('.')
          ? finalFile.name.split('.').pop().toLowerCase()
          : 'mp4';
        const safeExt = /^[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : 'mp4';
        const videoPath = `${uid}/videos/${Date.now()}.${safeExt}`;
        const { error: directErr } = await supabase.storage
          .from('uploads')
          .upload(videoPath, finalFile, {
            contentType: finalFile.type || 'video/mp4',
            cacheControl: '3600',
            upsert: false,
          });
        if (!directErr) {
          const { data: pubData } = supabase.storage.from('uploads').getPublicUrl(videoPath);
          if (pubData?.publicUrl) return pubData.publicUrl;
        } else {
          console.warn('Direct video upload fell back to server action:', directErr.message);
        }
      }

      const formData = new FormData();
      formData.append('file', finalFile);
      formData.append('userId', uid);
      
      const publicUrl = await uploadImageAction(formData, session?.access_token);
      return publicUrl;
    } catch (err) {
      console.error('Error in uploadImage:', err);
      throw err;
    }
  };

  const updateUser = async (userId, updates) => {
    const cleanUpdates = { ...updates };
    if (cleanUpdates.avatar !== undefined && isPlaceholderAvatar(cleanUpdates.avatar)) {
      cleanUpdates.avatar = '';
    }
    const existingUser = users.find(u => u.id === userId) || (user?.id === userId ? user : {});
    const mergedUser = { ...existingUser, ...cleanUpdates };

    // Persist extended profile metadata locally and inside interests (__profile_meta:{...}) for Supabase persistence
    const profileMeta = {
      headline: mergedUser.headline || '',
      location: mergedUser.location || '',
      banner: mergedUser.banner || '',
      vibes: Array.isArray(mergedUser.vibes) ? mergedUser.vibes : [],
      instagram: mergedUser.instagram || '',
      website: mergedUser.website || '',
      is_suspended: Boolean(mergedUser.is_suspended),
    };
    const hasAnyProfileMeta = Boolean(
      profileMeta.headline ||
      profileMeta.location ||
      profileMeta.banner ||
      profileMeta.vibes.length > 0 ||
      profileMeta.instagram ||
      profileMeta.website ||
      cleanUpdates.is_suspended !== undefined ||
      mergedUser.is_suspended
    );

    if (typeof window !== 'undefined' && userId) {
      try {
        localStorage.setItem(`more_user_profile_meta_${userId}`, JSON.stringify(profileMeta));
      } catch (e) {}
    }

    // Keep private emergency contact ref & camelCase UI fields in sync
    if (cleanUpdates.emergency_contact_name !== undefined) {
      cleanUpdates.emergencyContactName = cleanUpdates.emergency_contact_name || '';
    }
    if (cleanUpdates.emergency_contact_phone !== undefined) {
      cleanUpdates.emergencyContactPhone = cleanUpdates.emergency_contact_phone || '';
    }
    if (
      authUser?.id === userId &&
      (cleanUpdates.emergency_contact_name !== undefined || cleanUpdates.emergency_contact_phone !== undefined)
    ) {
      privateUserFieldsRef.current = {
        ...(privateUserFieldsRef.current || {}),
        id: userId,
        ...(cleanUpdates.emergency_contact_name !== undefined
          ? { emergency_contact_name: cleanUpdates.emergency_contact_name || '' }
          : {}),
        ...(cleanUpdates.emergency_contact_phone !== undefined
          ? { emergency_contact_phone: cleanUpdates.emergency_contact_phone || '' }
          : {}),
      };
    }

    // Optimistic UI update with live resolved initials fallback
    setUsers(prev => {
      const exists = prev.find(u => u.id === userId);
      if (exists) {
        return prev.map(u => {
          if (u.id !== userId) return u;
          const merged = { ...u, ...cleanUpdates, ...profileMeta };
          return { ...merged, avatar: resolveUserAvatar(merged) };
        });
      }
      const created = { id: userId, ...cleanUpdates, ...profileMeta };
      return [...prev, { ...created, avatar: resolveUserAvatar(created) }];
    });
    
    // Strip frontend-only mock fields and pack extended profile metadata into interests array for Supabase
    const {
      affinityProfile,
      banner,
      headline,
      location,
      vibes,
      instagram,
      website,
      emergencyContactName,
      emergencyContactPhone,
      ...dbUpdates
    } = cleanUpdates;
    const touchesExtendedMeta =
      cleanUpdates.interests !== undefined ||
      cleanUpdates.banner !== undefined ||
      cleanUpdates.headline !== undefined ||
      cleanUpdates.location !== undefined ||
      cleanUpdates.vibes !== undefined ||
      cleanUpdates.instagram !== undefined ||
      cleanUpdates.website !== undefined ||
      cleanUpdates.is_suspended !== undefined;

    if (touchesExtendedMeta) {
      const baseInterests = Array.isArray(mergedUser.interests)
        ? mergedUser.interests.filter(t => !(typeof t === 'string' && t.startsWith(PROFILE_META_PREFIX)))
        : [];
      dbUpdates.interests = hasAnyProfileMeta
        ? [...baseInterests, `${PROFILE_META_PREFIX}${JSON.stringify(profileMeta)}`]
        : baseInterests;
    }
    
    try {
      let token = session?.access_token;
      if (!token) {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token;
      }
      await updateUserAction(userId, dbUpdates, token);
    } catch (err) {
      console.error('User update failed:', err);
      if (cleanUpdates.is_suspended !== undefined) {
        setUsers(prev => prev.map(u => u.id === userId ? existingUser : u));
        throw err;
      }
    }
  };

  const adminDeleteUser = async (targetUserId) => {
    if (!targetUserId) throw new Error("Missing user ID");
    const prevUsers = [...users];
    const prevMemberships = { ...communityMemberships };
    const prevRsvps = { ...eventRsvps };

    // Optimistic removal across state
    setUsers(prev => prev.filter(u => u.id !== targetUserId));
    setCommunityMemberships(prev => {
      const next = {};
      Object.entries(prev).forEach(([cid, list]) => {
        next[cid] = (list || []).filter(m => m.userId !== targetUserId && m.user_id !== targetUserId);
      });
      return next;
    });
    setEventRsvps(prev => {
      const next = {};
      Object.entries(prev).forEach(([eid, list]) => {
        next[eid] = (list || []).filter(r => r.userId !== targetUserId);
      });
      return next;
    });

    try {
      let token = session?.access_token;
      if (!token) {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token;
      }
      const res = await deleteUserAction(targetUserId, token);
      if (res && res.error) {
        throw new Error(res.error);
      }
      if (typeof window !== 'undefined') {
        try {
          localStorage.removeItem(`more_user_profile_meta_${targetUserId}`);
        } catch (e) {}
      }
      return { success: true };
    } catch (err) {
      setUsers(prevUsers);
      setCommunityMemberships(prevMemberships);
      setEventRsvps(prevRsvps);
      throw err;
    }
  };

  const updateCommunity = async (communityId, updates) => {
    // Optimistic UI update
    setCommunities(prev => prev.map(c => {
      if (c.id !== communityId) return c;
      const updated = { ...c, ...updates };
      if (updates.tags && updates.tags.length > 0) {
        updated.category = updates.category || updates.tags[0];
      }
      return updated;
    }));
    
    try {
      const dbUpdates = { ...updates };
      if (updates.guidelines !== undefined) {
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(`more_community_guidelines_${communityId}`, JSON.stringify(updates.guidelines));
          } catch (e) {}
        }
      }
      const targetComm = communities.find(c => c.id === communityId) || {};
      const hasSettingsUpdate =
        updates.allow_chapters !== undefined ||
        updates.allowChapters !== undefined ||
        updates.accepts_pitches !== undefined ||
        updates.allow_carpool !== undefined ||
        updates.allowCarpool !== undefined ||
        updates.allow_guests !== undefined ||
        updates.allowGuests !== undefined ||
        updates.allow_member_groups !== undefined ||
        updates.allowMemberGroups !== undefined ||
        updates.parent_community_id !== undefined ||
        updates.chapter_status !== undefined ||
        updates.chapter_royalty !== undefined ||
        updates.umbrella_pli_covers_chapters !== undefined ||
        updates.listing_mode !== undefined ||
        updates.organiser_display_label !== undefined ||
        updates.external_join_url !== undefined ||
        updates.directory_click_count !== undefined ||
        updates.enabled_modules !== undefined ||
        updates.require_waiver !== undefined ||
        updates.waiver_text !== undefined ||
        updates.safeguarding_enabled !== undefined ||
        updates.safeguarding_lead_name !== undefined ||
        updates.show_helpline_footer !== undefined ||
        updates.first_timer_rhythm !== undefined ||
        updates.first_timer_kit !== undefined ||
        updates.support_enabled !== undefined ||
        updates.donate_url !== undefined ||
        updates.shop_url !== undefined ||
        updates.support_pitch !== undefined ||
        updates.logo_url !== undefined ||
        updates.chapters_invite_only !== undefined ||
        updates.chapter_application_note !== undefined ||
        updates.cover_brand_kit !== undefined;

      const parentId = updates.parent_community_id !== undefined ? updates.parent_community_id : (targetComm.parent_community_id || null);
      const chapterStatus = updates.chapter_status !== undefined ? updates.chapter_status : (targetComm.chapter_status || (parentId ? 'pending_approval' : 'approved'));
      const rawRoyalty = updates.chapter_royalty !== undefined ? Number(updates.chapter_royalty) : (targetComm.chapter_royalty !== undefined ? Number(targetComm.chapter_royalty) : 5);
      const chapterRoyalty = Number.isFinite(rawRoyalty) ? Math.min(25, Math.max(0, Math.round(rawRoyalty))) : 5;
      const umbrellaPli = updates.umbrella_pli_covers_chapters !== undefined
        ? Boolean(updates.umbrella_pli_covers_chapters)
        : Boolean(targetComm.umbrella_pli_covers_chapters);
      const rawListingMode = updates.listing_mode !== undefined ? updates.listing_mode : (targetComm.listing_mode || 'hosted');
      const listingMode = rawListingMode === 'draft' || rawListingMode === 'directory' ? rawListingMode : 'hosted';
      const organiserDisplayLabel = updates.organiser_display_label !== undefined
        ? String(updates.organiser_display_label || '').trim().slice(0, 80)
        : (targetComm.organiser_display_label || '');
      const externalJoinUrl = updates.external_join_url !== undefined
        ? String(updates.external_join_url || '').trim().slice(0, 400)
        : (targetComm.external_join_url || '');
      const directoryClickCount = updates.directory_click_count !== undefined
        ? Math.max(0, Number(updates.directory_click_count) || 0)
        : Math.max(0, Number(targetComm.directory_click_count) || 0);
      const nextCoverBrandKit = updates.cover_brand_kit !== undefined ? updates.cover_brand_kit : (targetComm.cover_brand_kit || null);

      const nextSettings = {
        __type: 'community_settings',
        allow_chapters: Boolean(updates.allow_chapters ?? updates.allowChapters ?? targetComm.allow_chapters ?? true),
        chapters_invite_only: updates.chapters_invite_only !== undefined ? Boolean(updates.chapters_invite_only) : Boolean(targetComm.chapters_invite_only),
        accepts_pitches: Boolean(updates.accepts_pitches ?? targetComm.accepts_pitches ?? true),
        allow_carpool: Boolean(updates.allow_carpool ?? updates.allowCarpool ?? targetComm.allow_carpool ?? true),
        allow_guests: Boolean(updates.allow_guests ?? updates.allowGuests ?? targetComm.allow_guests ?? true),
        allow_member_groups: Boolean(updates.allow_member_groups ?? updates.allowMemberGroups ?? targetComm.allow_member_groups ?? true),
        parent_community_id: parentId,
        chapter_status: chapterStatus,
        chapter_royalty: chapterRoyalty,
        umbrella_pli_covers_chapters: umbrellaPli,
        chapter_application_note: updates.chapter_application_note !== undefined ? String(updates.chapter_application_note || '').trim().slice(0, 500) : (targetComm.chapter_application_note || ''),
        listing_mode: listingMode,
        organiser_display_label: organiserDisplayLabel,
        external_join_url: externalJoinUrl,
        directory_click_count: directoryClickCount,
        enabled_modules: Array.isArray(updates.enabled_modules) ? updates.enabled_modules : (Array.isArray(targetComm.enabled_modules) ? targetComm.enabled_modules : []),
        require_waiver: updates.require_waiver !== undefined ? Boolean(updates.require_waiver) : Boolean(targetComm.require_waiver),
        waiver_text: updates.waiver_text !== undefined ? String(updates.waiver_text || '').trim().slice(0, 4000) : (targetComm.waiver_text || ''),
        safeguarding_enabled: updates.safeguarding_enabled !== undefined ? Boolean(updates.safeguarding_enabled) : Boolean(targetComm.safeguarding_enabled),
        safeguarding_lead_name: updates.safeguarding_lead_name !== undefined ? String(updates.safeguarding_lead_name || '').trim().slice(0, 80) : (targetComm.safeguarding_lead_name || ''),
        show_helpline_footer: updates.show_helpline_footer !== undefined ? Boolean(updates.show_helpline_footer) : Boolean(targetComm.show_helpline_footer),
        first_timer_rhythm: Array.isArray(updates.first_timer_rhythm) ? updates.first_timer_rhythm.slice(0, 10) : (Array.isArray(targetComm.first_timer_rhythm) ? targetComm.first_timer_rhythm : []),
        first_timer_kit: Array.isArray(updates.first_timer_kit) ? updates.first_timer_kit.slice(0, 16) : (Array.isArray(targetComm.first_timer_kit) ? targetComm.first_timer_kit : []),
        support_enabled: updates.support_enabled !== undefined ? Boolean(updates.support_enabled) : Boolean(targetComm.support_enabled),
        donate_url: updates.donate_url !== undefined ? String(updates.donate_url || '').trim().slice(0, 400) : (targetComm.donate_url || ''),
        shop_url: updates.shop_url !== undefined ? String(updates.shop_url || '').trim().slice(0, 400) : (targetComm.shop_url || ''),
        support_pitch: updates.support_pitch !== undefined ? String(updates.support_pitch || '').trim().slice(0, 260) : (targetComm.support_pitch || ''),
        logo_url: updates.logo_url !== undefined ? String(updates.logo_url || '').trim().slice(0, 500) : (targetComm.logo_url || ''),
        ...(nextCoverBrandKit ? { cover_brand_kit: nextCoverBrandKit } : {})
      };

      if (hasSettingsUpdate && typeof window !== 'undefined') {
        try {
          localStorage.setItem(`more_community_settings_${communityId}`, JSON.stringify(nextSettings));
        } catch (e) {}
      }

      if (hasSettingsUpdate || updates.tags !== undefined) {
        const baseTags = Array.isArray(updates.tags !== undefined ? updates.tags : targetComm.tags)
          ? (updates.tags !== undefined ? updates.tags : targetComm.tags).filter(t => !(typeof t === 'string' && t.startsWith('__cfg:')))
          : [];
        const cfgStr = `__cfg:chapters=${nextSettings.allow_chapters ? 1 : 0},pitches=${nextSettings.accepts_pitches ? 1 : 0},carpool=${nextSettings.allow_carpool ? 1 : 0},guests=${nextSettings.allow_guests ? 1 : 0},member_groups=${nextSettings.allow_member_groups ? 1 : 0},royalty=${chapterRoyalty},umbrella_pli=${umbrellaPli ? 1 : 0},mode=${listingMode}${parentId ? `,parent=${parentId},status=${chapterStatus}` : ''}`;
        dbUpdates.tags = [...baseTags, cfgStr];
      }

      if (hasSettingsUpdate || updates.external_links !== undefined) {
        const sourceLinks = updates.external_links !== undefined ? updates.external_links : targetComm.external_links;
        const baseLinks = Array.isArray(sourceLinks)
          ? sourceLinks.filter(item => !item || (item.__type !== 'community_settings' && item.__type !== 'waiver_signatures' && item.__type !== 'event_crew_plans' && item.__type !== 'handover_invite'))
          : [];
        const preservedMeta = [];
        // Keep waiver_signatures and handover_invite strictly OUT of public external_links (now stored in RLS-protected tables)
        if (targetComm.event_crew_plans && Object.keys(targetComm.event_crew_plans).length > 0) {
          preservedMeta.push({ __type: 'event_crew_plans', byEvent: targetComm.event_crew_plans });
        }
        const publicNextSettings = { ...nextSettings };
        delete publicNextSettings.chapter_application_note;
        dbUpdates.external_links = [...baseLinks, ...preservedMeta, publicNextSettings];
      }

      // Prevent throwing error for non-existent mock CRM columns
      delete dbUpdates.allow_chapters;
      delete dbUpdates.allowChapters;
      delete dbUpdates.chapters_invite_only;
      delete dbUpdates.chapter_application_note;
      delete dbUpdates.accepts_pitches;
      delete dbUpdates.allow_carpool;
      delete dbUpdates.allowCarpool;
      delete dbUpdates.allow_guests;
      delete dbUpdates.allowGuests;
      delete dbUpdates.allow_member_groups;
      delete dbUpdates.allowMemberGroups;
      delete dbUpdates.listing_mode;
      delete dbUpdates.organiser_display_label;
      delete dbUpdates.external_join_url;
      delete dbUpdates.directory_click_count;
      delete dbUpdates.enabled_modules;
      delete dbUpdates.require_waiver;
      delete dbUpdates.waiver_text;
      delete dbUpdates.safeguarding_enabled;
      delete dbUpdates.safeguarding_lead_name;
      delete dbUpdates.show_helpline_footer;
      delete dbUpdates.first_timer_rhythm;
      delete dbUpdates.first_timer_kit;
      delete dbUpdates.support_enabled;
      delete dbUpdates.donate_url;
      delete dbUpdates.shop_url;
      delete dbUpdates.support_pitch;
      delete dbUpdates.logo_url;
      delete dbUpdates.waiver_signatures;
      delete dbUpdates.event_crew_plans;
      delete dbUpdates._handover_invite_entry;
      delete dbUpdates.chapter_royalty;
      delete dbUpdates.umbrella_pli_covers_chapters;
      delete dbUpdates.parent_community_id;
      delete dbUpdates.chapter_status;
      delete dbUpdates.cover_brand_kit;
      delete dbUpdates.allowMemberGroups;
      delete dbUpdates.parent_community_id;
      delete dbUpdates.chapter_status;
      delete dbUpdates.chapter_royalty;
      delete dbUpdates.umbrella_pli_covers_chapters;
      delete dbUpdates.cover_brand_kit;
      delete dbUpdates.autoWelcomeEnabled;
      delete dbUpdates.autoRemindersEnabled;
      delete dbUpdates.autoFeedbackEnabled;
      delete dbUpdates.customTagInput;
      
      if (Object.keys(dbUpdates).length > 0) {
        let token = session?.access_token;
        if (!token) {
          const { data: sessionData } = await supabase.auth.getSession();
          token = sessionData?.session?.access_token;
        }
        const updatedRow = await updateCommunityAction(communityId, dbUpdates, token);
        if (updatedRow?.invite_code) {
          setCommunities(prev => prev.map(c => c.id === communityId ? { ...c, invite_code: updatedRow.invite_code } : c));
        }
        if (dbUpdates.name || dbUpdates.description || dbUpdates.category || dbUpdates.tags || dbUpdates.location_name) {
          triggerSearchEmbed({ communityId });
        }
      }
    } catch (err) {
      console.error(err);
      // Revert optimistic update
      setCommunities(prev => prev.map(c => c.id === communityId ? { ...c, ...Object.fromEntries(Object.entries(updates).map(([k]) => [k, c[k]])) } : c));
      throw err;
    }
  };

  const deleteCommunity = async (communityId, confirmName) => {
    if (isSimulating && simulatorReadOnly) {
      throw new Error('Read-Only Simulation Mode is active — tap "🔒 Safe" in the top bar to delete communities.');
    }
    const prevCommunities = [...communities];
    const prevMemberships = { ...communityMemberships };
    const prevEvents = [...events];

    // Find the community name if not provided directly
    const targetComm = communities.find(c => c.id === communityId);
    const resolvedConfirmName = confirmName || targetComm?.name;

    // Optimistic UI update
    setCommunities(prev => prev.filter(c => c.id !== communityId));
    setEvents(prev => prev.filter(e => e.communityId !== communityId));
    setCommunityMemberships(prev => {
      const next = { ...prev };
      delete next[communityId];
      return next;
    });

    try {
      let token = session?.access_token;
      if (!token) {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token;
      }
      const res = await deleteCommunityAction(communityId, token, resolvedConfirmName);
      if (res && res.error) {
        throw new Error(res.error);
      }
      return { success: true };
    } catch (err) {
      console.error('deleteCommunity failed:', err);
      // Revert optimistic update
      setCommunities(prevCommunities);
      setCommunityMemberships(prevMemberships);
      setEvents(prevEvents);
      throw err;
    }
  };

  const addCommunityHighlight = async (communityId, highlightUrl, title = 'New Highlight') => {
    const community = communities.find(c => c.id === communityId);
    if (!community) throw new Error("Community not found");
    
    const newHighlight = {
      id: `h_${Date.now()}`,
      url: highlightUrl,
      title,
      uploaderName: user?.name || 'Member',
      uploaderAvatar: user?.avatar || '',
      timestamp: 'Just now'
    };
    
    const currentHighlights = community.highlights || [];
    const updatedHighlights = [newHighlight, ...currentHighlights];
    
    // Persist via validated Server Action (never direct client table write)
    try {
      const token = await getActiveToken();
      if (token) {
        await updateCommunityAction(communityId, { highlights: updatedHighlights }, token);
      }
    } catch (e) {
      console.warn("Could not persist highlights via server action:", e?.message || e);
    }
    
    setCommunities(prev => prev.map(c => c.id === communityId ? { ...c, highlights: updatedHighlights } : c));
  };

  const subscribeToPushNotifications = async () => {
    if (!user?.id) return false;
    const vapidKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '').trim();
    if (!vapidKey) return false;
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        const padding = '='.repeat((4 - (vapidKey.length % 4)) % 4);
        const base64 = (vapidKey + padding).replace(/-/g, '+').replace(/_/g, '/');
        const rawData = window.atob(base64);
        const appServerKey = new Uint8Array(rawData.length);
        for (let i = 0; i < rawData.length; ++i) appServerKey[i] = rawData.charCodeAt(i);

        const registration = await navigator.serviceWorker.ready;
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: appServerKey,
          });
        }

        const plainSub = typeof subscription?.toJSON === 'function'
          ? subscription.toJSON()
          : { endpoint: subscription?.endpoint, keys: subscription?.keys };
        const token = await getActiveToken();
        if (!plainSub?.endpoint || !token) return false;
        return Boolean(await subscribeToPushNotificationsAction(user.id, plainSub, token));
      }
    } catch (err) {
      console.error('Failed to subscribe to push:', err);
    }
    return false;
  };

  const createPoll = async (communityId, question, options) => {
    try {
      const { data: { session: freshSession } } = await supabase.auth.getSession();
      const token = freshSession?.access_token || session?.access_token;
      const { createPollAction } = await import('../lib/actions');
      const newPoll = await createPollAction(communityId, question, options, token);
      setPolls(prev => [...prev, newPoll]);
      return newPoll;
    } catch (err) {
      console.error('Failed to create poll', err);
      throw err;
    }
  };

  const votePoll = async (pollId, optionIndex) => {
    try {
      setPollVotes(prev => {
        const currentVotes = prev[pollId] || [];
        const filtered = currentVotes.filter(v => v.user_id !== user.id);
        filtered.push({ poll_id: pollId, user_id: user.id, option_index: optionIndex });
        return { ...prev, [pollId]: filtered };
      });

      const { data: { session: freshSession } } = await supabase.auth.getSession();
      const token = freshSession?.access_token || session?.access_token;
      const { votePollAction } = await import('../lib/actions');
      await votePollAction(pollId, user.id, optionIndex, token);
    } catch (err) {
      console.error('Failed to vote on poll', err);
      throw err;
    }
  };



  const deletePoll = async (pollId, communityId) => {
    const prevPolls = [...polls];
    setPolls(prev => prev.filter(p => p.id !== pollId));
    try {
      const { data: { session: freshSession } } = await supabase.auth.getSession();
      const token = freshSession?.access_token || session?.access_token;
      const { deletePollAction } = await import('../lib/actions');
      await deletePollAction(pollId, communityId, token);
    } catch (err) {
      setPolls(prevPolls);
      console.error('Failed to delete poll', err);
      throw err;
    }
  };

  return (
    <AppContext.Provider value={{
      user: effectiveUser,
      realUser,
      simulatedPersona,
      setSimulatedPersona,
      impersonatedUserId,
      setImpersonatedUserId,
      exitSimulator,
      isSimulating,
      communities: communities.filter(c => !c.is_banned),
      allCommunities: communities,
      events,
      messages,
      channels,
      users,
      communityMemberships,
      eventRsvps,
      notifications,
      directMessages,
      isLoading,
      polls,
      pollVotes,
      createPoll,
      votePoll,
      deletePoll,
      joinCommunity,
      respondCommunityJoinRequest,
      leaveCommunity,
      sendMessage,
      sendDirectMessage,
      updateCommunityProfile,
      adminVerifyCommunity,
      broadcastNotification,
      sendEventReminder,
      notifyCommunityLeaders,
      createEvent,
      proposeEvent,
      createEventsBatch,
      updateEvent,
      toggleEventCoHost,
      respondCoHostInvite,
      cancelEvent,
      deleteProposedEvent: async (eventId) => {
        const token = await getActiveToken();
        const res = await deleteProposedEventAction(eventId, token);
        setEvents(prev => prev.filter(e => e.id !== eventId));
        return res;
      },
      deleteEvent: async (eventId) => {
        const token = await getActiveToken();
        const res = await deleteEventAction(eventId, token);
        setEvents(prev => prev.filter(e => e.id !== eventId));
        return res;
      },
      bulkUpdateEventSeries: async (eventId, updates, mode = 'update_future') => {
        const token = await getActiveToken();
        const res = await bulkUpdateEventSeriesAction(eventId, updates, mode, token);
        await refreshData();
        return res;
      },
      deleteReview: async (reviewId) => {
        const token = await getActiveToken();
        const res = await deleteReviewAction(reviewId, token);
        setReviews(prev => prev.filter(r => r.id !== reviewId));
        return res;
      },
      deleteEventPhoto: async (eventId, photoUrl) => {
        const token = await getActiveToken();
        const res = await deleteEventPhotoAction(eventId, photoUrl, token);
        setEvents(prev =>
          prev.map(e =>
            e.id === eventId
              ? { ...e, galleryImages: res.galleryImages, gallery_images: res.galleryImages }
              : e
          )
        );
        return res;
      },
      deleteChannel: async (channelId) => {
        const token = await getActiveToken();
        const res = await deleteChannelAction(channelId, token);
        setChannels(prev => prev.filter(ch => ch.id !== channelId));
        return res;
      },
      rsvpToEvent,
      updateAttendeeStatus,
      addEventPhoto,
      createCommunity,
      createChannel,
      leaveChannel,
      uploadImage,
      addCommunityHighlight,
      updateUser,
      adminDeleteUser,
      updateCommunity,
      deleteCommunity,
      approveChapter: async (chapterId, overrideRoyalty) => {
        const token = await getActiveToken();
        const res = await approveChapterAction(chapterId, overrideRoyalty, token);
        setCommunities(prev =>
          prev.map(c =>
            c.id === chapterId
              ? {
                  ...c,
                  chapter_status: 'approved',
                  ...(res?.chapterRoyalty !== undefined ? { chapter_royalty: res.chapterRoyalty } : {}),
                  ...(res?.logoUrl ? { logo_url: res.logoUrl } : {}),
                }
              : c
          )
        );
        return res;
      },
      unlinkChapter: async (chapterId, options = {}) => {
        const token = await getActiveToken();
        const res = await unlinkChapterAction(chapterId, options, token);
        setCommunities(prev =>
          prev.map(c =>
            c.id === chapterId
              ? {
                  ...c,
                  ...(res?.name ? { name: res.name } : {}),
                  parent_community_id: null,
                  parentCommunityId: null,
                  chapter_status: 'approved',
                  chapter_royalty: 0,
                  umbrella_pli_covers_chapters: false,
                  logo_url: '',
                }
              : c
          )
        );
        return res;
      },
      reclaimChapterLeadership: async (chapterId, options = {}) => {
        const token = await getActiveToken();
        const res = await reclaimChapterLeadershipAction(chapterId, options, token);
        await refreshData();
        return res;
      },
      toggleChapterPause: async (chapterId, paused) => {
        const token = await getActiveToken();
        const res = await toggleChapterPauseAction(chapterId, paused, token);
        setCommunities(prev =>
          prev.map(c =>
            c.id === chapterId
              ? { ...c, listing_mode: res?.listingMode || (paused ? 'draft' : 'hosted') }
              : c
          )
        );
        return res;
      },
      stepDownFromChapter: async (chapterId) => {
        const token = await getActiveToken();
        const res = await stepDownFromChapterAction(chapterId, token);
        await refreshData();
        return res;
      },
      transferChapterLeadership: async (chapterId, newLeaderUserId) => {
        const token = await getActiveToken();
        const res = await transferChapterLeadershipAction(chapterId, newLeaderUserId, token);
        await refreshData();
        return res;
      },
      generateChapterHandoverCode: async (chapterId, options = {}) => {
        const token = await getActiveToken();
        return await generateChapterHandoverCodeAction(chapterId, token, options);
      },
      claimChapterHandover: async (chapterId, code) => {
        const token = await getActiveToken();
        const res = await claimChapterHandoverAction(chapterId, code, token);
        await refreshData();
        return res;
      },
      broadcastToChapters: async (parentCommunityId, payload) => {
        if (isSimulating && simulatorReadOnly) {
          throw new Error('Read-Only Simulation Mode is active — tap "🔒 Safe" in the top bar to send live broadcasts.');
        }
        const token = await getActiveToken();
        return await broadcastToChaptersAction(parentCommunityId, payload, token);
      },
      trackDirectoryClick: async (communityId) => {
        try {
          const res = await trackDirectoryClickAction(communityId);
          if (res?.ok && typeof res.count === 'number') {
            setCommunities((prev) =>
              prev.map((c) => (c.id === communityId ? { ...c, directory_click_count: res.count } : c))
            );
          }
          return res;
        } catch {
          return { ok: false };
        }
      },
      requestCommunityClaimOrRemoval: async (communityId, payload) => {
        const token = await getActiveToken().catch(() => null);
        return await requestCommunityClaimOrRemovalAction(communityId, payload, token);
      },
      signCommunityWaiver: async (communityId, payload = {}) => {
        const token = await getActiveToken();
        const res = await signCommunityWaiverAction(communityId, payload, token);
        if (res?.signed && res?.userId) {
          const sigObj = res.signature || {
            signed_at: res.signedAt,
            name: user?.name || 'Member',
            typed_name: payload?.typedName || user?.name || 'Member',
            photo_opt_out: Boolean(payload?.photoOptOut),
          };
          setCommunities((prev) =>
            prev.map((c) =>
              c.id === communityId
                ? {
                    ...c,
                    waiver_signatures: {
                      ...(c.waiver_signatures || {}),
                      [res.userId]: sigObj,
                    },
                  }
                : c
            )
          );
        }
        return res;
      },
      sendVenueWeatherAlert: async (eventId, payload) => {
        const token = await getActiveToken();
        const res = await sendVenueWeatherAlertAction(eventId, payload, token);
        if (res?.updated) {
          setEvents((prev) =>
            prev.map((e) =>
              e.id === eventId
                ? {
                    ...e,
                    description: res.description !== undefined ? res.description : e.description,
                    location: res.location !== undefined ? res.location : e.location,
                  }
                : e
            )
          );
        }
        return res;
      },
      saveEventCrewPlan: async (communityId, eventId, plan) => {
        const token = await getActiveToken();
        const res = await saveEventCrewPlanAction(communityId, eventId, plan, token);
        if (res?.plan) {
          crewPlansByCommRef.current[communityId] = {
            ...(crewPlansByCommRef.current[communityId] || {}),
            [eventId]: res.plan,
          };
          setCommunities((prev) =>
            prev.map((c) =>
              c.id === communityId
                ? { ...c, event_crew_plans: { ...(c.event_crew_plans || {}), [eventId]: res.plan } }
                : c
            )
          );
        }
        return res;
      },
      toggleCrewShiftSignup: async (communityId, eventId, roleId) => {
        const token = await getActiveToken();
        const res = await toggleCrewShiftSignupAction(communityId, eventId, roleId, token);
        if (res?.plan) {
          crewPlansByCommRef.current[communityId] = {
            ...(crewPlansByCommRef.current[communityId] || {}),
            [eventId]: res.plan,
          };
          setCommunities((prev) =>
            prev.map((c) =>
              c.id === communityId
                ? { ...c, event_crew_plans: { ...(c.event_crew_plans || {}), [eventId]: res.plan } }
                : c
            )
          );
        }
        return res;
      },
      toggleCrewTaskDone: async (communityId, eventId, taskId) => {
        const token = await getActiveToken();
        const res = await toggleCrewTaskDoneAction(communityId, eventId, taskId, token);
        if (res?.plan) {
          crewPlansByCommRef.current[communityId] = {
            ...(crewPlansByCommRef.current[communityId] || {}),
            [eventId]: res.plan,
          };
          setCommunities((prev) =>
            prev.map((c) =>
              c.id === communityId
                ? { ...c, event_crew_plans: { ...(c.event_crew_plans || {}), [eventId]: res.plan } }
                : c
            )
          );
        }
        return res;
      },
      sendCrewBroadcast: async (communityId, eventId, message) => {
        if (isSimulating && simulatorReadOnly) throw new Error('Read-Only Simulation Mode is active — switch off Read-Only in the top amber bar to send live broadcasts.');
        const token = await getActiveToken();
        return await sendCrewBroadcastAction(communityId, eventId, message, token);
      },
      pushSafetyModulesToChapters: async (parentCommunityId) => {
        if (isSimulating && simulatorReadOnly) throw new Error('Read-Only Simulation Mode is active — switch off Read-Only in the top amber bar to modify live chapters.');
        const token = await getActiveToken();
        const res = await pushSafetyModulesToChaptersAction(parentCommunityId, token);
        await refreshData?.();
        return res;
      },
      addPrescribingLink: async ({ label, communityId = null }) => {
        const token = await getActiveToken();
        const row = await createPrescribingLinkAction({ label, communityId }, token);
        if (row?.id) {
          const normalized = {
            id: row.id,
            name: row.label,
            label: row.label,
            communityId: row.community_id || null,
            uses: Number(row.uses || 0),
            created: row.created_at ? String(row.created_at).slice(0, 10) : new Date().toISOString().slice(0, 10),
          };
          setPrescribingLinks((prev) => [normalized, ...prev]);
          return normalized;
        }
        return null;
      },
      removePrescribingLink: async (linkId) => {
        const token = await getActiveToken();
        await deletePrescribingLinkAction(linkId, token);
        setPrescribingLinks((prev) => prev.filter((l) => l.id !== linkId));
      },
      declineChapter: async (chapterId, reason = '') => {
        const token = await getActiveToken();
        const res = await declineChapterAction(chapterId, reason, token);
        setCommunities(prev =>
          prev.map(c =>
            c.id === chapterId ? { ...c, chapter_status: 'declined' } : c
          )
        );
        return res;
      },
      toggleUserRole,
      promoteMember,
      removeMember,
      subscribeToPushNotifications,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      clearReadNotifications,
      feedPosts,
      experiences,
      setExperiences,
      services,
      reviews,
      addReview,
      savedItems,
      saveItem,
      unsaveItem,
      setReviews,
      connectedSocialAccounts,
      setConnectedSocialAccounts,
      createPost,
      broadcastHistory,
      createFeedPost,
      likeFeedPost,
      createFeedComment,
      whatsappSettings,
      setWhatsappSettings,
      platformBroadcast,
      checkInMember,
      refreshData,
      flushOfflineCheckinQueue,
      blockedUserIds,
      blockedByUserIds,
      isUserBlocked,
      blockUser,
      unblockUser,
      refreshBlockedUsers,
      carpools,
      setCarpools,
      offerCarpool,
      reserveCarpoolSeat,
      cancelCarpoolSeat,
      deleteCarpoolOffer,
      eventComments,
      addEventComment,
      deleteEventComment,
      chatReadReceipts,
      markChatRead,
      sponsors,
      sponsorshipAssignments,
      prescribingLinks,
      setPrescribingLinks,
      simulatorReadOnly,
      setSimulatorReadOnly,
      pitchService,
      updateServiceStatus,
      refreshPartnerProposals,
      theme, setTheme,
      highContrast, setHighContrast,
      largeText, setLargeText,
      textScale, setTextScale,
      reduceMotion, setReduceMotion,
      extraHints, setExtraHints,
      areaFilter, setAreaFilter, clearAreaFilter,
      deviceLocation, isLocatingDevice, detectDeviceLocation,
      getAffinityScore: (community) => {
        if (!user?.affinityProfile && !user?.interests) return 0;

        if (user?.gender === 'Male') {
          const name = community?.name?.toLowerCase() || '';
          const desc = community?.description?.toLowerCase() || '';
          if (name.includes('mum') || name.includes('women') || desc.includes('women only') || desc.includes('for mums') || desc.includes('mothers')) {
            return -100;
          }
        }

        const ap = user?.affinityProfile || { tagScores: {}, likedCommunityIds: [], passedCommunityIds: [] };
        const userInterests = user?.interests || [];
        const communityTags = community?.tags || [];
        // Tag overlap score (broad categories)
        const tagOverlap = communityTags.filter(tag => 
          userInterests.some(interest => interest.toLowerCase().includes(tag.toLowerCase()) || tag.toLowerCase().includes(interest.toLowerCase()))
        ).length;
        // Swipe affinity score (behavioural signal, weighted higher)
        const swipeScore = communityTags.reduce((sum, tag) => {
          const tagLower = tag.toLowerCase();
          return sum + Object.entries(ap.tagScores || {}).reduce((s, [k, v]) => {
            return tagLower.includes(k.toLowerCase()) || k.toLowerCase().includes(tagLower) ? s + v : s;
          }, 0);
        }, 0);
        // Liked community bonus
        const likedBonus = (ap.likedCommunityIds || []).includes(community?.id) ? 5 : 0;
        // Passed community penalty
        const passedPenalty = (ap.passedCommunityIds || []).includes(community?.id) ? -3 : 0;
        return (tagOverlap * 1.0) + (swipeScore * 1.5) + likedBonus + passedPenalty;
      }
    }}>
      {children}
    </AppContext.Provider>
  );
}

export const useAppContext = () => useContext(AppContext);
