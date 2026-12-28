"use client";
import { supabase } from '../../../src/lib/supabaseClient';
import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { CaretLeft as ChevronLeft, ShareNetwork as Share2, Heart, Car, MapPin, CalendarBlank as Calendar, Clock, Users, CheckCircle as CheckCircle2, Info, List, Pulse as Activity, Check, MapTrifold as Map, Ticket, CurrencyDollar as DollarSign, Copy, ArrowSquareOut as ExternalLink, NavigationArrow as Navigation, VideoCamera as Video, Warning as AlertTriangle, Image as ImageIcon, Scan as ScanLine, Archive, Repeat, ChatCircle as MessageCircle, Money as Banknote, CreditCard, LockSimple as Lock, CaretRight as ChevronRight, X, UserCheck, Shield, CaretDown as ChevronDown, Camera, Question as HelpCircle, ChatText as MessageSquare, Compass, TreeEvergreen as Trees, WifiSlash as WifiOff, Broadcast as Radio, Sparkle as Sparkles, QrCode, Bell, Play, FirstAidKit as HeartPulse } from '@phosphor-icons/react';
import { useAppContext } from '../../../src/context/AppContext';
import { useToast } from '../../../src/components/Toast';
import { hasValidRecordedInsurance, getEffectiveInsurance } from '../../../src/lib/insurance';
import { isCommunityDirectory } from '../../../src/lib/communityVisibility';
import {
  parseEventExtras,
  stripEventExtrasTags,
  getWhat3WordsUrl,
  hasCommunityModule,
  getUserWaiverStatus,
  getEventCrewPlan,
} from '../../../src/lib/communityExtras';
import { ClubWaiverModal } from '../../../src/components/CommunityModulesSection';
import InfoExplainer from '../../../src/components/InfoExplainer';
import { isEventPast, isEventUpcoming, isEventToday, parseEventDateTime, getEventCommGuards, downloadIcs, getGoogleCalendarEventUrl, getWhatsAppShareUrl, getCalendarFeedUrls, getUserCalendarFeedUrls } from '../../../src/lib/calendar';
import { formatEventDate } from '../../../src/lib/recurrence';
import {
  findKnownLocation,
  parseLocationCoords,
  cleanLocationName,
  formatShareLocation,
  geocodeLocation,
  DEFAULT_TW_CENTER
} from '../../../src/lib/location';
import { findEventByParam, getEventPath, getEventUrl, SITE_ORIGIN } from '../../../src/lib/eventLinks';
import { parseExperienceMeta, stripExperienceMeta, buildAffiliateUrl } from '../../../src/lib/experiencePricing';
import { extractVenuePerk, getLatestArrivalBeacon, isCheckedInRsvp, isCommunityFirstTimer, getEventCheckInCode } from '../../../src/lib/inPersonGraph';
import { resolveUserAvatar } from '../../../src/lib/avatar';
import { sanitizeUserBio } from '../../../src/lib/profileSanitize';
import { getCarpoolHandshakeMessage } from '../../../src/lib/carpool';
import { isHostOrPartnerMember, shouldAutoJoinPrimaryOnRsvp } from '../../../src/lib/eventCollaboration';
import { canViewCommunityContent, isCommunityInviteOnly } from '../../../src/lib/communityVisibility';

// Lazy-load heavy modals, QR scanner (jsqr), and below-the-fold / event-day modules
const DigitalTicket = dynamic(() => import('../../../src/components/DigitalTicket'), { ssr: false });
const GuestRsvpModal = dynamic(() => import('../../../src/components/GuestRsvpModal'), { ssr: false });
const CarpoolHub = dynamic(() => import('../../../src/components/CarpoolHub'), {
  ssr: false,
  loading: () => (
    <div style={{ padding: '18px', borderRadius: '16px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', color: 'var(--ink-muted)', fontSize: '0.84rem', textAlign: 'center' }}>
      Loading shared lifts…
    </div>
  ),
});
const QRScanner = dynamic(() => import('../../../src/components/QRScanner'), { ssr: false });
const RollCallModal = dynamic(() => import('../../../src/components/RollCallModal'), { ssr: false });
const ShareModal = dynamic(() => import('../../../src/components/ShareModal'), { ssr: false });
const ShareOptions = dynamic(() => import('../../../src/components/ShareOptions'), { ssr: false });
const EventRecapShareCard = dynamic(() => import('../../../src/components/EventRecapShareCard'), { ssr: false });
const EventDiscussion = dynamic(() => import('../../../src/components/EventDiscussion'), { ssr: false });
const PostMeetupAfterglow = dynamic(() => import('../../../src/components/PostMeetupAfterglow'), { ssr: false });
const PostMeetupReviewModal = dynamic(() => import('../../../src/components/PostMeetupReviewModal'), { ssr: false });
const ProximityCheckInCard = dynamic(() => import('../../../src/components/ProximityCheckInCard'), { ssr: false });
const LiveArrivalRadar = dynamic(() => import('../../../src/components/LiveArrivalRadar'), { ssr: false });
const InstallAppPromptCard = dynamic(() => import('../../../src/components/InstallAppPromptCard'), { ssr: false });
const EventFlyerGenerator = dynamic(() => import('../../../src/components/EventFlyerGenerator'), { ssr: false });
const StripeEmbeddedCheckoutModal = dynamic(() => import('../../../src/components/StripeEmbeddedCheckoutModal'), { ssr: false });
const EventCrewPanel = dynamic(() => import('../../../src/components/EventCrewPanel'), { ssr: false });
import SponsorExposureStrip from '../../../src/components/SponsorExposureStrip';
import ConfirmDialog, { useConfirmDialog } from '../../../src/components/ui/ConfirmDialog';

function isVideoMediaUrl(url) {
  return /\.(mp4|mov|webm|m4v|ogg)(\?|#|$)/i.test(String(url || ''));
}

function EventLocationMap({ location, event, isLocationShielded = false }) {
  const [copiedSms, setCopiedSms] = useState(false);
  const [mapType, setMapType] = useState('m'); // 'm' = Roadmap, 'k' = Satellite
  const [coords, setCoords] = useState(() => {
    const parsed = parseLocationCoords(location) || (event?.lat && event?.lng ? { lat: Number(event.lat), lng: Number(event.lng) } : null);
    if (parsed) return parsed;
    const known = findKnownLocation(location) || (event?.title ? findKnownLocation(event.title) : null);
    if (known) return { lat: known.lat, lng: known.lng };
    return null;
  });
  const [areaInfo, setAreaInfo] = useState(() => {
    const known = findKnownLocation(location) || (event?.title ? findKnownLocation(event.title) : null);
    return known?.area || '';
  });

  useEffect(() => {
    if (!location) return;

    // Check embedded or known first
    const parsed = parseLocationCoords(location) || (event?.lat && event?.lng ? { lat: Number(event.lat), lng: Number(event.lng) } : null);
    if (parsed) {
      setCoords(parsed);
      return;
    }

    const known = findKnownLocation(location) || (event?.title ? findKnownLocation(event.title) : null);
    if (known) {
      setCoords({ lat: known.lat, lng: known.lng });
      setAreaInfo(known.area || '');
      return;
    }

    // Geocode via smart fallback
    const controller = new AbortController();
    geocodeLocation(location, { signal: controller.signal })
      .then(res => {
        if (res && res.lat && res.lng) {
          setCoords({ lat: res.lat, lng: res.lng });
          if (res.area) setAreaInfo(res.area);
        } else {
          setCoords({ lat: DEFAULT_TW_CENTER[0], lng: DEFAULT_TW_CENTER[1] });
        }
      })
      .catch(() => {
        setCoords({ lat: DEFAULT_TW_CENTER[0], lng: DEFAULT_TW_CENTER[1] });
      });

    return () => controller.abort();
  }, [location, event]);

  if (isLocationShielded) {
    return (
      <div style={{ marginBottom: '32px' }}>
        <h3 style={{ fontSize: '1.2rem', margin: '0 0 12px 0', color: 'var(--white)', fontFamily: 'var(--font-heading)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <MapPin size={20} color="#fbbf24" /> Event Start Location
        </h3>
        <div style={{
          background: 'var(--surface-card)',
          border: '1px dashed rgba(245, 158, 11, 0.4)',
          borderRadius: '20px',
          padding: '32px 24px',
          textAlign: 'center',
          position: 'relative'
        }}>
          <div style={{
            width: '56px', height: '56px', borderRadius: '18px',
            background: 'rgba(245, 158, 11, 0.15)', border: '1px solid rgba(245, 158, 11, 0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto',
            color: '#fbbf24'
          }}>
            <Lock size={26} />
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--white)', marginBottom: '8px' }}>
            🔒 Secret Meeting Point & Route Pin
          </div>
          <p style={{ color: 'var(--slate-300)', fontSize: '0.9rem', maxWidth: '440px', margin: '0 auto 16px auto', lineHeight: 1.5 }}>
            This event requires host approval. The exact meeting point, live GPS pin, and route directions are kept private to protect the group and will be revealed immediately upon host approval.
          </p>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '8px 16px', borderRadius: '99px', background: 'rgba(255,255,255,0.05)', fontSize: '0.82rem', color: 'var(--slate-300)', border: '1px solid var(--hairline-border)' }}>
            <MapPin size={14} color="#ec4899" /> General Area: <strong>{areaInfo || 'Tunbridge Wells, Kent'}</strong>
          </div>
        </div>
      </div>
    );
  }

  const cleanName = cleanLocationName(location);

  // Construct Google Maps Search Query
  const searchQuery = coords
    ? `${coords.lat},${coords.lng}`
    : `${cleanName}${areaInfo ? `, ${areaInfo}` : ''}, UK`;

  const googleEmbedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(searchQuery)}&t=${mapType}&z=16&hl=en&output=embed`;

  const googleMapsUrl = coords
    ? `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanName + (areaInfo ? `, ${areaInfo}` : ''))}`;

  const appleMapsUrl = coords
    ? `https://maps.apple.com/?daddr=${coords.lat},${coords.lng}`
    : `https://maps.apple.com/?q=${encodeURIComponent(cleanName + (areaInfo ? `, ${areaInfo}` : ''))}`;

  return (
    <div style={{ marginBottom: '32px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
        <h3 style={{ fontSize: '1.2rem', margin: 0, color: 'var(--white)', fontFamily: 'var(--font-heading)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <MapPin size={20} color="var(--teal-400)" /> Event Start Location
        </h3>

        {/* Google Maps Layer Toggle: Map vs Satellite */}
        <div style={{ display: 'flex', gap: '4px', background: 'var(--surface-card)', padding: '3px', borderRadius: '8px', border: '1px solid var(--hairline-border-strong)' }}>
          <button
            type="button"
            onClick={() => setMapType('m')}
            style={{
              background: mapType === 'm' ? 'var(--brand-accent)' : 'transparent',
              color: mapType === 'm' ? '#FFFFFF' : 'var(--ink-secondary)',
              border: 'none',
              borderRadius: '6px',
              padding: '3px 8px',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            Google Map
          </button>
          <button
            type="button"
            onClick={() => setMapType('k')}
            style={{
              background: mapType === 'k' ? 'var(--brand-accent)' : 'transparent',
              color: mapType === 'k' ? '#FFFFFF' : 'var(--ink-secondary)',
              border: 'none',
              borderRadius: '6px',
              padding: '3px 8px',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            Satellite
          </button>
        </div>
      </div>

      {/* Google Maps Embed Container */}
      <div style={{
        borderRadius: '16px', overflow: 'hidden',
        border: '1px solid var(--hairline-border)',
        background: 'var(--slate-900)',
        marginBottom: '12px',
        position: 'relative',
        boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
        height: '240px'
      }}>
        <iframe
          title="Google Map Event Location"
          width="100%"
          height="240"
          style={{ border: 0, width: '100%', height: '240px', display: 'block' }}
          loading="lazy"
          allowFullScreen
          referrerPolicy="no-referrer-when-downgrade"
          src={googleEmbedUrl}
        />
        {coords && (
          <div style={{
            position: 'absolute', top: '10px', right: '10px', zIndex: 10,
            background: 'rgba(27, 27, 27, 0.88)', backdropFilter: 'blur(8px)',
            padding: '4px 10px', borderRadius: '14px', border: '1px solid var(--hairline-border-strong)',
            fontSize: '0.72rem', color: '#F27257', fontFamily: 'monospace',
            display: 'flex', alignItems: 'center', gap: '6px'
          }}>
            <span>📍 Google Maps</span>
            <span style={{ color: 'var(--slate-400)' }}>•</span>
            <span>{coords.lat.toFixed(4)}°, {coords.lng.toFixed(4)}°</span>
          </div>
        )}
      </div>

      {/* Location name + directions buttons */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px',
        background: 'var(--surface-card)',
        border: '1px solid var(--hairline-border)',
        borderRadius: '12px', padding: '14px 16px',
      }}>
        <div style={{ minWidth: '180px' }}>
          <div style={{ fontWeight: 600, color: 'var(--white)', fontSize: '0.98rem' }}>
            {cleanName}
          </div>
          {areaInfo && (
            <div style={{ fontSize: '0.8rem', color: 'var(--teal-400)', marginTop: '2px', fontWeight: 500 }}>
              {areaInfo}
            </div>
          )}
          <div style={{ fontSize: '0.78rem', color: 'var(--slate-400)', marginTop: '2px' }}>
            Tap below for directions to the start point
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => {
              const coordsStr = coords ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` : (event?.lat && event?.lng ? `${event.lat}, ${event.lng}` : cleanName);
              const mapsPinLine = coords ? `\n🗺️ Map Pin: https://maps.google.com/?q=${coords.lat.toFixed(5)},${coords.lng.toFixed(5)}` : '';
              const text = `${event?.title || 'Community Event'}\n📍 Start: ${cleanName}${event?.meetingPoint ? ' (Meeting point: ' + event.meetingPoint + ')' : ''}\n🧭 GPS: ${coordsStr}${mapsPinLine}\n📅 ${event?.date || ''} at ${event?.time || ''}`;
              if (typeof navigator !== 'undefined' && navigator.clipboard) {
                navigator.clipboard.writeText(text);
                setCopiedSms(true);
                setTimeout(() => setCopiedSms(false), 2500);
              }
            }}
            className="interactive-press"
            title="Copy GPS coordinates and meeting landmark for SMS sharing when there is zero mobile reception"
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '9px 14px', borderRadius: '10px',
              background: 'rgba(56,189,248,0.12)',
              border: '1px solid rgba(56,189,248,0.3)',
              color: '#7dd3fc', fontSize: '0.82rem', fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {copiedSms ? (
              <>
                <CheckCircle2 size={14} color="#34d399" />
                <span style={{ color: '#6ee7b7' }}>GPS Copied!</span>
              </>
            ) : (
              <>
                <Compass size={14} /> Copy Location
              </>
            )}
          </button>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="interactive-press"
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '9px 14px', borderRadius: '10px',
              background: 'rgba(235, 87, 56,0.12)',
              border: '1px solid rgba(235, 87, 56,0.3)',
              color: 'var(--teal-400)', fontSize: '0.82rem', fontWeight: 600,
              textDecoration: 'none', cursor: 'pointer',
            }}
          >
            <Navigation size={14} /> Open in Google Maps
          </a>
          <a
            href={appleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="interactive-press"
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '9px 14px', borderRadius: '10px',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              color: 'var(--white)', fontSize: '0.82rem', fontWeight: 600,
              textDecoration: 'none', cursor: 'pointer',
            }}
          >
            <ExternalLink size={14} /> Apple Maps
          </a>
        </div>
      </div>
    </div>
  );
}

export default function EventClient({ id }) {
  const router = useRouter();
  const { events, communities, communityMemberships = {}, user, users, reviews = [], eventRsvps, eventComments = {}, sponsors = [], sponsorshipAssignments = [], rsvpToEvent, updateAttendeeStatus, addEventPhoto, deleteEventPhoto, addEventComment, updateEvent, joinCommunity, checkInMember, trackDirectoryClick, carpools, reserveCarpoolSeat, subscribeToPushNotifications, refreshData, savedItems = [], saveItem, unsaveItem, isLoading: isAppLoading } = useAppContext();
  const { toast } = useToast();
  const { confirm, confirmDialogProps } = useConfirmDialog();
  const [event, setEvent] = useState(null);
  const [community, setCommunity] = useState(null);
  const searchParams = useSearchParams();
  
  const [checkoutState, setCheckoutState] = useState('idle');
  const [embeddedCheckout, setEmbeddedCheckout] = useState(null);
  const [showTicket, setShowTicket] = useState(null);
  const [showScanner, setShowScanner] = useState(false);
  const [showRollCallModal, setShowRollCallModal] = useState(false);
  const [showLeaderFullscreenQR, setShowLeaderFullscreenQR] = useState(false);
  const [leaderQrDataUrl, setLeaderQrDataUrl] = useState('');
  const [showPinCheckInCard, setShowPinCheckInCard] = useState(false);
  const [checkInTriggerCount, setCheckInTriggerCount] = useState(0);
  const [showPostMeetupReviewModal, setShowPostMeetupReviewModal] = useState(false);
  const [showDeclineReasons, setShowDeclineReasons] = useState(false);
  const [isNudgingNonResponders, setIsNudgingNonResponders] = useState(false);
  const handledPromptRef = useRef('');
  const [pushOptedInLocally, setPushOptedInLocally] = useState(false);
  const [showPaymentChoiceModal, setShowPaymentChoiceModal] = useState(false);
  const [showRsvpSuccessModal, setShowRsvpSuccessModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showFlyerModal, setShowFlyerModal] = useState(false);
  const [showWaiverModal, setShowWaiverModal] = useState(false);
  const [openCarpoolOfferSignal, setOpenCarpoolOfferSignal] = useState(0);
  const [claimingSeatId, setClaimingSeatId] = useState(null);
  const [hasCheckedInLocally, setHasCheckedInLocally] = useState(false);
  const [showAttendeesModal, setShowAttendeesModal] = useState(false);
  const [approvingUserId, setApprovingUserId] = useState(null);
  const [showRsvpPromptModal, setShowRsvpPromptModal] = useState(false);
  const [showGuestRsvpModal, setShowGuestRsvpModal] = useState(false);
  const [aiRsvpPrefill, setAiRsvpPrefill] = useState(null);
  const handledAiRsvpRef = useRef('');
  const [rsvpGuestEmail, setRsvpGuestEmail] = useState('');
  const [rsvpGuestName, setRsvpGuestName] = useState('');
  const [showCancelPaidConfirm, setShowCancelPaidConfirm] = useState(false);
  const [rsvpHasGuest, setRsvpHasGuest] = useState(false);
  const [rsvpAnswer, setRsvpAnswer] = useState('');
  const [rsvpEmergencyName, setRsvpEmergencyName] = useState('');
  const [rsvpEmergencyPhone, setRsvpEmergencyPhone] = useState('');
  const [rsvpSaveEmergencyToProfile, setRsvpSaveEmergencyToProfile] = useState(true);
  const [rsvpEmergencyError, setRsvpEmergencyError] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [eventTab, setEventTab] = useState('details'); // 'details' | 'crew' | 'chat' | 'photos'
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncTabFromHash = () => {
      const h = (window.location.hash || '').toLowerCase();
      if (h === '#crew' || h === '#shifts') {
        setEventTab('crew');
        setTimeout(() => {
          document.getElementById('event-crew-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 140);
      } else if (h === '#carpool') {
        setEventTab(hasCommunityModule(community, 'crew_roster') ? 'crew' : 'chat');
        setTimeout(() => {
          document.getElementById('carpool')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 140);
      } else if (h === '#discussion' || h === '#qna') {
        setEventTab('chat');
        const targetId = h.slice(1);
        setTimeout(() => {
          document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 140);
      } else if (h === '#event-memories-gallery' || h === '#photos') {
        setEventTab('photos');
        setTimeout(() => {
          document.getElementById('event-memories-gallery')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 140);
      }
    };
    syncTabFromHash();
    window.addEventListener('hashchange', syncTabFromHash);
    return () => window.removeEventListener('hashchange', syncTabFromHash);
  }, [community]);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!showRsvpPromptModal || !user?.id) return;
    setRsvpEmergencyError('');
    if (user.emergencyContactName && !rsvpEmergencyName) {
      setRsvpEmergencyName(user.emergencyContactName);
    }
    if (user.emergencyContactPhone && !rsvpEmergencyPhone) {
      setRsvpEmergencyPhone(user.emergencyContactPhone);
    }
    if (user.emergencyContactName && user.emergencyContactPhone) return;
    let cancelled = false;
    (async () => {
      try {
        const [{ getMyEmergencyContactAction }, { data: sessionData }] = await Promise.all([
          import('../../../src/lib/actions'),
          supabase.auth.getSession(),
        ]);
        const token = sessionData?.session?.access_token;
        if (!token || cancelled) return;
        const ec = await getMyEmergencyContactAction(token);
        if (cancelled) return;
        if (ec?.contactName) setRsvpEmergencyName((prev) => prev || ec.contactName);
        if (ec?.contactPhone) setRsvpEmergencyPhone((prev) => prev || ec.contactPhone);
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [showRsvpPromptModal, user?.id, user?.emergencyContactName, user?.emergencyContactPhone]);

  // Verify signed 1-tap AI RSVP handoff token (?ai_rsvp=...) safely server-side
  useEffect(() => {
    const aiToken = searchParams?.get('ai_rsvp');
    if (!aiToken || !event?.id) return;
    if (handledAiRsvpRef.current === `${event.id}:${aiToken}`) return;
    handledAiRsvpRef.current = `${event.id}:${aiToken}`;

    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/public/ai-rsvp/verify?token=${encodeURIComponent(aiToken)}&eventId=${encodeURIComponent(event.id)}`
        );
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok || !data?.valid || !data?.prefill) {
          toast?.info?.('AI booking link expired', data?.error || 'You can still RSVP directly below.');
          return;
        }
        setAiRsvpPrefill(data.prefill);
        const price = Number(event.ticketPrice || event.ticket_price || 0);
        if (price > 0) {
          toast?.info?.('Ready to book', 'Prepared by your AI assistant — tap Book Ticket below to complete checkout.');
        } else if (!user?.id) {
          setShowGuestRsvpModal(true);
        } else {
          setShowRsvpPromptModal(true);
        }
      } catch {}
    })();

    return () => {
      active = false;
    };
  }, [searchParams, event?.id, event?.ticketPrice, event?.ticket_price, user?.id, toast]);
  const [activePhotoModal, setActivePhotoModal] = useState(null);
  const [showEarlierSeries, setShowEarlierSeries] = useState(false);
  const photoInputRef = useRef(null);
  const heroImgRef = useRef(null);
  const heroFrameRef = useRef(null);
  const [heroImgNeedsContain, setHeroImgNeedsContain] = useState(false);

  const heroImageUrl = event?.image || community?.cover_image || community?.image || 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=1200&q=80';

  const evaluateHeroImage = (imgEl) => {
    if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return;
    const imgRatio = imgEl.naturalWidth / imgEl.naturalHeight;
    const isPortrait = imgEl.naturalHeight > imgEl.naturalWidth;
    const isSmall = imgEl.naturalWidth < 900;
    const frameEl = heroFrameRef.current;
    let ratioMismatch = false;
    if (frameEl && frameEl.clientWidth > 0 && frameEl.clientHeight > 0) {
      const frameRatio = frameEl.clientWidth / frameEl.clientHeight;
      ratioMismatch = Math.abs(imgRatio - frameRatio) / frameRatio > 0.38;
    }
    setHeroImgNeedsContain(isPortrait || isSmall || ratioMismatch);
  };

  useEffect(() => {
    setHeroImgNeedsContain(false);
    const runCheck = () => {
      if (heroImgRef.current?.complete && heroImgRef.current?.naturalWidth > 0) {
        evaluateHeroImage(heroImgRef.current);
      }
    };
    runCheck();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', runCheck);
      return () => window.removeEventListener('resize', runCheck);
    }
  }, [heroImageUrl]);

  const isLeader = Boolean(
    user?.isAdmin ||
    user?.ledCommunities?.includes(event?.communityId) ||
    (Array.isArray(event?.collabCommunityIds) && event.collabCommunityIds.some(cid => user?.ledCommunities?.includes(cid)))
  );

  useEffect(() => {
    if (!showLeaderFullscreenQR || !event?.id) return;
    let cancelled = false;
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : SITE_ORIGIN;
    const walkInUrl = `${origin}${getEventPath(event, events)}?walkin=1`;
    import('qrcode')
      .then((mod) => {
        const qr = mod.default || mod;
        return qr.toDataURL(walkInUrl, {
          width: 340,
          margin: 2,
          color: { dark: '#111111', light: '#FFFFFF' },
        });
      })
      .then((url) => {
        if (!cancelled) setLeaderQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showLeaderFullscreenQR, event, events]);

  const handleScan = async (payload) => {
    let scannedUserId = payload;
    if (typeof payload === 'object' && payload.userId) {
      scannedUserId = payload.userId;
    }
    try {
      const member = (users || []).find(u => u.id === scannedUserId);
      const name = member?.name || (typeof payload === 'object' ? payload.userName : '') || 'Member';
      const existing = (eventRsvps?.[event?.id] || []).find(
        (r) => (r.userId || r.user_id) === scannedUserId
      );
      if (isCheckedInRsvp(existing)) {
        toast.info('Already Checked In ✓', `${name} was already checked in (e.g. via GPS proximity).`);
        return;
      }
      if (typeof checkInMember === 'function') {
        await checkInMember(event.id, scannedUserId, true);
      }
      toast.success('Ticket Verified! ✓', `${name} has been checked in.`);
    } catch(e) {
      toast.error('Scan Failed', 'Could not verify ticket.');
    }
  };

  useEffect(() => {
    if (events && communities) {
      const e = findEventByParam(events, id);
      if (e) {
        setEvent(e);
        const c = communities.find(c => c.id === e.communityId);
        setCommunity(c);

        // Address bar normalization: if accessed via UUID, update URL to clean slug
        try {
          const cleanPath = getEventPath(e, events);
          if (typeof window !== 'undefined' && window.location.pathname !== cleanPath) {
            window.history.replaceState(null, '', cleanPath + window.location.search);
          }
        } catch (err) {}

        // Cache event and community locally for offline zero-signal access on trails
        try {
          localStorage.setItem(`more_cached_event_${id}`, JSON.stringify({ event: e, community: c, ts: Date.now() }));
        } catch (err) {}
        return;
      }
    }

    // Zero-signal offline recovery: load cached event from localStorage if offline
    try {
      const cached = localStorage.getItem(`more_cached_event_${id}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.event && parsed.community) {
          setEvent(parsed.event);
          setCommunity(parsed.community);
        }
      }
    } catch (err) {}
  }, [events, communities, id]);

  const partnerCommunities = useMemo(() => {
    if (!event?.collabCommunityIds || !communities) return [];
    return communities.filter(c => event.collabCommunityIds.includes(c.id));
  }, [event, communities]);

  const myCoHostPartner = useMemo(() => {
    if (!partnerCommunities.length || !user) return null;
    const myIds = new Set([
      ...(user.joinedCommunities || []),
      ...(user.ledCommunities || []),
    ]);
    return partnerCommunities.find(c => myIds.has(c.id)) || null;
  }, [partnerCommunities, user]);

  const isMyPrimaryCommunity = Boolean(
    community?.id &&
    (user?.joinedCommunities?.includes(community.id) || user?.ledCommunities?.includes(community.id))
  );

  const seriesEvents = useMemo(() => {
    if (!event || !events) return [];
    const targetTitle = event.title?.trim().toLowerCase();
    const sorted = events
      .filter(
        (e) =>
          e.communityId === event.communityId &&
          e.title?.trim().toLowerCase() === targetTitle &&
          e.status !== 'cancelled' &&
          e.status !== 'proposed'
      )
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    // Deduplicate by date so the series switcher never displays duplicate dates
    const byDate = Object.create(null);
    for (const item of sorted) {
      const key = item.date || item.id;
      if (!byDate[key] || item.id === event.id) {
        byDate[key] = item;
      }
    }
    return Object.values(byDate);
  }, [event, events]);
  const currentSeriesIndex = event ? seriesEvents.findIndex(e => e.id === event.id) : -1;

  const isWalkInQrVisit = searchParams?.get('walkin') === '1';

  useEffect(() => {
    if (searchParams?.get('checkout') === 'success' && event?.id && user?.id) {
      setShowRsvpSuccessModal(true);
      toast.success('Ticket Confirmed!', 'Your payment was processed and your ticket is saved.');
      if (typeof refreshData === 'function') {
        refreshData();
        setTimeout(() => refreshData(), 2500);
      }
    }
  }, [searchParams, event?.id, user?.id]);

  const walkInAutoHandledRef = useRef(false);

  useEffect(() => {
    if (!isWalkInQrVisit || !event?.id) return;
    if (!user?.id) {
      setShowGuestRsvpModal(true);
      return;
    }
    if (walkInAutoHandledRef.current) return;
    walkInAutoHandledRef.current = true;

    const alreadyChecked = Boolean(
      hasCheckedInLocally ||
        (eventRsvps?.[event.id] || []).some(
          (r) => (r.userId || r.user_id) === user.id && isCheckedInRsvp(r)
        )
    );
    if (alreadyChecked) {
      toast.info("You're already checked in! ✓", "No need to scan again — here's your verified pass.");
      setShowTicket(event);
    } else if (typeof checkInMember === 'function') {
      checkInMember(event.id, user.id, true)
        .then(() => {
          setHasCheckedInLocally(true);
          toast.success('Checked In via QR! ✓', `Welcome to ${event.title}.`);
          setShowTicket(event);
        })
        .catch((err) => {
          walkInAutoHandledRef.current = false;
          toast.error('Check-in could not be completed', err?.message || 'Please RSVP or ask the host to check you in.');
        });
    }
  }, [isWalkInQrVisit, event?.id, user?.id]);

  // ALL HOOKS MUST RUN UNCONDITIONALLY AT THE TOP LEVEL BEFORE ANY EARLY RETURNS
  const rsvps = event?.id ? (eventRsvps[event.id] || []) : [];
  const confirmedAttendees = useMemo(() => (rsvps || []).filter(r => r.status === 'going'), [rsvps]);

  // Familiar Faces Social Proof (people user has walked with on past events)
  const myPastAttendedEventIds = useMemo(() => {
    if (!user?.id) return new Set();
    const ids = new Set();
    Object.entries(eventRsvps || {}).forEach(([evId, rList]) => {
      if (rList?.some(r => r.userId === user.id && r.status === 'going')) {
        const ev = (events || []).find(e => e.id === evId);
        if (ev && isEventPast(ev)) ids.add(evId);
      }
    });
    return ids;
  }, [user?.id, eventRsvps, events]);

  const familiarCohorts = useMemo(() => {
    const cohorts = new Set();
    myPastAttendedEventIds.forEach(evId => {
      const rList = (eventRsvps || {})[evId] || [];
      rList.forEach(r => {
        if (r.userId !== user?.id && r.status === 'going') {
          cohorts.add(r.userId);
        }
      });
    });
    return cohorts;
  }, [myPastAttendedEventIds, eventRsvps, user?.id]);

  const familiarFaces = useMemo(() => {
    if (!familiarCohorts.size) return [];
    return confirmedAttendees.filter(att => familiarCohorts.has(att.userId));
  }, [confirmedAttendees, familiarCohorts]);

  const hasReviewedCommunity = useMemo(() => {
    const cid = community?.id || event?.communityId;
    if (!user?.id || !cid) return false;
    return (reviews || []).some((r) => r.user_id === user.id && r.target_id === cid);
  }, [reviews, user?.id, community?.id, event?.communityId]);

  const nextCommunityEvent = useMemo(() => {
    const cid = community?.id || event?.communityId;
    if (!event?.id || !cid) return null;
    return (events || [])
      .filter(
        (e) =>
          e?.id !== event.id &&
          e.communityId === cid &&
          e.status !== 'cancelled' &&
          e.status !== 'proposed' &&
          isEventUpcoming(e)
      )
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))[0] || null;
  }, [events, event?.id, event?.communityId, community?.id]);

  // Deep-linked notification prompts (?prompt=review | photos | checkin | pass)
  const promptParam = searchParams?.get('prompt');
  useEffect(() => {
    if (!event?.id || !community?.id) return;

    let resolvedPrompt = promptParam || '';
    if (!resolvedPrompt && typeof window !== 'undefined') {
      try {
        resolvedPrompt = new URLSearchParams(window.location.search).get('prompt') || '';
      } catch {}
    }
    if (!resolvedPrompt && typeof window !== 'undefined') {
      try {
        const rawPending = sessionStorage.getItem('more_pending_prompt');
        if (rawPending) {
          const parsed = JSON.parse(rawPending);
          const isFresh = parsed?.ts && Date.now() - parsed.ts < 30000;
          const matchesEvent =
            parsed?.eventParam === event.id ||
            parsed?.eventParam === id ||
            getEventPath(event, events).endsWith(`/${parsed?.eventParam}`);
          if (isFresh && matchesEvent && parsed?.prompt) {
            resolvedPrompt = parsed.prompt;
            sessionStorage.removeItem('more_pending_prompt');
          }
        }
      } catch {}
    }

    if (!resolvedPrompt) return;
    const promptKey = `${event.id}:${resolvedPrompt}`;
    if (handledPromptRef.current === promptKey) return;
    handledPromptRef.current = promptKey;

    if (resolvedPrompt === 'review') {
      setShowPostMeetupReviewModal(true);
    } else if (resolvedPrompt === 'pass' || resolvedPrompt === 'ticket') {
      setShowTicket(event);
    } else if (resolvedPrompt === 'checkin') {
      setShowPinCheckInCard(true);
      setCheckInTriggerCount((n) => n + 1);
      setTimeout(() => {
        const el = typeof document !== 'undefined' ? document.getElementById('proximity-checkin-card') : null;
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 180);
    } else if (resolvedPrompt === 'photos' || resolvedPrompt === 'media') {
      setEventTab('photos');
      setTimeout(() => {
        const el = typeof document !== 'undefined' ? document.getElementById('event-memories-gallery') : null;
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 180);
    }

    // Strip ?prompt= slightly after opening so Next.js hydration never cancels the modal open
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      setTimeout(() => {
        try {
          const url = new URL(window.location.href);
          if (url.searchParams.has('prompt')) {
            url.searchParams.delete('prompt');
            window.history.replaceState({}, '', url.pathname + url.search + url.hash);
          }
        } catch {
          // Ignore URL cleanup errors
        }
      }, 120);
    }
  }, [promptParam, event?.id, community?.id, id, events]);

  if (!event || !community) {
    if (isAppLoading || (events.length === 0 && communities.length === 0)) {
      return (
        <div style={{ maxWidth: '820px', margin: '0 auto', padding: '24px 16px 80px', minHeight: '100dvh' }} aria-busy="true" aria-label="Loading event">
          <div className="skeleton" style={{ width: '100%', height: '260px', borderRadius: '20px', marginBottom: '20px' }} />
          <div className="skeleton-card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="skeleton skeleton-line medium" style={{ height: '24px' }} />
            <div className="skeleton skeleton-line short" style={{ height: '14px' }} />
            <div className="skeleton skeleton-line full" style={{ height: '14px' }} />
            <div className="skeleton skeleton-line full" style={{ height: '14px' }} />
          </div>
        </div>
      );
    }
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '75dvh', padding: '24px' }}>
        <div className="glass-panel" style={{ maxWidth: '420px', width: '100%', padding: '32px 24px', borderRadius: '24px', textAlign: 'center' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '18px', background: 'var(--brand-accent-soft)', color: 'var(--brand-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Calendar size={26} />
          </div>
          <h2 style={{ margin: '0 0 8px', fontFamily: 'var(--font-heading)', fontSize: '1.35rem', color: 'var(--ink-primary)' }}>
            Event Not Found
          </h2>
          <p style={{ margin: '0 0 22px', fontSize: '0.9rem', lineHeight: 1.5, color: 'var(--ink-muted)' }}>
            This event may have been removed or the link may be out of date.
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => router.back()}
              className="btn interactive-press"
              style={{ padding: '11px 18px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-primary)', fontWeight: 600, cursor: 'pointer' }}
            >
              Go Back
            </button>
            <button
              type="button"
              onClick={() => router.push('/events')}
              className="btn btn-primary interactive-press"
              style={{ padding: '11px 20px', borderRadius: '12px', fontWeight: 700, cursor: 'pointer' }}
            >
              Browse Events
            </button>
          </div>
        </div>
      </div>
    );
  }

  const myRsvp = rsvps.find(r => r.userId === user?.id);
  const isGoing = myRsvp?.status === 'going';
  const isDeclined = myRsvp?.status === 'declined';
  const isPendingApproval = myRsvp?.status === 'pending_approval';
  const isWaitlisted = myRsvp?.status === 'waitlist';
  const waitlist = rsvps.filter(r => r.status === 'waitlist');
  const declinedAttendees = rsvps.filter(r => r.status === 'declined');
  const respondedUserIds = new Set(rsvps.map(r => r.userId).filter(Boolean));
  const groupMemberIds = (() => {
    const ids = new Set();
    const commIds = [event.communityId, ...(Array.isArray(event.collabCommunityIds) ? event.collabCommunityIds : [])].filter(Boolean);
    commIds.forEach((cid) => {
      (communityMemberships?.[cid] || []).forEach((m) => {
        if (m?.userId && m.userId !== user?.id) ids.add(m.userId);
      });
    });
    return Array.from(ids);
  })();
  const nonResponderCount = groupMemberIds.filter((uid) => !respondedUserIds.has(uid)).length;

  const handleDeclineRsvp = async (reason = '') => {
    if (!user?.id) {
      router.push(`/login?redirect=/events/${id}`);
      return;
    }
    try {
      await rsvpToEvent(event.id, 'declined', 'free', null, { answer: reason || '' });
      setShowDeclineReasons(false);
      toast.info(
        "Marked as Can't Go",
        reason ? `Reason saved: ${reason}. You can switch to Going anytime.` : 'Thanks for letting the host know! You can switch to Going anytime.'
      );
    } catch (err) {
      toast.error('Could not update response', err?.message || 'Please try again.');
    }
  };

  const handleNudgeNonResponders = async () => {
    if (isNudgingNonResponders || nonResponderCount === 0) return;
    const confirmed = await confirm({
      title: `Send RSVP nudge to ${nonResponderCount} ${nonResponderCount === 1 ? 'person' : 'people'}?`,
      description: `This sends a friendly reminder to members who haven't replied yet for "${event?.title || 'this event'}".`,
      confirmLabel: 'Send nudge',
      tone: 'primary',
    });
    if (!confirmed) return;
    setIsNudgingNonResponders(true);
    try {
      const [{ nudgeNonRespondersAction }, { data: sessionData }] = await Promise.all([
        import('../../../src/lib/actions'),
        supabase.auth.getSession(),
      ]);
      const res = await nudgeNonRespondersAction(event.id, sessionData?.session?.access_token);
      if (res?.count > 0) {
        toast.success('Nudge Sent! 📅', `Reminded ${res.count} ${res.count === 1 ? 'person' : 'people'} who hadn't replied yet.`);
      } else {
        toast.info('All Caught Up', res?.message || 'Everyone has already replied or been nudged.');
      }
    } catch (err) {
      toast.error('Nudge Failed', err?.message || 'Could not send RSVP nudge.');
    } finally {
      setIsNudgingNonResponders(false);
    }
  };
  const myWaitlistPos = isWaitlisted ? waitlist.findIndex(r => r.userId === user?.id) + 1 : 0;
  const isCashAttendee = myRsvp?.ticketType === 'cash_on_arrival';
  const usedSeatsCount = rsvps
    .filter((r) => r.status === 'going' || r.status === 'checked_in')
    .reduce((sum, r) => sum + (r.guestName && String(r.guestName).trim() ? 2 : 1), 0);
  const spotsLeft = event.maxCapacity ? Math.max(0, event.maxCapacity - usedSeatsCount) : null;
  const isSoldOut = spotsLeft !== null && spotsLeft <= 0;
  const isMember = isHostOrPartnerMember(user, event);

  const requiresHostApproval = Boolean(
    event?.requireApproval || 
    event?.require_approval || 
    (event?.description && event?.description.includes('[Host Approval Required]'))
  );
  const requiresEmergencyContact = Boolean(
    event?.requireEmergencyContact ||
    event?.require_emergency_contact ||
    (event?.description && event?.description.includes('[Emergency Contact Required]'))
  );
  const expMeta = parseExperienceMeta(event?.description);
  const isAffiliateGroupTrip = expMeta?.bookingModel === 'affiliate_host_pass';
  const tripProvider = expMeta?.provider || 'Viator';
  const minTripGroup = expMeta?.minGroupSize || event?.minGroupSize || 6;
  const supplierEstimate = expMeta?.supplierEstimate || 35;
  const trackedProviderUrl = expMeta?.productUrl
    ? buildAffiliateUrl(expMeta.productUrl, {
        communityId: event.communityId,
        leaderId: community?.leaderId,
        experienceId: expMeta.baseExperienceId,
        eventId: event.id,
      })
    : '';
  const eventExtras = parseEventExtras(event?.description);
  const cleanDescription = stripExperienceMeta(
    stripEventExtrasTags(
      (event?.description || '')
        .replace(/\[Host Approval Required\]/g, '')
        .replace(/\[Emergency Contact Required\]/g, '')
        .replace(/\s*\[Venue Perk:\s*[^\]]+\]/gi, '')
    )
  );
  const canSeeSecretLocation = !requiresHostApproval || isGoing || isLeader;
  const pendingAttendees = (rsvps || []).filter(r => r.status === 'pending_approval');


  const handlePhotoUpload = async (e) => {
    const selectedFiles = Array.from(e.target.files || []).slice(0, 12);
    if (selectedFiles.length === 0) return;
    setIsUploadingPhoto(true);
    setUploadProgressText(selectedFiles.length > 1 ? `1/${selectedFiles.length}` : '');
    try {
      await addEventPhoto(event.id, selectedFiles, (done, total) => {
        if (total > 1) setUploadProgressText(`${done}/${total}`);
      });
      if (selectedFiles.length > 1) {
        toast.success(`${selectedFiles.length} Memories Shared! 📸`, 'Added to communal event photos & videos.');
      } else {
        const isVideo = Boolean(selectedFiles[0].type?.startsWith('video/') || isVideoMediaUrl(selectedFiles[0].name));
        toast.success(
          isVideo ? 'Video Shared! 🎬' : 'Photo Shared! 📸',
          'Added to communal event memories.'
        );
      }
    } catch (err) {
      console.error(err);
      toast.error('Upload Failed', err?.message || 'Could not upload media. Please try again.');
    } finally {
      setIsUploadingPhoto(false);
      setUploadProgressText('');
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleJoinAndRSVP = async () => {
    if (!user?.id) {
      router.push(`/login?redirect=/events/${id}`);
      return;
    }
    if (!isMember) {
      await joinCommunity(event.communityId);
      toast.success('Joined Community!', `You are now a member of ${community.name}`);
    }
    handleRSVP();
  };

  const executeStripeCheckout = async (checkoutOpts = {}) => {
    setCheckoutState('processing');
    const referredBy = searchParams?.get('ref') || null;
    const bringingGuest = Boolean(checkoutOpts.hasGuest ?? rsvpHasGuest);
    const guestNameVal = String(checkoutOpts.guestName ?? (bringingGuest ? rsvpGuestName : '') ?? '').trim();
    const guestEmailVal = String(checkoutOpts.guestEmail ?? (bringingGuest ? rsvpGuestEmail : '') ?? '').trim();
    const qty = bringingGuest ? 2 : 1;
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
          type: 'event',
          eventId: event.id,
          userId: user.id,
          price: event.ticketPrice,
          title: event.title,
          communityId: event.communityId,
          referredBy,
          quantity: qty,
          guestName: guestNameVal,
          guestEmail: guestEmailVal,
        })
      });
      const data = await res.json();
      if (res.ok && data?.embedded && data?.clientSecret && !data?.simulated) {
        setShowPaymentChoiceModal(false);
        setEmbeddedCheckout({
          clientSecret: data.clientSecret,
          stripeAccount: data.stripeAccount || null,
          sessionId: data.sessionId || null,
          returnUrl: data.returnUrl || null,
          title: event.title || 'Event Ticket Checkout',
        });
        return;
      }
      if (res.ok && data?.url && !data?.simulated) {
        window.location.href = data.url;
        return;
      }
      toast.error('Ticket Checkout Failed', data?.error || 'Unable to open checkout session.');
    } catch (err) {
      console.error('Stripe checkout error:', err);
      toast.error('Checkout Error', 'Unable to connect to payment server. Please try again.');
    } finally {
      setCheckoutState('idle');
    }
  };

  const executeCashRsvp = async () => {
    setCheckoutState('processing');
    try {
      const referredBy = searchParams?.get('ref') || null;
      await rsvpToEvent(event.id, 'going', 'cash_on_arrival', referredBy, {
        guestName: rsvpHasGuest ? rsvpGuestName.trim() : null,
        guestEmail: rsvpHasGuest ? rsvpGuestEmail.trim() : null,
        answer: rsvpAnswer.trim() || null,
        emergencyContactName: rsvpEmergencyName.trim() || null,
        emergencyContactPhone: rsvpEmergencyPhone.trim() || null,
        saveEmergencyToProfile: rsvpSaveEmergencyToProfile,
      });
      setShowPaymentChoiceModal(false);
      setShowRsvpSuccessModal(true);
      toast.success('Spot Reserved!', `Please bring £${event.ticketPrice.toFixed(2)} cash on arrival.`);
    } catch (err) {
      console.error('Cash RSVP error:', err);
      toast.error('Reservation Error', err?.message || 'Unable to reserve spot. Please try again.');
    } finally {
      setCheckoutState('idle');
    }
  };

  const handleRSVP = async (rsvpOptions = {}) => {
    if (!user?.id) {
      router.push(`/login?redirect=/events/${id}`);
      return;
    }
    const isCancellingOrLeaving = Boolean(isGoing || isWaitlisted || isPendingApproval);
    if (requiresEmergencyContact && !isCancellingOrLeaving) {
      const ecName = String(rsvpOptions.emergencyContactName ?? rsvpEmergencyName ?? '').trim();
      const ecPhone = String(rsvpOptions.emergencyContactPhone ?? rsvpEmergencyPhone ?? '').trim();
      if (!ecName || ecPhone.replace(/[^0-9+]/g, '').length < 6) {
        setRsvpEmergencyError('Please enter an emergency contact name and valid phone number before confirming.');
        setShowRsvpPromptModal(true);
        return;
      }
      setRsvpEmergencyError('');
      rsvpOptions = {
        ...rsvpOptions,
        emergencyContactName: ecName,
        emergencyContactPhone: ecPhone,
        saveEmergencyToProfile: rsvpOptions.saveEmergencyToProfile ?? rsvpSaveEmergencyToProfile,
      };
    }
    if (shouldAutoJoinPrimaryOnRsvp({ user, event, isGoing, isPendingApproval })) {
      await joinCommunity(event.communityId);
    }
    if (isWaitlisted) {
      await rsvpToEvent(event.id, 'not_going');
      toast.info('Left Waitlist', 'You have been removed from the waitlist.');
      return;
    }
    if (isPendingApproval) {
      await rsvpToEvent(event.id, 'not_going');
      toast.info('Request Withdrawn', 'Your request to join has been cancelled.');
      return;
    }
    if (isSoldOut && !isGoing) {
      await rsvpToEvent(event.id, 'waitlist', 'free', null, rsvpOptions);
      setShowRsvpPromptModal(false);
      toast.success('Joined Waitlist!', `You are #${waitlist.length + 1} in line. If a spot opens up, we will notify you.`);
      return;
    }
    if (requiresHostApproval && !isGoing && !isLeader) {
      await rsvpToEvent(event.id, 'pending_approval', 'free', null, rsvpOptions);
      setShowRsvpPromptModal(false);
      toast.success('Request Sent! ⏳', 'The host will review your request. Exact meeting location will be revealed once approved.');
      return;
    }
    if (event.ticketPrice > 0 && !isGoing) {
      if (requiresEmergencyContact && rsvpOptions.emergencyContactName && rsvpOptions.emergencyContactPhone) {
        try {
          const [{ saveEventEmergencyContactAction }, { data: sessionData }] = await Promise.all([
            import('../../../src/lib/actions'),
            supabase.auth.getSession(),
          ]);
          if (sessionData?.session?.access_token) {
            await saveEventEmergencyContactAction(
              event.id,
              rsvpOptions.emergencyContactName,
              rsvpOptions.emergencyContactPhone,
              rsvpOptions.saveEmergencyToProfile !== false,
              sessionData.session.access_token
            );
          }
        } catch (ecErr) {
          toast.error('Emergency Contact Error', ecErr?.message || 'Could not save emergency contact.');
          return;
        }
      }
      if (event.allowCash || event.allow_cash) {
        setShowRsvpPromptModal(false);
        setShowPaymentChoiceModal(true);
        return;
      }
      executeStripeCheckout({
        hasGuest: Boolean(rsvpOptions.guestName || rsvpHasGuest),
        guestName: rsvpOptions.guestName,
        guestEmail: rsvpOptions.guestEmail,
      });
    } else {
      if (isGoing && Number(event.ticketPrice) > 0 && !rsvpOptions.confirmedPaidCancel) {
        setShowCancelPaidConfirm(true);
        return;
      }
      const newStatus = isGoing ? 'not_going' : 'going';
      await rsvpToEvent(event.id, newStatus, 'free', null, rsvpOptions);
      setShowRsvpPromptModal(false);
      if (newStatus === 'going') {
        setShowRsvpSuccessModal(true);
      } else {
        toast.success('RSVP Cancelled', 'Removed from your schedule');
      }
    }
  };

  const parseList = (text) => {
    if (!text) return [];
    return text.split('\n').filter(i => i.trim().length > 0);
  };

  const copyReferralLink = () => {
    if (!user) {
      router.push(`/login?redirect=/events/${id}`);
      return;
    }
    if (typeof window !== 'undefined') {
      const url = getEventUrl(event, { allEvents: events, origin: window.location.origin, ref: user.id });
      navigator.clipboard.writeText(url);
      toast.success('Link Copied!', `Share this link to earn £${event.profitShareAmount} per ticket.`);
    }
  };


  const isLive = Boolean(event && (isEventToday(event) || searchParams?.get('live') === 'true'));
  // 36-hour post-start grace window so attendees who had zero signal on the trail can register & check in once they reach the pub or home
  const isWithinCheckInGraceWindow = (() => {
    if (!event) return false;
    if (isEventToday(event)) return true;
    const startDt = parseEventDateTime(event.date, event.time);
    if (!startDt) return false;
    const elapsedMs = Date.now() - startDt.getTime();
    return elapsedMs >= 0 && elapsedMs <= 36 * 60 * 60 * 1000;
  })();
  const isUserCheckedIn = Boolean(
    hasCheckedInLocally || 
    (event && user?.id && (rsvps || []).some(r => r.userId === user.id && (r.checkedIn || r.checked_in || r.status === 'checked_in')))
  );
  const canAccessEventPhotos = Boolean(user?.id && (isGoing || isUserCheckedIn || isLeader));

  const handleLiveCheckIn = () => {
    if (!user?.id) {
      router.push(`/login?redirect=/events/${id}`);
      return;
    }
    setShowPinCheckInCard(true);
    setCheckInTriggerCount((n) => n + 1);
    setTimeout(() => {
      const cardEl = typeof document !== 'undefined' ? document.getElementById('proximity-checkin-card') : null;
      if (cardEl) {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
  };

  const handleBack = () => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const returnedFromCheckout = Boolean(params.get('payment') || params.get('session_id'));
      const hasHistory = window.history.length > 1;
      const referrer = document.referrer || '';
      const isFromSameHost = referrer.includes(window.location.host);
      const isTrapReferrer =
        referrer.includes('/login') ||
        referrer.includes('/onboarding') ||
        referrer.includes('/events/') ||
        referrer.includes('stripe.com');

      if (returnedFromCheckout || !hasHistory || !isFromSameHost || isTrapReferrer) {
        router.push('/events');
        return;
      }
      router.back();
    } else {
      router.push('/events');
    }
  };

  const itineraryItems = parseList(event.itinerary);
  const whatToBringItems = event.whatToBring ? event.whatToBring.split(',').map(i => i.trim()).filter(i => i) : [];
  const checkedInAttendeesCount = confirmedAttendees.filter((r) => isCheckedInRsvp(r)).length;
  const eventGoogleMapsUrl = (() => {
    if (!canSeeSecretLocation) return null;
    const c = parseLocationCoords(event.location);
    return c
      ? `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`
      : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(cleanLocationName(event.location) + ', UK')}`;
  })();
  const scrollToDiscussion = () => {
    setEventTab('chat');
    if (typeof document !== 'undefined') {
      setTimeout(() => {
        document.getElementById('discussion')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 90);
    }
  };

  const isCarpoolEnabled = Boolean(
    community?.allow_carpool !== false &&
    community?.allowCarpool !== false &&
    event?.allowCarpool !== false &&
    event?.allow_carpool !== false &&
    !event?.description?.includes('[Carpool: disabled]')
  );
  const isGuestPlusOneAllowed = Boolean(
    event?.allow_guests !== false &&
    event?.allowGuests !== false &&
    community?.allow_guests !== false &&
    community?.allowGuests !== false
  );
  const firstTimerCount = confirmedAttendees.filter((att) =>
    Boolean(event?.communityId && isCommunityFirstTimer(att.userId, event.communityId, event.id, events, eventRsvps))
  ).length;
  const visibleDiscussionCount = (eventComments?.[event.id] || []).filter(
    (c) => !String(c.text || '').startsWith('[LIVE_HOST_UPDATE|') && !String(c.text || '').startsWith('[ARRIVAL_BEACON|')
  ).length;
  const isCrewEnabled = Boolean(hasCommunityModule(community, 'crew_roster'));
  const crewPlanSummary = (() => {
    if (!isCrewEnabled || !event?.id) return { roleCount: 0, totalSlots: 0, filledSlots: 0, openSlots: 0 };
    const plan = getEventCrewPlan(community, event.id);
    const totalSlots = (plan.roles || []).reduce((acc, r) => acc + Math.max(1, Number(r.slots) || 1), 0);
    const filledSlots = (plan.roles || []).reduce(
      (acc, r) => acc + (Array.isArray(r.volunteers) ? r.volunteers.length : 0),
      0
    );
    return {
      roleCount: (plan.roles || []).length,
      totalSlots,
      filledSlots,
      openSlots: Math.max(0, totalSlots - filledSlots),
    };
  })();
  const carpoolCount = isCarpoolEnabled ? (carpools?.[event.id] || []).length : 0;
  const crewTabCount = isCrewEnabled ? crewPlanSummary.openSlots || crewPlanSummary.filledSlots + carpoolCount : 0;
  const chatTabCount = isCrewEnabled ? visibleDiscussionCount : visibleDiscussionCount + carpoolCount;
  const photosTabCount = event.galleryImages?.length || 0;

  const eventShareRef = user?.name ? String(user.name).trim().split(/\s+/)[0].replace(/[^a-zA-Z0-9'-]/g, '') : undefined;
  const invitedByRef = (() => {
    const raw = (searchParams?.get('ref') || '').trim();
    if (!raw) return '';
    const matchedUser = (users || []).find((u) => u.id === raw);
    if (matchedUser?.name) {
      return String(matchedUser.name).trim().split(/\s+/)[0].replace(/[^a-zA-Z0-9 '\-]/g, '').trim();
    }
    const cleaned = raw.replace(/[^a-zA-Z0-9 '\-]/g, '').trim();
    return cleaned && cleaned.length <= 28 ? cleaned : '';
  })();
  const eventShareUrl = getEventUrl(event, {
    allEvents: events,
    origin: typeof window !== 'undefined' ? window.location.origin : undefined,
    ref: eventShareRef || undefined,
  });
  const fallbackTownLabel = cleanLocationName(community?.location || '') || 'United Kingdom';
  const shareLocationLabel = canSeeSecretLocation
    ? formatShareLocation(event.location, fallbackTownLabel)
    : `${fallbackTownLabel} (Exact pin revealed upon RSVP approval)`;
  const eventShareText = `Join us for ${event.title}${community?.name ? ` with ${community.name}` : ''}!\n📅 ${event.date} at ${event.time || '10:00'}\n📍 ${shareLocationLabel}`;

  const renderSeriesDatesSection = (extraMarginTop = '16px') =>
    seriesEvents.length > 1 && (() => {
      const startIndex = !showEarlierSeries && currentSeriesIndex > 0 ? currentSeriesIndex : 0;
      const visibleSeries = seriesEvents.slice(startIndex);
      return (
        <div style={{ marginTop: extraMarginTop, marginBottom: isLive ? '24px' : 0, background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '14px', padding: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, color: 'var(--teal-300)' }}>
              <Repeat size={14} /> Other Dates in this Series ({seriesEvents.length} sessions)
            </div>
            {currentSeriesIndex > 0 && (
              <button
                type="button"
                onClick={() => setShowEarlierSeries(prev => !prev)}
                className="interactive-press"
                style={{
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  borderRadius: '999px',
                  padding: '3px 10px',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  color: 'var(--ink-secondary)',
                  cursor: 'pointer'
                }}
              >
                {showEarlierSeries ? 'Start from current' : `Show ${currentSeriesIndex} earlier`}
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
            {visibleSeries.map((se, offsetIdx) => {
              const sIdx = startIndex + offsetIdx;
              const isCurrent = se.id === event.id;
              const isPast = isEventPast(se);
              return (
                <button
                  key={se.id}
                  onClick={() => { if (!isCurrent) router.push(getEventPath(se, events)); }}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: isCurrent ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                    background: isCurrent ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                    color: isCurrent ? 'var(--ink-primary)' : isPast ? 'var(--ink-muted)' : 'var(--ink-secondary)',
                    cursor: isCurrent ? 'default' : 'pointer',
                    textAlign: 'left',
                    flexShrink: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                    opacity: isPast && !isCurrent ? 0.65 : 1
                  }}
                >
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: isCurrent ? 'var(--teal-300)' : 'var(--ink-muted)' }}>
                    #{sIdx + 1} {isCurrent ? '• CURRENT' : isPast ? '• PAST' : ''}
                  </div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, color: isCurrent ? 'var(--ink-primary)' : undefined }}>{formatEventDate(se.date)}</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>{se.time || '10:00'}</div>
                </button>
              );
            })}
          </div>
        </div>
      );
    })();

  const hostApprovalQueueEl = isLeader && pendingAttendees.length > 0 && (
    <div style={{
      marginTop: isLive ? '14px' : '20px',
      background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(217, 119, 6, 0.08) 100%)',
      border: '1px solid rgba(245, 158, 11, 0.35)',
      borderRadius: '16px',
      padding: '16px 20px'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#fbbf24', fontWeight: 700, fontSize: '0.95rem' }}>
          <Clock size={18} />
          <span>Host Approval Queue ({pendingAttendees.length})</span>
        </div>
        <span style={{ fontSize: '0.75rem', color: 'var(--slate-400)' }}>Location shielded until approved</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {pendingAttendees.map(att => {
          const u = users.find(x => x.id === att.userId);
          const avatar = resolveUserAvatar(u);
          const isProcessing = approvingUserId === att.userId;
          return (
            <div key={att.userId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', background: 'var(--surface-elevated)', padding: '10px 14px', borderRadius: '12px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <img src={avatar} alt={u?.name} style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover' }} />
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--white)', fontSize: '0.9rem' }}>{u?.name || 'Community Member'}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--slate-400)' }}>Requested to join</div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  disabled={isProcessing}
                  onClick={async () => {
                    setApprovingUserId(att.userId);
                    try {
                      await updateAttendeeStatus(event.id, att.userId, 'going');
                      toast.success('Approved!', `${u?.name || 'Member'} is now approved.`);
                    } catch (err) {
                      toast.error('Error', 'Could not approve request.');
                    } finally {
                      setApprovingUserId(null);
                    }
                  }}
                  style={{ padding: '6px 14px', borderRadius: '99px', background: '#10b981', color: '#fff', border: 'none', fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer', opacity: isProcessing ? 0.6 : 1 }}
                >
                  Approve
                </button>
                <button
                  disabled={isProcessing}
                  onClick={async () => {
                    setApprovingUserId(att.userId);
                    try {
                      await updateAttendeeStatus(event.id, att.userId, 'declined');
                      toast.info('Declined', 'Request declined.');
                    } catch (err) {
                      toast.error('Error', 'Could not decline request.');
                    } finally {
                      setApprovingUserId(null);
                    }
                  }}
                  style={{ padding: '6px 12px', borderRadius: '99px', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', border: '1px solid rgba(239,68,68,0.3)', fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer', opacity: isProcessing ? 0.6 : 1 }}
                >
                  Decline
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const venuePerkEl = (() => {
    const perk = extractVenuePerk(event.description);
    if (!perk) return null;
    const isCheckedIn = Boolean(isUserCheckedIn);
    return (
      <div
        style={{
          marginTop: isLive ? '16px' : 0,
          marginBottom: '20px',
          padding: '14px 16px',
          borderRadius: '16px',
          background: isCheckedIn ? 'rgba(16, 185, 129, 0.12)' : 'var(--surface-card)',
          border: isCheckedIn ? '1.5px solid rgba(16, 185, 129, 0.42)' : '1px dashed rgba(217, 119, 6, 0.42)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '200px' }}>
          <Sparkles size={18} color={isCheckedIn ? '#15803D' : '#D97706'} style={{ flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: isCheckedIn ? '#15803D' : '#D97706' }}>
              {isCheckedIn ? 'Unlocked · Show Checked-In Pass at Venue' : 'Local Venue Perk · Unlocks on Check-In'}
            </div>
            <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--ink-primary)', marginTop: '2px' }}>
              {perk}
            </div>
          </div>
        </div>
        {isCheckedIn && (
          <button
            type="button"
            onClick={() => setShowTicket(event)}
            className="btn btn-primary interactive-press"
            style={{ padding: '7px 14px', borderRadius: '999px', fontSize: '0.78rem', fontWeight: 700, color: '#FFFFFF' }}
          >
            My Event Pass
          </button>
        )}
      </div>
    );
  })();

  const discussionEl = (
    <div style={{ marginTop: isLive ? '18px' : 0 }}>
      <EventDiscussion
        event={event}
        community={community}
        partnerCommunities={partnerCommunities}
        user={user}
        goingUserIds={confirmedAttendees.map(att => att.userId)}
      />
    </div>
  );

  const locationMapEl = event.location ? (
    <EventLocationMap location={event.location} event={event} isLocationShielded={!canSeeSecretLocation} />
  ) : null;

  const carpoolEl = isCarpoolEnabled ? (
    <CarpoolHub event={event} user={user} isAttendee={isGoing} community={community} openOfferSignal={openCarpoolOfferSignal} />
  ) : null;

  const coHostDiscoveryEl = partnerCommunities.length > 0 && (
    <div style={{
      background: 'var(--surface-card)',
      border: '1.5px solid rgba(235, 87, 56, 0.32)',
      borderRadius: '16px',
      padding: '18px 20px',
      marginBottom: '28px'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '1.1rem' }}>🤝</span>
          <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--brand-accent)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {myCoHostPartner
              ? `Co-Hosting with ${myCoHostPartner.name}`
              : isMyPrimaryCommunity
                ? `Co-Hosting with ${partnerCommunities.map(p => p.name).join(' & ')}`
                : 'Co-Hosted Community Event'}
          </span>
        </div>
        {(myCoHostPartner || isMyPrimaryCommunity) && (
          <span style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            padding: '3px 9px',
            borderRadius: '99px',
            background: 'var(--brand-accent-soft)',
            color: 'var(--brand-accent)',
            border: '1px solid rgba(235, 87, 56, 0.28)'
          }}>
            Your Community
          </span>
        )}
      </div>
      <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', lineHeight: 1.55, marginBottom: '14px' }}>
        {myCoHostPartner ? (
          <>Hosted by <strong style={{ color: 'var(--ink-primary)' }}>{community.name}</strong> in partnership with your community, <strong style={{ color: 'var(--ink-primary)' }}>{myCoHostPartner.name}</strong>{partnerCommunities.length > 1 ? ` (and ${partnerCommunities.filter(p => p.id !== myCoHostPartner.id).map(p => p.name).join(' & ')})` : ''}. Members from both groups can RSVP directly and chat together below.</>
        ) : (
          <>Proudly co-hosted by <strong style={{ color: 'var(--ink-primary)' }}>{community.name}</strong> alongside <strong style={{ color: 'var(--ink-primary)' }}>{partnerCommunities.map(p => p.name).join(' & ')}</strong>. Members from either community can RSVP directly without switching groups and chat together in the shared Event Discussion below.</>
        )}
      </div>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
        <div
          onClick={() => router.push(`/community/${community.id}`)}
          className="interactive-press"
          style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '8px 13px', borderRadius: '12px',
            background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)',
            cursor: 'pointer'
          }}
        >
          {community.image && <img src={community.image} alt="" style={{ width: '22px', height: '22px', borderRadius: '50%', objectFit: 'cover' }} />}
          <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-primary)' }}>{community.name}</span>
          <span style={{ fontSize: '0.68rem', color: 'var(--ink-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Host</span>
        </div>
        {partnerCommunities.map(pc => {
          const isUsersPartner = myCoHostPartner?.id === pc.id;
          return (
            <div 
              key={pc.id}
              onClick={() => router.push(`/community/${pc.id}`)}
              className="interactive-press"
              style={{
                display: 'flex', alignItems: 'center', gap: '8px',
                padding: '8px 13px', borderRadius: '12px',
                background: isUsersPartner ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                border: isUsersPartner ? '1px solid rgba(235, 87, 56, 0.35)' : '1px solid var(--hairline-border-strong)',
                cursor: 'pointer'
              }}
            >
              {pc.image && <img src={pc.image} alt="" style={{ width: '22px', height: '22px', borderRadius: '50%', objectFit: 'cover' }} />}
              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-primary)' }}>{pc.name}</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--brand-accent)', fontWeight: 700 }}>
                {isUsersPartner ? 'Your Group →' : 'Co-Host →'}
              </span>
            </div>
          );
        })}
        <button
          type="button"
          onClick={scrollToDiscussion}
          className="interactive-press"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '6px',
            padding: '8px 14px', borderRadius: '12px',
            background: 'var(--brand-accent-soft)', border: '1px solid rgba(235, 87, 56, 0.32)',
            color: 'var(--brand-accent)', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer'
          }}
        >
          <MessageSquare size={14} /> Open Event Discussion
        </button>
      </div>
    </div>
  );

  const aboutAndMediaEl = (
    <>
      {isAffiliateGroupTrip && (
        <div style={{
          marginBottom: '28px',
          padding: '18px 20px',
          borderRadius: '16px',
          background: 'linear-gradient(135deg, rgba(235, 87, 56, 0.12) 0%, rgba(235, 87, 56, 0.03) 100%)',
          border: '1px solid rgba(242, 114, 87,0.3)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--teal-300)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {tripProvider} Group Trip — How Booking Works
            </div>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '3px 10px', borderRadius: '99px', background: confirmedAttendees.length >= minTripGroup ? 'rgba(34,197,94,0.2)' : 'rgba(245,158,11,0.18)', color: confirmedAttendees.length >= minTripGroup ? '#4ade80' : '#fbbf24' }}>
              {confirmedAttendees.length} / {minTripGroup} min committed
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', fontSize: '0.83rem', color: 'var(--slate-200)', lineHeight: 1.45 }}>
            <div style={{ padding: '10px 12px', borderRadius: '12px', background: 'var(--surface-card)', border: '1px solid rgba(242, 114, 87,0.2)' }}>
              <div style={{ fontWeight: 700, color: 'var(--teal-300)', marginBottom: '3px' }}>Step 1: More Group Host Pass (£{(event.ticketPrice || 0).toFixed(2)})</div>
              <div style={{ color: 'var(--slate-300)', fontSize: '0.78rem' }}>Reserves your group spot, covers hosting &amp; leader ticket share. Refundable if under {minTripGroup} commit.</div>
            </div>
            <div style={{ padding: '10px 12px', borderRadius: '12px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)' }}>
              <div style={{ fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '3px' }}>Step 2: Own Ticket (~£{supplierEstimate} on {tripProvider})</div>
              <div style={{ color: 'var(--slate-300)', fontSize: '0.78rem' }}>Paid directly to {tripProvider} via our tracked group link once {minTripGroup}+ people join.</div>
            </div>
          </div>
          {trackedProviderUrl && (isGoing || isLeader) && (
            <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '0.76rem', color: 'var(--slate-300)' }}>
                {confirmedAttendees.length >= minTripGroup
                  ? `Minimum group reached! Book your own ${tripProvider} ticket:`
                  : `Save this link for once ${minTripGroup} people join:`}
              </span>
              <a
                href={trackedProviderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="interactive-press"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '10px', background: 'var(--teal-500)', color: '#FFFFFF', fontWeight: 700, fontSize: '0.8rem', textDecoration: 'none' }}
              >
                Book Own Ticket on {tripProvider} <ExternalLink size={13} />
              </a>
            </div>
          )}
        </div>
      )}

      {/* Unified About Card (Description + Who Is This For + Instructions) */}
      <div style={{ marginBottom: '28px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <h3 style={{ fontSize: '1.15rem', margin: '0 0 10px 0', color: 'var(--white)', fontFamily: 'var(--font-heading)' }}>About this event</h3>
          <p style={{ color: 'var(--slate-300)', lineHeight: 1.65, fontSize: '0.94rem', margin: 0, whiteSpace: 'pre-wrap' }}>
            {cleanDescription}
          </p>
        </div>

        {event.suitableFor && (
          <div style={{ borderTop: '1px solid var(--hairline-border)', paddingTop: '14px' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--teal-400)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
              <Users size={14} /> Who is this for?
            </div>
            <p style={{ color: 'var(--slate-200)', fontSize: '0.9rem', lineHeight: 1.55, margin: 0 }}>{event.suitableFor}</p>
          </div>
        )}

        {event.instructions && (
          <div style={{ borderTop: '1px solid var(--hairline-border)', paddingTop: '14px' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--amber-400)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
              <Info size={14} /> Host Instructions
            </div>
            <p style={{ color: 'var(--slate-200)', fontSize: '0.9rem', lineHeight: 1.55, margin: 0, whiteSpace: 'pre-wrap' }}>{event.instructions}</p>
          </div>
        )}
      </div>

      {/* Video Embed */}
      {event.videoUrl && (
        <div style={{ marginBottom: '28px' }}>
          <h3 style={{ fontSize: '1.2rem', margin: '0 0 12px 0', color: 'var(--white)', fontFamily: 'var(--font-heading)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Video size={20} color="var(--teal-400)" /> Watch
          </h3>
          <div style={{ borderRadius: '16px', overflow: 'hidden', aspectRatio: '16/9', background: 'var(--slate-900)', border: '1px solid var(--hairline-border)' }}>
            {event.videoUrl.includes('youtube') || event.videoUrl.includes('youtu.be') ? (
              <iframe
                src={event.videoUrl.replace('watch?v=', 'embed/').replace('youtu.be/', 'youtube.com/embed/')}
                style={{ width: '100%', height: '100%', border: 'none' }}
                allowFullScreen
                title="Event video"
              />
            ) : event.videoUrl.includes('vimeo') ? (
              <iframe
                src={event.videoUrl.replace('vimeo.com/', 'player.vimeo.com/video/')}
                style={{ width: '100%', height: '100%', border: 'none' }}
                allowFullScreen
                title="Event video"
              />
            ) : (
              <video src={event.videoUrl} controls style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            )}
          </div>
        </div>
      )}

      {(event.maxCapacity || event.minCapacity) && (
        <div style={{ display: 'flex', gap: '12px', marginBottom: '28px', flexWrap: 'wrap' }}>
          {event.maxCapacity && (
            <div style={{ flex: 1, minWidth: '140px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '14px', padding: '16px', textAlign: 'center' }}>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--white)' }}>{event.maxCapacity}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--slate-400)', marginTop: '4px' }}>Max capacity</div>
              {spotsLeft !== null && <div style={{ fontSize: '0.85rem', color: spotsLeft < 5 ? 'var(--rose-400)' : 'var(--teal-400)', fontWeight: 600, marginTop: '6px' }}>{spotsLeft === 0 ? 'Sold out' : `${spotsLeft} spots left`}</div>}
            </div>
          )}
          {event.minCapacity && (
            <div style={{ flex: 1, minWidth: '140px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '14px', padding: '16px', textAlign: 'center' }}>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--white)' }}>{event.minCapacity}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--slate-400)', marginTop: '4px' }}>Min to go ahead</div>
              {(() => {
                const goingCount = rsvps.filter(r => r.status === 'going').length;
                const needed = event.minCapacity - goingCount;
                return needed > 0
                  ? <div style={{ fontSize: '0.85rem', color: 'var(--amber-400)', fontWeight: 600, marginTop: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}><AlertTriangle size={14} /> {needed} more needed</div>
                  : <div style={{ fontSize: '0.85rem', color: 'var(--teal-400)', fontWeight: 600, marginTop: '6px' }}>✓ Confirmed!</div>;
              })()}
            </div>
          )}
        </div>
      )}
    </>
  );

  const photosGalleryEl = (
    <div id="event-memories-gallery" style={{ marginBottom: '32px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <h3 style={{ fontSize: '1.2rem', margin: 0, color: 'var(--white)', fontFamily: 'var(--font-heading)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Camera size={20} color="var(--teal-400)" /> Event Photos &amp; Videos
          </h3>
          <div style={{ fontSize: '0.78rem', color: 'var(--slate-400)', marginTop: '2px' }}>
            Private communal album for event attendees and group leaders (up to 50MB per clip)
          </div>
        </div>

        {canAccessEventPhotos && (
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            disabled={isUploadingPhoto}
            className="interactive-press"
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '8px 16px', borderRadius: '99px',
              background: 'rgba(235, 87, 56,0.15)', border: '1px solid rgba(235, 87, 56,0.3)',
              color: 'var(--teal-300)', fontSize: '0.82rem', fontWeight: 600,
              cursor: isUploadingPhoto ? 'wait' : 'pointer'
            }}
          >
            <Camera size={14} /> {isUploadingPhoto ? (uploadProgressText ? `Uploading ${uploadProgressText}...` : 'Uploading...') : '+ Add Photos / Videos'}
          </button>
        )}
      </div>

      {!canAccessEventPhotos ? (
        <div style={{
          background: 'var(--surface-card)',
          border: '1px dashed var(--hairline-border-strong)',
          borderRadius: '16px',
          padding: '22px 20px',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
        }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border-strong)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            color: 'var(--teal-400)',
          }}>
            <Lock size={18} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--white)', marginBottom: '2px' }}>
              Attendee &amp; Leader Only Gallery
              {event.galleryImages?.length > 0 ? ` • ${event.galleryImages.length} memory${event.galleryImages.length === 1 ? '' : ' items'} shared` : ''}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--slate-400)', lineHeight: 1.45 }}>
              {isEventPast(event)
                ? 'Only people who attended this event and group leaders can view or add photos and videos.'
                : 'RSVP as Going to view and share photos and videos in this event gallery.'}
            </div>
          </div>
        </div>
      ) : (event.galleryImages && event.galleryImages.length > 0) ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '10px' }}>
          {event.galleryImages.map((mediaUrl, pIdx) => {
            const isVid = isVideoMediaUrl(mediaUrl);
            return (
              <div
                key={pIdx}
                onClick={() => setActivePhotoModal(mediaUrl)}
                className="interactive-press"
                style={{
                  position: 'relative', borderRadius: '12px', overflow: 'hidden', aspectRatio: '1/1',
                  border: '1px solid var(--hairline-border)', cursor: 'pointer', background: '#1B1B1B'
                }}
              >
                {isVid ? (
                  <>
                    <video
                      src={mediaUrl}
                      muted
                      playsInline
                      preload="metadata"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: 'rgba(0, 0, 0, 0.28)',
                        pointerEvents: 'none',
                      }}
                    >
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          background: 'rgba(27, 27, 27, 0.82)',
                          border: '1.5px solid rgba(255, 255, 255, 0.7)',
                          color: '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Play size={16} color="#FFFFFF" weight="fill" style={{ marginLeft: '2px' }} />
                      </div>
                    </div>
                  </>
                ) : (
                  <img src={mediaUrl} alt={`Event memory ${pIdx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                )}
                {(isLeader || user?.isAdmin) && (
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      const confirmed = await confirm({
                        title: `Remove this ${isVid ? 'video' : 'photo'}?`,
                        description: 'This removes the item from event memories.',
                        confirmLabel: `Remove ${isVid ? 'video' : 'photo'}`,
                        tone: 'danger',
                      });
                      if (!confirmed) return;
                      try {
                        if (typeof deleteEventPhoto === 'function') {
                          await deleteEventPhoto(event.id, mediaUrl);
                        } else {
                          const next = event.galleryImages.filter((_, idx) => idx !== pIdx);
                          await updateEvent(event.id, { galleryImages: next });
                        }
                        toast.success(isVid ? 'Video Removed' : 'Photo Removed', 'Removed from event memories.');
                      } catch (err) {
                        toast.error('Remove Failed', err?.message || 'Could not remove media.');
                      }
                    }}
                    aria-label={isVid ? 'Remove video' : 'Remove photo'}
                    style={{
                      position: 'absolute', top: '6px', right: '6px',
                      width: '24px', height: '24px', borderRadius: '50%',
                      background: 'rgba(27, 27, 27,0.75)', border: '1px solid rgba(255,255,255,0.2)',
                      color: '#fca5a5', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                    }}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{
          background: 'var(--surface-card)', border: '1px dashed var(--hairline-border-strong)',
          borderRadius: '16px', padding: '24px', textAlign: 'center'
        }}>
          <div style={{ fontSize: '0.85rem', color: 'var(--slate-400)', marginBottom: '10px' }}>
            No photos or videos shared yet. Snap moments during or after the event and add them here for the group!
          </div>
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="interactive-press"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              padding: '8px 16px', borderRadius: '99px',
              background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)',
              color: 'var(--slate-200)', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer'
            }}
          >
            <Camera size={14} /> Add Photos or Videos
          </button>
        </div>
      )}
    </div>
  );

  const deepDiveEl = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px', marginBottom: '32px' }}>
      {itineraryItems.length > 0 && (
        <div style={{ background: 'var(--surface-card)', padding: '20px', borderRadius: '16px', border: '1px solid var(--hairline-border)' }}>
          <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--white)', margin: '0 0 16px 0', fontSize: '1.1rem' }}>
            <List size={18} color="var(--teal-400)" /> Itinerary
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', position: 'relative' }}>
            <div style={{ position: 'absolute', left: '7px', top: '8px', bottom: '8px', width: '2px', background: 'rgba(255,255,255,0.1)', zIndex: 0 }}></div>
            {itineraryItems.map((item, idx) => {
              const match = item.match(/^(\d{1,2}:\d{2}\s*(?:AM|PM|am|pm)?)\s*[-:]\s*(.*)$/);
              const time = match ? match[1] : null;
              const desc = match ? match[2] : item;
              return (
                <div key={idx} style={{ display: 'flex', gap: '16px', position: 'relative', zIndex: 1 }}>
                  <div style={{ width: '16px', height: '16px', borderRadius: '50%', background: 'var(--slate-950)', border: '2px solid var(--teal-400)', flexShrink: 0, marginTop: '2px' }}></div>
                  <div>
                    {time && <div style={{ fontSize: '0.8rem', color: 'var(--teal-400)', fontWeight: 600, marginBottom: '2px' }}>{time}</div>}
                    <div style={{ fontSize: '0.95rem', color: 'var(--slate-200)', lineHeight: 1.4 }}>{desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {whatToBringItems.length > 0 && (
          <div style={{ background: 'var(--surface-card)', padding: '20px', borderRadius: '16px', border: '1px solid var(--hairline-border)' }}>
            <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--white)', margin: '0 0 16px 0', fontSize: '1.1rem' }}>
              <Check size={18} color="var(--amber-400)" /> What to Bring
            </h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {whatToBringItems.map((item, idx) => (
                <span key={idx} style={{ padding: '6px 12px', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', border: '1px solid var(--hairline-border-strong)', borderRadius: '99px', fontSize: '0.85rem' }}>
                  {item}
                </span>
              ))}
            </div>
          </div>
        )}

        {(() => {
          const level = event.activityLevel || 'All Levels';
          const titleLower = String(event.title || '').toLowerCase();
          const commNameLower = String(community?.name || '').toLowerCase();
          const isMensPeerSupport =
            titleLower.includes('mankind') ||
            commNameLower.includes('mankind') ||
            /\bmen'?s\s+(peer|support|group|circle|talk)\b/i.test(titleLower);
          const isBreathworkOrWellness =
            titleLower.includes('breathe') ||
            titleLower.includes('breathwork') ||
            titleLower.includes('yoga') ||
            titleLower.includes('meditation') ||
            community?.category?.toLowerCase().includes('wellness');
          const isPeerSupport =
            !isMensPeerSupport && (
              titleLower.includes('peer') ||
              titleLower.includes('support group') ||
              titleLower.includes('mental health')
            );

          const isWalkOrHike = titleLower.includes('walk') ||
            titleLower.includes('hike') ||
            community?.category?.toLowerCase().includes('walking');

          let levelDescription = "Welcoming, beginner-friendly, and accessible. No prior experience or special equipment needed - come along and participate at your own pace.";
          if (isMensPeerSupport) {
            levelDescription = "A safe, informal, and relaxed environment. Sit with fellow local men over tea and coffee. There is zero pressure to share or speak - you are very welcome to just listen and take it in.";
          } else if (isPeerSupport) {
            levelDescription = "A safe, informal, and relaxed environment over tea and coffee. There is zero pressure to share or speak - you are very welcome to just listen and take it in.";
          } else if (isBreathworkOrWellness) {
            levelDescription = "A calm, guided session in a welcoming space. Suitable for all experience levels - come as you are, settle in, and participate at your own pace.";
          } else if (isWalkOrHike) {
            levelDescription = "Gentle, conversational group pace along established paths. Suitable for all fitness levels with regular pauses to chat. Nobody gets left behind.";
          } else if (level === 'Beginner') {
            levelDescription = "Gentle introduction with full guidance from the leader. Ideal for first-timers and anyone returning to the activity.";
          } else if (level === 'Intermediate') {
            levelDescription = "Moderate pace and active movement. A reasonable baseline fitness or comfort with the activity is recommended.";
          } else if (level === 'Challenging' || level === 'Advanced') {
            levelDescription = "Brisk pace or sustained physical activity. Good stamina and appropriate gear recommended.";
          }

          return (
            <div style={{ background: 'var(--surface-card)', padding: '22px', borderRadius: '16px', border: '1px solid var(--hairline-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--ink-primary)', margin: 0, fontSize: '1.1rem' }}>
                  <Activity size={18} color="#ec4899" /> What to Expect
                </h4>
                <span style={{ padding: '4px 12px', background: 'var(--brand-accent-soft)', color: 'var(--brand-accent)', borderRadius: '99px', fontSize: '0.8rem', fontWeight: 700, border: '1px solid rgba(200,90,50,0.25)' }}>
                  {level}
                </span>
              </div>

              <p style={{ color: 'var(--ink-secondary)', fontSize: '0.92rem', lineHeight: 1.55, margin: '0 0 16px 0' }}>
                {event.whatToExpect || levelDescription}
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', paddingTop: '12px', borderTop: '1px solid var(--hairline-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--slate-300)' }}>
                  <CheckCircle2 size={15} color="#F27257" />
                  <span><strong>Atmosphere:</strong> {isPeerSupport ? 'Confidential & casual' : 'Friendly & social'}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--slate-300)' }}>
                  <CheckCircle2 size={15} color="#F27257" />
                  <span><strong>Pressure:</strong> Zero pressure • Go at your pace</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--slate-300)' }}>
                  <CheckCircle2 size={15} color="#F27257" />
                  <span><strong>First-Timers:</strong> Very welcome &amp; supported</span>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );

  const isActiveEventMember = Boolean(
    user?.id &&
      (isLeader ||
        isHostOrPartnerMember(user, event) ||
        user?.joinedCommunities?.includes(event?.communityId))
  );
  const canViewThisEvent = !community || canViewCommunityContent(community, user, {
    isMember: isActiveEventMember,
  });

  if (!canViewThisEvent) {
    return (
      <div className="view-events" style={{ minHeight: '100dvh', background: 'var(--surface-canvas)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div style={{ maxWidth: '460px', width: '100%', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '20px', padding: '32px 24px', textAlign: 'center' }}>
          <div style={{ width: '54px', height: '54px', borderRadius: '50%', background: 'var(--brand-accent-soft)', color: 'var(--brand-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Lock size={26} />
          </div>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.45rem', color: 'var(--ink-primary)', margin: '0 0 10px 0' }}>
            Members-Only Event
          </h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', lineHeight: 1.55, margin: '0 0 22px 0' }}>
            {isCommunityInviteOnly(community)
              ? `This event is hosted by ${community.name}, an invite-only group. Ask the organiser for a private invite link to view details and RSVP.`
              : `This event is only visible to approved members of ${community.name}. Request to join the group to unlock event details and RSVP.`}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {!isCommunityInviteOnly(community) && (
              <button
                type="button"
                onClick={() => router.push(`/community/${community.id}`)}
                className="btn btn-primary interactive-press"
                style={{ width: '100%', padding: '12px 18px', borderRadius: '12px', fontSize: '0.9rem', fontWeight: 700, color: '#FFFFFF' }}
              >
                Visit {community.name} to Request Access
              </button>
            )}
            <button
              type="button"
              onClick={() => router.push('/events')}
              className="btn btn-outline interactive-press"
              style={{ width: '100%', padding: '11px 18px', borderRadius: '12px', fontSize: '0.88rem', fontWeight: 600 }}
            >
              Browse Public Events
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="view-events" style={{ paddingBottom: '100px', minHeight: '100dvh', background: 'var(--slate-950)', maxWidth: '100%', overflowX: 'clip' }}>
      {/* Zero-Signal Trail Mode Banner */}
      {isOffline && (
        <div style={{
          background: 'linear-gradient(90deg, #064e3b 0%, #065f46 100%)',
          color: '#a7f3d0',
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.82rem',
          fontWeight: 600,
          borderBottom: '1px solid rgba(16, 185, 129, 0.3)',
          position: 'sticky',
          top: 0,
          zIndex: 50
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Trees size={16} color="#34d399" />
            <span>Offline Mode Active • Event pass & offline location ready</span>
          </div>
          <span style={{ fontSize: '0.72rem', background: 'var(--surface-elevated)', padding: '2px 8px', borderRadius: '99px', color: '#6ee7b7' }}>
            Offline Ready
          </span>
        </div>
      )}

      {/* Header / Hero Image */}
      <div className="event-hero-shell">
        <div ref={heroFrameRef} className={`event-hero-frame${heroImgNeedsContain ? ' is-portrait-hero' : ''}`}>
          {heroImgNeedsContain && (
            <>
              <img
                src={heroImageUrl}
                alt=""
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: '-24px',
                  width: 'calc(100% + 48px)',
                  height: 'calc(100% + 48px)',
                  objectFit: 'cover',
                  filter: 'blur(26px) saturate(1.15) brightness(0.62)',
                  transform: 'scale(1.06)',
                  pointerEvents: 'none',
                }}
              />
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'radial-gradient(circle at center, rgba(18,18,18,0.08) 0%, rgba(18,18,18,0.42) 100%)',
                  pointerEvents: 'none',
                }}
              />
            </>
          )}
          <img
            ref={heroImgRef}
            src={heroImageUrl}
            alt={event.title}
            onLoad={(e) => evaluateHeroImage(e.currentTarget)}
            style={
              heroImgNeedsContain
                ? {
                    position: 'relative',
                    zIndex: 1,
                    display: 'block',
                    margin: '0 auto',
                    maxWidth: '100%',
                    height: '100%',
                    width: 'auto',
                    objectFit: 'contain',
                    boxShadow: '0 12px 36px rgba(0, 0, 0, 0.35)',
                  }
                : {
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    objectPosition: 'center center',
                    display: 'block',
                  }
            }
          />
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, transparent 100%)' }}>
            <button onClick={handleBack} aria-label="Go Back" className="interactive-press" style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'rgba(18,18,18,0.55)', backdropFilter: 'blur(10px)', border: '1px solid rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', cursor: 'pointer' }}>
              <ChevronLeft size={24} />
            </button>
            <button
              type="button"
              onClick={() => router.push('/app')}
              aria-label="Go to More Community Home"
              className="interactive-press"
              style={{
                height: '38px',
                padding: '0 14px',
                borderRadius: '99px',
                background: 'rgba(18, 18, 18, 0.62)',
                backdropFilter: 'blur(10px)',
                border: '1px solid rgba(255,255,255,0.18)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <img src="/logo.png" alt="More Community" style={{ height: '18px', display: 'block', pointerEvents: 'none', filter: 'brightness(0) invert(1)' }} />
            </button>
            <button
              type="button"
              onClick={() => setShowFlyerModal(true)}
              aria-label="Create Story or Flyer Card"
              className="interactive-press"
              style={{
                height: '40px',
                padding: '0 12px',
                borderRadius: '99px',
                background: 'rgba(27, 27, 27, 0.72)',
                backdropFilter: 'blur(12px)',
                border: '1px solid rgba(255,255,255,0.22)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                color: '#FFFFFF',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(0,0,0,0.35)'
              }}
            >
              <ImageIcon size={15} color="#5eead4" />
              <span>Story</span>
            </button>
            {(() => {
              const isEvSaved = (savedItems || []).includes(event.id);
              return (
                <button
                  type="button"
                  onClick={() => {
                    if (isEvSaved) {
                      unsaveItem?.(event.id);
                      toast.info('Removed from Saved', 'Removed from your shortlist.');
                    } else {
                      saveItem?.(event.id);
                      toast.success('Saved to Shortlist ♥', 'You can revisit this anytime from Saved or Home.');
                    }
                  }}
                  aria-label={isEvSaved ? 'Remove from Saved' : 'Save Event'}
                  className="interactive-press"
                  style={{
                    height: '40px',
                    padding: '0 12px',
                    borderRadius: '99px',
                    background: isEvSaved ? 'rgba(220, 38, 38, 0.88)' : 'rgba(27, 27, 27, 0.72)',
                    backdropFilter: 'blur(12px)',
                    border: '1px solid rgba(255,255,255,0.22)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: '#FFFFFF',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.35)'
                  }}
                >
                  <Heart size={15} weight={isEvSaved ? 'fill' : 'regular'} color="#FFFFFF" />
                  <span>{isEvSaved ? 'Saved' : 'Save'}</span>
                </button>
              );
            })()}
            <button
              onClick={() => setShowShareModal(true)}
              aria-label="Share Event"
              className="interactive-press"
              style={{
                height: '40px',
                padding: '0 14px',
                borderRadius: '99px',
                background: 'rgba(27, 27, 27, 0.72)',
                backdropFilter: 'blur(12px)',
                border: '1px solid rgba(255,255,255,0.22)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                color: '#FFFFFF',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(0,0,0,0.35)'
              }}
            >
              <Share2 size={16} color="#F27257" />
              <span>Share</span>
            </button>
          </div>
          {/* Status Badges */}
          <div style={{ position: 'absolute', bottom: '18px', left: '18px', zIndex: 2, display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {isEventPast(event) && (
              <div style={{ background: 'rgba(28, 25, 21, 0.88)', color: '#FFFFFF', padding: '6px 14px', borderRadius: '99px', fontSize: '0.8rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px', backdropFilter: 'blur(8px)', boxShadow: '0 4px 12px rgba(0,0,0,0.3)' }}>
                <Archive size={14} /> PAST EVENT • ARCHIVED
              </div>
            )}
            {seriesEvents.length > 1 && (
              <div style={{ background: 'rgba(235, 87, 56, 0.92)', color: '#FFFFFF', padding: '6px 12px', borderRadius: '99px', fontSize: '0.8rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px', backdropFilter: 'blur(8px)', boxShadow: '0 4px 12px rgba(0,0,0,0.2)' }}>
                <Repeat size={13} /> {currentSeriesIndex >= 0 ? `SESSION ${currentSeriesIndex + 1} OF ${seriesEvents.length}` : `${seriesEvents.length} SESSIONS`}
              </div>
            )}
            {isGoing && (
              <div style={{ background: 'var(--brand-accent)', color: '#FFFFFF', padding: '6px 12px', borderRadius: '99px', fontSize: '0.8rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px', boxShadow: '0 4px 12px rgba(0,0,0,0.2)' }}>
                <CheckCircle2 size={14} /> {isEventPast(event) ? 'YOU ATTENDED' : "YOU'RE GOING"}
              </div>
            )}
            {partnerCommunities.length > 0 && (
              <div style={{ background: 'rgba(20, 18, 15, 0.84)', color: '#FFFFFF', padding: '6px 12px', borderRadius: '99px', fontSize: '0.78rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.22)', boxShadow: '0 4px 12px rgba(0,0,0,0.25)' }}>
                <span>🤝</span>
                <span>
                  {myCoHostPartner
                    ? `Co-hosting with ${myCoHostPartner.name}`
                    : `Co-hosted with ${partnerCommunities.map(p => p.name).join(' & ')}`}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Content Body */}
      <div className="desktop-event-layout">
        <div className="desktop-event-main">
          <EventRecapShareCard event={event} community={community} attendeeCount={confirmedAttendees.length} allEvents={events} />

          {isEventPast(event) && (
            <div style={{ background: 'rgba(148,163,184,0.08)', border: '1px solid rgba(148,163,184,0.2)', borderRadius: '14px', padding: '14px 18px', marginBottom: '24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Archive size={22} color="var(--slate-400)" style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ color: 'var(--white)', fontWeight: 700, fontSize: '0.95rem' }}>This event has taken place</div>
                  <div style={{ color: 'var(--slate-400)', fontSize: '0.82rem', marginTop: '2px' }}>
                    Event date: {event.date} at {event.time}. It is now archived for community memory.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {canAccessEventPhotos && (
                  <button
                    onClick={() => photoInputRef.current?.click()}
                    disabled={isUploadingPhoto}
                    className="interactive-press"
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '6px',
                      padding: '8px 14px', borderRadius: '99px',
                      background: 'rgba(235, 87, 56,0.16)', border: '1px solid rgba(235, 87, 56,0.35)',
                      color: 'var(--teal-300)', fontSize: '0.8rem', fontWeight: 700,
                      cursor: isUploadingPhoto ? 'wait' : 'pointer'
                    }}
                  >
                    <Camera size={14} /> {isUploadingPhoto ? 'Uploading...' : `+ Add Photo${event.galleryImages?.length ? ` (${event.galleryImages.length})` : ''}`}
                  </button>
                )}
                {isLeader && (
                  <>
                    <button
                      onClick={() => setShowRollCallModal(true)}
                      className="interactive-press"
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: '6px',
                        padding: '8px 14px', borderRadius: '99px',
                        background: 'rgba(16,185,129,0.16)', border: '1px solid rgba(16,185,129,0.35)',
                        color: '#34d399', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer'
                      }}
                    >
                      <UserCheck size={14} /> Registration &amp; Walk-Ins
                    </button>
                    <button
                      onClick={() => router.push(`/dashboard?community=${event.communityId}&duplicateEvent=${event.id}`)}
                      className="interactive-press"
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: '6px',
                        padding: '8px 14px', borderRadius: '99px',
                        background: 'rgba(56,189,248,0.14)', border: '1px solid rgba(56,189,248,0.35)',
                        color: '#7dd3fc', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer'
                      }}
                    >
                      <Copy size={14} /> Duplicate Event
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* On Past Events: surface Post-Meetup Afterglow right at the top (Who You Met + Photos + Next Meetup) */}
          {isEventPast(event) && (
            <div style={{ marginBottom: '20px' }}>
              <PostMeetupAfterglow
                event={event}
                community={community}
                events={events}
                users={users}
                eventRsvps={eventRsvps}
                currentUser={user}
                onUploadPhoto={
                  canAccessEventPhotos
                    ? () => {
                        setEventTab('photos');
                        photoInputRef.current?.click();
                      }
                    : undefined
                }
                onLeaveReview={
                  user?.id && (isGoing || isUserCheckedIn)
                    ? () => setShowPostMeetupReviewModal(true)
                    : undefined
                }
                hasReviewedCommunity={hasReviewedCommunity}
              />
            </div>
          )}

          {/* Title & Host (Always cleanly at the top — series strip moves below Hub on Event Day) */}
          <div style={{ marginBottom: isLive ? '18px' : '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
              <div
                onClick={() => router.push(`/community/${community.id}`)}
                className="interactive-press"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
              >
                <img src={community.image} alt={community.name} style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover' }} />
                <span style={{ fontSize: '0.9rem', color: 'var(--slate-300)', fontWeight: 500 }}>Hosted by <span style={{ color: 'var(--teal-400)' }}>{community.name}</span></span>
              </div>

              {partnerCommunities.length > 0 && (
                <>
                  <span style={{ color: 'var(--ink-muted)', fontSize: '0.85rem' }}>•</span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', padding: '4px 11px', background: 'var(--brand-accent-soft)', border: '1px solid rgba(235, 87, 56, 0.32)', borderRadius: '99px', fontSize: '0.78rem', color: 'var(--brand-accent)', fontWeight: 700 }}>
                    <span>🤝 {myCoHostPartner ? 'Co-hosting with' : 'Co-hosted with'}</span>
                    {partnerCommunities.map((pc, idx) => (
                      <span
                        key={pc.id}
                        onClick={(ev) => { ev.stopPropagation(); router.push(`/community/${pc.id}`); }}
                        className="interactive-press"
                        style={{ cursor: 'pointer', textDecoration: 'underline', color: 'var(--ink-primary)', fontWeight: 700 }}
                      >
                        {pc.name}{myCoHostPartner?.id === pc.id ? ' (Your Community)' : ''}{idx < partnerCommunities.length - 1 ? ', ' : ''}
                      </span>
                    ))}
                  </div>
                </>
              )}

              {(() => {
                const effIns = getEffectiveInsurance(community, communities);
                if (!effIns.insured) return null;
                return (
                  <>
                    <span style={{ color: 'var(--slate-600)', fontSize: '0.85rem' }}>•</span>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '3px 10px', background: 'rgba(235, 87, 56,0.1)', border: '1px solid rgba(235, 87, 56,0.25)', borderRadius: '99px', fontSize: '0.75rem', color: 'var(--teal-300)', fontWeight: 600, maxWidth: '100%', flexWrap: 'wrap', lineHeight: 1.3 }}>
                      <Shield size={12} color="#F27257" style={{ flexShrink: 0 }} />
                      <span>{effIns.source === 'parent_umbrella' ? `Insured via ${effIns.parentName || 'Parent Network'} PLI` : 'Insured Host (PLI)'}</span>
                    </div>
                  </>
                );
              })()}
            </div>
            {isCommunityDirectory(community) && (() => {
              const rawExt = community?.external_join_url || community?.website || community?.whatsapp_group || (community?.instagram_handle ? `https://instagram.com/${String(community.instagram_handle).replace(/^@/, '')}` : '');
              const extUrl = rawExt ? (/^https?:\/\//i.test(rawExt) ? rawExt : `https://${rawExt}`) : '';
              return (
                <div style={{ marginBottom: '14px', padding: '12px 14px', borderRadius: '14px', background: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.35)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--ink-primary)', lineHeight: 1.45, flex: '1 1 220px' }}>
                    <strong>Directory Listing:</strong> This group manages attendance independently outside More Community. Check their official link for latest updates or weather calls.
                  </div>
                  {extUrl && (
                    <a
                      href={extUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackDirectoryClick?.(community.id)}
                      className="btn btn-primary interactive-press"
                      style={{ padding: '7px 13px', borderRadius: '9px', fontSize: '0.78rem', fontWeight: 800, color: '#FFFFFF', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}
                    >
                      <ExternalLink size={13} /> Confirm on Official Site
                    </a>
                  )}
                </div>
              );
            })()}
            {eventExtras.venueAlert && (
              <div style={{ marginBottom: '14px', padding: '12px 14px', borderRadius: '14px', background: 'rgba(245, 158, 11, 0.14)', border: '1.5px solid rgba(245, 158, 11, 0.5)', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <AlertTriangle size={18} color="#f59e0b" style={{ flexShrink: 0, marginTop: '1px' }} />
                <div>
                  <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Live Weather / Venue Update
                  </div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-primary)', marginTop: '2px', lineHeight: 1.45 }}>
                    {eventExtras.venueAlert}
                  </div>
                </div>
              </div>
            )}
            {hasCommunityModule(community, 'waiver') && user?.id && !getUserWaiverStatus(community, user.id).current && (
              <div style={{ marginBottom: '14px', padding: '11px 14px', borderRadius: '13px', background: 'rgba(235, 87, 56, 0.08)', border: '1px solid rgba(235, 87, 56, 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--ink-primary)', lineHeight: 1.4 }}>
                  <strong>🛡️ {getUserWaiverStatus(community, user.id).needsResign ? 'Waiver Updated:' : 'First-Timer Waiver Required:'}</strong>{' '}
                  Review &amp; sign the 1-time club waiver (with private ICE contact &amp; photo preference) so your green <strong>✓ Waiver</strong> badge shows on Roll Call.
                </div>
                <button
                  type="button"
                  onClick={() => setShowWaiverModal(true)}
                  className="btn btn-primary interactive-press"
                  style={{ padding: '6px 12px', borderRadius: '9px', fontSize: '0.76rem', fontWeight: 800, color: '#FFFFFF', flexShrink: 0 }}
                >
                  Read &amp; Sign Waiver
                </button>
              </div>
            )}
            <ClubWaiverModal
              isOpen={showWaiverModal}
              onClose={() => setShowWaiverModal(false)}
              community={community}
              user={user}
              redirectPath={event ? getEventPath(event, events) : `/events/${id}`}
            />
            <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'clamp(1.65rem, 4vw, 2rem)', color: 'var(--white)', margin: '0 0 14px 0', lineHeight: 1.1 }}>
              {event.title}
            </h1>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '11px', background: 'rgba(59,130,246,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#3b82f6', flexShrink: 0 }}>
                  <Calendar size={18} />
                </div>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--white)', fontSize: '0.96rem' }}>{formatEventDate(event.date) || event.date}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--slate-400)' }}>{event.time}</div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '11px', background: 'rgba(236,72,153,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ec4899', flexShrink: 0 }}>
                  <MapPin size={18} />
                </div>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--white)', fontSize: '0.96rem' }}>{canSeeSecretLocation ? cleanLocationName(event.location) : 'Exact meeting pin shared after approval'}</div>
                  {canSeeSecretLocation && (eventExtras.w3w || eventExtras.parking || eventExtras.backupVenue || eventExtras.leadOnDuty) && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                      {eventExtras.w3w && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          <a
                            href={getWhat3WordsUrl(eventExtras.w3w)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open exact 3m × 3m meeting pin in what3words"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '4px 10px',
                              borderRadius: '99px',
                              background: 'var(--surface-elevated)',
                              border: '1px solid rgba(225, 31, 38, 0.45)',
                              color: 'var(--ink-primary)',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              textDecoration: 'none',
                            }}
                          >
                            <span style={{ color: '#E11F26', fontWeight: 900, letterSpacing: '-0.04em' }}>///</span>
                            <span style={{ color: 'var(--ink-muted)', fontWeight: 600 }}>what3words:</span>
                            <span style={{ fontWeight: 800 }}>{eventExtras.w3w}</span>
                            <ExternalLink size={11} color="#E11F26" />
                          </a>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(`///${eventExtras.w3w}`);
                                toast.success('Copied what3words ✓', `///${eventExtras.w3w} copied — paste into what3words or SatNav.`);
                              } catch {}
                            }}
                            title="Copy 3-word address"
                            style={{
                              padding: '4px 8px',
                              borderRadius: '99px',
                              background: 'var(--surface-elevated)',
                              border: '1px solid var(--hairline-border-strong)',
                              color: 'var(--ink-secondary)',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Copy
                          </button>
                        </div>
                      )}
                      {eventExtras.leadOnDuty && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 9px', borderRadius: '99px', background: 'rgba(56, 189, 248, 0.14)', border: '1px solid rgba(56, 189, 248, 0.32)', color: '#38bdf8', fontSize: '0.72rem', fontWeight: 700 }}>
                          👥 Lead on Duty: {eventExtras.leadOnDuty}
                        </span>
                      )}
                      {eventExtras.parking && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 9px', borderRadius: '99px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-secondary)', fontSize: '0.72rem', fontWeight: 600 }}>
                          🅿️ {eventExtras.parking}
                        </span>
                      )}
                      {eventExtras.backupVenue && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 9px', borderRadius: '99px', background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.3)', color: '#f59e0b', fontSize: '0.72rem', fontWeight: 600 }}>
                          🌧️ Backup: {eventExtras.backupVenue}
                        </span>
                      )}
                    </div>
                  )}
                  {canSeeSecretLocation ? (
                    event.meetingPoint ? <div style={{ fontSize: '0.82rem', color: 'var(--slate-400)' }}>Meet: {event.meetingPoint}</div> : null
                  ) : (
                    <div style={{ fontSize: '0.8rem', color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                      <Lock size={12} /> Exact meeting pin revealed upon host approval
                    </div>
                  )}
                </div>
              </div>
              {(community?.leader_id || community?.leaderId) && !isLeader && !isLive && (
                <div style={{ display: 'flex', alignItems: 'center', marginLeft: 'auto' }}>
                  <button
                    type="button"
                    onClick={() => {
                      const hostId = community?.leader_id || community?.leaderId;
                      if (!user?.id) {
                        router.push(`/login?redirect=/chat/dm/${hostId}`);
                        return;
                      }
                      router.push(`/chat/dm/${hostId}`);
                    }}
                    className="btn btn-outline interactive-press"
                    style={{
                      padding: '9px 14px',
                      borderRadius: '99px',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      whiteSpace: 'nowrap',
                      cursor: 'pointer'
                    }}
                  >
                    <MessageCircle size={14} color="var(--brand-accent)" /> Ask / Message Host
                  </button>
                </div>
              )}
            </div>

            {/* First-Timer Confidence & Key Essentials Strip */}
            <div
              aria-label="Event essentials"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '7px',
                marginTop: '14px',
              }}
            >
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: '5px',
                padding: '5px 11px', borderRadius: '999px',
                background: Number(event.ticketPrice || 0) > 0 ? 'var(--brand-accent-soft)' : 'rgba(16, 185, 129, 0.12)',
                border: Number(event.ticketPrice || 0) > 0 ? '1px solid rgba(235, 87, 56, 0.28)' : '1px solid rgba(16, 185, 129, 0.3)',
                color: Number(event.ticketPrice || 0) > 0 ? 'var(--brand-accent)' : '#10b981',
                fontSize: '0.76rem', fontWeight: 700,
              }}>
                <Ticket size={13} />
                {Number(event.ticketPrice || 0) > 0
                  ? `£${Number(event.ticketPrice).toFixed(2).replace(/\.00$/, '')}${(event.allowCash || event.allow_cash) ? ' · Card or Cash' : ''}`
                  : 'Free to join'}
              </span>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: '5px',
                padding: '5px 11px', borderRadius: '999px',
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border-strong)',
                color: 'var(--ink-secondary)',
                fontSize: '0.76rem', fontWeight: 600,
              }}>
                <CheckCircle2 size={13} color="var(--brand-accent)" /> Solo-friendly
              </span>
              {isGuestPlusOneAllowed && (
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '5px',
                  padding: '5px 11px', borderRadius: '999px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-secondary)',
                  fontSize: '0.76rem', fontWeight: 600,
                }}>
                  <Users size={13} color="var(--ink-muted)" /> Bring a friend (+1)
                </span>
              )}
              {requiresEmergencyContact && (
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '5px',
                  padding: '5px 11px', borderRadius: '999px',
                  background: 'rgba(239, 68, 68, 0.09)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  color: 'var(--ink-secondary)',
                  fontSize: '0.76rem', fontWeight: 600,
                }}>
                  <HeartPulse size={13} color="#ef4444" /> Safety contact required
                </span>
              )}
              {requiresHostApproval && (
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '5px',
                  padding: '5px 11px', borderRadius: '999px',
                  background: 'rgba(245, 158, 11, 0.1)',
                  border: '1px solid rgba(245, 158, 11, 0.28)',
                  color: '#d97706',
                  fontSize: '0.76rem', fontWeight: 700,
                }}>
                  <Lock size={12} /> Host approval required
                </span>
              )}
              {firstTimerCount > 0 && !isEventPast(event) && (
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '5px',
                  padding: '5px 11px', borderRadius: '999px',
                  background: 'rgba(217, 119, 6, 0.1)',
                  border: '1px solid rgba(217, 119, 6, 0.3)',
                  color: '#d97706',
                  fontSize: '0.76rem', fontWeight: 700,
                }}>
                  🌱 {firstTimerCount === 1 ? '1 first-timer going' : `${firstTimerCount} first-timers going`}
                </span>
              )}
            </div>

            {!isLive && renderSeriesDatesSection('16px')}
          </div>

          {event.profitShareEnabled && event.ticketPrice > 0 && user?.id && (
            <div style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: '12px', padding: '16px', marginBottom: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ color: 'var(--teal-400)', fontWeight: 700, fontSize: '0.9rem', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}><DollarSign size={16}/> Share &amp; Earn</div>
                <div style={{ color: 'var(--slate-300)', fontSize: '0.8rem' }}>Earn £{event.profitShareAmount} for every person who buys a ticket using your link!</div>
              </div>
              <button onClick={copyReferralLink} className="btn btn-outline interactive-press" style={{ borderColor: 'var(--teal-500)', color: 'var(--teal-400)', padding: '8px 12px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Copy size={14}/> Copy Link
              </button>
            </div>
          )}

          {/* Personal Friend Invite Banner (when opened via ?ref=FirstName or ?ref=userId) */}
          {invitedByRef && !isGoing && !isPendingApproval && !isEventPast(event) && event.status !== 'cancelled' && (
            <div
              style={{
                marginBottom: '16px',
                padding: '13px 16px',
                borderRadius: '14px',
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.36)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ fontSize: '0.86rem', color: 'var(--ink-primary)', lineHeight: 1.45, flex: '1 1 220px' }}>
                <strong style={{ color: '#059669' }}>👋 {invitedByRef} invited you!</strong>{' '}
                <span style={{ color: 'var(--ink-secondary)' }}>
                  {confirmedAttendees.length >= 3
                    ? `${confirmedAttendees.length} people are already going — join them for this meetup.`
                    : 'Come along and meet the group in person.'}
                </span>
              </div>
              {!isSoldOut && (
                <button
                  type="button"
                  onClick={!user?.id ? () => setShowGuestRsvpModal(true) : () => setShowRsvpPromptModal(true)}
                  className="btn btn-primary interactive-press"
                  style={{
                    padding: '8px 15px',
                    borderRadius: '999px',
                    fontSize: '0.8rem',
                    fontWeight: 800,
                    color: '#FFFFFF',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {Number(event.ticketPrice || 0) > 0 ? `Join ${invitedByRef} · £${event.ticketPrice}` : `Join ${invitedByRef} · Free`}
                </button>
              )}
            </div>
          )}

          {/* Pinned Live Host Plan-Change Update Banner (visible whenever host sent a Quick Plan Change) */}
          {(() => {
            const comments = eventComments?.[event.id] || [];
            const liveUpdates = comments.filter((c) => String(c.text || '').startsWith('[LIVE_HOST_UPDATE|'));
            const latest = liveUpdates[liveUpdates.length - 1];
            if (!latest || isEventPast(event)) return null;
            const match = String(latest.text || '').match(/^\[LIVE_HOST_UPDATE\|([^\]]+)\]\s*([\s\S]*)$/);
            const badgeLabel = match?.[1] || '⚠️ Host Update';
            const updateBody = match?.[2] || latest.text;
            return (
              <div
                role="status"
                style={{
                  background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.16) 0%, rgba(234, 88, 12, 0.1) 100%)',
                  border: '1.5px solid rgba(245, 158, 11, 0.5)',
                  borderRadius: '18px',
                  padding: '15px 18px',
                  marginBottom: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#f59e0b' }}>
                    {badgeLabel} · Live From Host
                  </span>
                  <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--ink-muted)' }}>
                    Latest update
                  </span>
                </div>
                <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--ink-primary)', lineHeight: 1.5 }}>
                  {updateBody}
                </div>
              </div>
            );
          })()}

          {/* Unified Event-Day Hub (Leader Command Bar + Participant Check-In + Arrival Beacon + Live Radar + Day-Of Status) */}
          {(isLive || isWithinCheckInGraceWindow) && (() => {
            const beacon = canSeeSecretLocation ? getLatestArrivalBeacon(eventComments?.[event.id] || []) : null;
            return (
              <div style={{
                background: 'var(--surface-card)',
                border: '1.5px solid rgba(34, 197, 94, 0.42)',
                borderRadius: '20px',
                padding: '18px',
                marginBottom: '20px',
                boxShadow: '0 10px 30px rgba(34, 197, 94, 0.1)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}>
                {/* Top Status Bar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="live-radar-dot" />
                    <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#4ade80', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                      {isEventPast(event) ? 'Late Check-In Open (36h Window)' : 'Event Day • Happening Today'}
                    </span>
                    {searchParams?.get('live') === 'true' && (
                      <span style={{ fontSize: '0.68rem', background: 'rgba(255,255,255,0.1)', color: 'var(--slate-300)', padding: '2px 8px', borderRadius: '4px', fontWeight: 600 }}>
                        Preview
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#86efac', fontWeight: 700 }}>
                    {isLeader
                      ? `✓ ${checkedInAttendeesCount} / ${confirmedAttendees.length} Present`
                      : isEventPast(event)
                        ? '⏰ Late check-in open'
                        : `⏰ Gathering at ${event.time || '10:00'}`}
                  </div>
                </div>

                {/* Meeting Point & Host Notes */}
                {(event.meetingPoint || event.instructions) && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {event.meetingPoint && (
                      <div style={{ color: 'var(--ink-primary)', fontWeight: 700, fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <MapPin size={15} color="#EB5738" />
                        <span>Meeting Point: {event.meetingPoint}</span>
                      </div>
                    )}
                    {event.instructions && (
                      <div style={{ color: 'var(--ink-secondary)', fontSize: '0.84rem', lineHeight: 1.45, background: 'var(--surface-elevated)', padding: '9px 12px', borderRadius: '10px' }}>
                        {event.instructions}
                      </div>
                    )}
                  </div>
                )}

                {/* Pinned Live "We're Here" Arrival Beacon */}
                {beacon?.message && (
                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: '14px',
                      background: 'linear-gradient(135deg, rgba(235, 87, 56, 0.16) 0%, rgba(235, 87, 56, 0.06) 100%)',
                      border: '1.5px solid rgba(235, 87, 56, 0.44)',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '10px',
                    }}
                  >
                    <div
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '9px',
                        background: 'var(--brand-accent)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Radio size={15} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--brand-accent)', marginBottom: '2px' }}>
                        Host Is Here · Exact Spot
                      </div>
                      <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--ink-primary)', lineHeight: 1.4 }}>
                        {beacon.message}
                      </div>
                    </div>
                  </div>
                )}

                {/* Primary Participant & Leader Action Buttons */}
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {isUserCheckedIn ? (
                    <div style={{
                      display: 'inline-flex', alignItems: 'center', gap: '8px',
                      background: 'rgba(34, 197, 94, 0.2)', border: '1px solid #22c55e',
                      color: '#4ade80', fontWeight: 800, fontSize: '0.86rem',
                      padding: '10px 16px', borderRadius: '12px'
                    }}>
                      <CheckCircle2 size={17} color="#22c55e" /> Checked In ✓
                    </div>
                  ) : (
                    <button
                      onClick={handleLiveCheckIn}
                      className="interactive-press"
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: '7px',
                        background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
                        border: 'none', color: '#052e16', fontWeight: 800, fontSize: '0.88rem',
                        padding: '10px 18px', borderRadius: '12px', cursor: 'pointer',
                        boxShadow: '0 4px 14px rgba(34, 197, 94, 0.28)'
                      }}
                    >
                      <span>👋</span> {isEventPast(event) ? 'I Attended Today! (Check In)' : 'I am Here! (Check In)'}
                    </button>
                  )}

                  {isLeader ? (
                    <>
                      <button
                        type="button"
                        onClick={() => router.push(`/dashboard?community=${event.communityId}&tab=event-day`)}
                        className="interactive-press"
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '6px',
                          background: 'rgba(16, 185, 129, 0.16)', border: '1px solid rgba(16, 185, 129, 0.42)',
                          color: '#34d399', fontWeight: 800, fontSize: '0.82rem',
                          padding: '10px 14px', borderRadius: '12px', cursor: 'pointer'
                        }}
                      >
                        <Radio size={15} /> Event Day Hub
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowRollCallModal(true)}
                        className="interactive-press"
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '6px',
                          background: 'rgba(235, 87, 56, 0.14)', border: '1px solid rgba(235, 87, 56, 0.38)',
                          color: '#EB5738', fontWeight: 800, fontSize: '0.82rem',
                          padding: '10px 14px', borderRadius: '12px', cursor: 'pointer'
                        }}
                      >
                        <UserCheck size={15} /> Registration &amp; Walk-Ins
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowLeaderFullscreenQR(true)}
                        className="interactive-press"
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '6px',
                          background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)',
                          color: 'var(--ink-primary)', fontWeight: 700, fontSize: '0.82rem',
                          padding: '10px 14px', borderRadius: '12px', cursor: 'pointer'
                        }}
                      >
                        <QrCode size={15} /> Door Check-In QR
                      </button>
                    </>
                  ) : (
                    <>
                      {eventGoogleMapsUrl && (
                        <a
                          href={eventGoogleMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="interactive-press"
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: '6px',
                            background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)',
                            color: 'var(--ink-primary)', fontWeight: 700, fontSize: '0.82rem',
                            padding: '10px 14px', borderRadius: '12px', textDecoration: 'none',
                          }}
                        >
                          <Navigation size={14} color="var(--teal-400)" /> Directions
                        </a>
                      )}
                      {(community?.leader_id || community?.leaderId) && (
                        <button
                          type="button"
                          onClick={() => {
                            const hostId = community?.leader_id || community?.leaderId;
                            if (!user?.id) {
                              router.push(`/login?redirect=/chat/dm/${hostId}`);
                              return;
                            }
                            router.push(`/chat/dm/${hostId}`);
                          }}
                          className="interactive-press"
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: '6px',
                            background: 'rgba(56, 189, 248, 0.14)', border: '1px solid rgba(56, 189, 248, 0.35)',
                            color: '#38bdf8', fontWeight: 700, fontSize: '0.82rem',
                            padding: '10px 14px', borderRadius: '12px', cursor: 'pointer'
                          }}
                        >
                          <MessageCircle size={14} /> Message Host
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Leaders on Event Day: surface pending approval requests right in the top hub */}
                {isLeader && pendingAttendees.length > 0 && hostApprovalQueueEl}

                {/* GPS Self Check-In (auto-falls back to 4-digit Host Code ONLY in low signal / GPS failure) */}
                {(!isLive || isEventPast(event) || isUserCheckedIn || showPinCheckInCard) ? (
                  <ProximityCheckInCard
                    event={event}
                    user={user}
                    userRsvp={(eventRsvps?.[event.id] || []).find((r) => (r.userId || r.user_id) === user?.id) || null}
                    isCheckedIn={isUserCheckedIn}
                    arrivalBeacon={beacon}
                    allowLateGraceCode={Boolean(isEventPast(event) && isWithinCheckInGraceWindow)}
                    autoTriggerSignal={checkInTriggerCount}
                    onVerifiedCheckIn={async (note) => {
                      if (!user?.id || !event?.id) return;
                      setHasCheckedInLocally(true);
                      if (!isMember && event?.communityId) {
                        try {
                          await joinCommunity(event.communityId);
                        } catch {}
                      }
                      if (typeof checkInMember === 'function') {
                        await checkInMember(event.id, user.id, true);
                      }
                      toast.success('Checked In! ✓', note || `Welcome to ${event.title}.`);
                    }}
                    onOpenPass={() => setShowTicket(event)}
                  />
                ) : isGoing ? (
                  <button
                    type="button"
                    onClick={() => setShowTicket({ ...event, isCashOnArrival: isCashAttendee, ticketType: isCashAttendee ? 'cash_on_arrival' : 'paid' })}
                    className="interactive-press"
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '11px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border)',
                      color: 'var(--ink-secondary)',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span>🎫 My Event Pass</span>
                    <span style={{ color: 'var(--brand-accent)', fontWeight: 800 }}>Open</span>
                  </button>
                ) : null}

                {/* Live Arrival Radar */}
                <LiveArrivalRadar
                  event={event}
                  user={user}
                  isGoing={isGoing}
                  isLeader={isLeader}
                  isCheckedIn={isUserCheckedIn}
                  eventComments={eventComments?.[event.id] || []}
                  onLeaderHoldMessage={async (msg) => {
                    if (event?.id && typeof addEventComment === 'function') {
                      await addEventComment(event.id, msg);
                    }
                  }}
                  onQuickCheckIn={async (note) => {
                    if (!user?.id || !event?.id) return;
                    setHasCheckedInLocally(true);
                    if (typeof checkInMember === 'function') {
                      await checkInMember(event.id, user.id, true);
                    }
                    toast.success('Checked In! ✓', note || `Welcome to ${event.title}.`);
                  }}
                />
              </div>
            );
          })()}

          {/* Planning Fallback: Show "We're Here" beacon or Proximity PIN before Event Day if applicable */}
          {!(isLive || isWithinCheckInGraceWindow) && (() => {
            const beacon = canSeeSecretLocation ? getLatestArrivalBeacon(eventComments?.[event.id] || []) : null;
            if (!beacon?.message) return null;
            return (
              <div
                style={{
                  marginBottom: '14px',
                  padding: '14px 16px',
                  borderRadius: '16px',
                  background: 'linear-gradient(135deg, rgba(235, 87, 56, 0.14) 0%, rgba(235, 87, 56, 0.06) 100%)',
                  border: '1.5px solid rgba(235, 87, 56, 0.42)',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '12px',
                }}
              >
                <div style={{ width: '34px', height: '34px', borderRadius: '10px', background: 'var(--brand-accent)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Radio size={17} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--brand-accent)', marginBottom: '2px' }}>
                    Host Is Here · Exact Spot
                  </div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--ink-primary)', lineHeight: 1.4 }}>
                    {beacon.message}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Going Member Show-Up Helpers (Day-of Status Pills when live + Calendar/Invite ahead of time) */}
          {isGoing && !isEventPast(event) && (() => {
            const isViewerFirstTimer = Boolean(
              user?.id &&
                event?.communityId &&
                isCommunityFirstTimer(user.id, event.communityId, event.id, events, eventRsvps)
            );
            const buddyNamesCount = confirmedAttendees.filter((att) => {
              const u = (users || []).find((x) => x.id === att.userId);
              return Array.isArray(u?.vibes) && u.vibes.some((v) => String(v).toLowerCase().includes('buddy'));
            }).length;
            const isToday = isEventToday(event);

            const sendQuickStatus = async (statusMsg) => {
              if (!event?.id || typeof addEventComment !== 'function') return;
              try {
                await addEventComment(event.id, statusMsg);
                toast.success('Update posted to Event Q&A!', 'The host and group can see you’re on your way.');
              } catch (err) {
                toast.error('Could not post update', err?.message || 'Please try again.');
              }
            };

            return (
              <div style={{ marginTop: '4px', marginBottom: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {isViewerFirstTimer && (
                  <div
                    style={{
                      padding: '13px 15px',
                      borderRadius: '14px',
                      background: 'rgba(217, 119, 6, 0.09)',
                      border: '1px solid rgba(217, 119, 6, 0.3)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#D97706', marginBottom: '2px' }}>
                        🌱 First time with {community?.name || 'this group'}? You’re in good hands!
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                        The host gets a heads-up to look out for you
                        {buddyNamesCount > 0 ? `, and ${buddyNamesCount} friendly ${buddyNamesCount === 1 ? 'member' : 'members'} going love welcoming newcomers.` : ' — most people come solo their first time!'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => router.push(`/chat/event/${event.id}`)}
                      className="interactive-press"
                      style={{
                        padding: '8px 13px',
                        borderRadius: '999px',
                        background: 'var(--surface-card)',
                        border: '1px solid rgba(217, 119, 6, 0.4)',
                        color: 'var(--ink-primary)',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        flexShrink: 0,
                      }}
                    >
                      <MessageCircle size={13} color="#D97706" /> Say Hi in Q&amp;A
                    </button>
                  </div>
                )}

                {(!isLive || !isUserCheckedIn) && (
                  <div
                    style={{
                      padding: '11px 13px',
                      borderRadius: '14px',
                      background: 'var(--surface-card)',
                      border: '1px solid var(--hairline-border)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    {isToday && !isUserCheckedIn && (
                      <>
                        <button
                          type="button"
                          onClick={() => sendQuickStatus('🚶 On my way to the meeting point now!')}
                          className="interactive-press"
                          style={{
                            padding: '7px 12px',
                            borderRadius: '999px',
                            background: 'rgba(16, 185, 129, 0.14)',
                            border: '1px solid rgba(16, 185, 129, 0.35)',
                            color: '#10b981',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          🚶 On my way
                        </button>
                        <button
                          type="button"
                          onClick={() => sendQuickStatus('⏱️ Running ~5 mins late — see you shortly!')}
                          className="interactive-press"
                          style={{
                            padding: '7px 12px',
                            borderRadius: '999px',
                            background: 'rgba(245, 158, 11, 0.14)',
                            border: '1px solid rgba(245, 158, 11, 0.35)',
                            color: '#f59e0b',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          ⏱️ 5m late
                        </button>
                        <button
                          type="button"
                          onClick={() => sendQuickStatus('⏱️ Running ~10–15 mins late — on my way!')}
                          className="interactive-press"
                          style={{
                            padding: '7px 12px',
                            borderRadius: '999px',
                            background: 'rgba(245, 158, 11, 0.14)',
                            border: '1px solid rgba(245, 158, 11, 0.35)',
                            color: '#f59e0b',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          ⏱️ 10–15m late
                        </button>
                      </>
                    )}

                    {!isLive && (
                      <>
                        <button
                          type="button"
                          onClick={() => downloadIcs(event, community?.name || 'More Community')}
                          className="interactive-press"
                          style={{
                            padding: '7px 12px',
                            borderRadius: '999px',
                            background: 'var(--surface-elevated)',
                            border: '1px solid var(--hairline-border-strong)',
                            color: 'var(--ink-primary)',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <Calendar size={13} color="var(--brand-accent)" /> Add to Calendar
                        </button>

                        <a
                          href={getGoogleCalendarEventUrl(event, community?.name || 'More Community')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="interactive-press"
                          style={{
                            padding: '7px 12px',
                            borderRadius: '999px',
                            background: 'var(--surface-elevated)',
                            border: '1px solid var(--hairline-border-strong)',
                            color: 'var(--ink-primary)',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          Google Cal
                        </a>
                      </>
                    )}

                    <a
                      href={getWhatsAppShareUrl(event, community?.name || 'More Community', events, eventShareRef)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="interactive-press"
                      style={{
                        padding: '7px 12px',
                        borderRadius: '999px',
                        background: 'rgba(37, 211, 102, 0.12)',
                        border: '1px solid rgba(37, 211, 102, 0.34)',
                        color: '#16a34a',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <Share2 size={13} /> Invite a Friend
                    </a>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Lu.ma Style: Who's Going Attendee Facepile */}
          {confirmedAttendees.length > 0 && (
            <div
              onClick={() => setShowAttendeesModal(true)}
              className="interactive-press"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '12px',
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border)',
                padding: '8px 16px',
                borderRadius: '99px',
                cursor: 'pointer',
                marginTop: '8px',
                transition: 'all 0.2s ease'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center' }}>
                {confirmedAttendees.slice(0, 5).map((att, idx) => {
                  const u = users.find(x => x.id === att.userId);
                  const avatar = resolveUserAvatar(u);
                  return (
                    <img
                      key={att.userId || idx}
                      src={avatar}
                      alt={u?.name || 'Attendee'}
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '50%',
                        border: '2px solid var(--surface-canvas)',
                        marginLeft: idx === 0 ? 0 : '-10px',
                        objectFit: 'cover',
                        background: 'var(--surface-card)'
                      }}
                    />
                  );
                })}
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--slate-200)' }}>
                <span style={{ color: 'var(--teal-400)', fontWeight: 700 }}>{confirmedAttendees.length}</span> going
                {confirmedAttendees.length > 5 && <span style={{ color: 'var(--slate-400)', fontWeight: 400, marginLeft: '4px' }}>+{confirmedAttendees.length - 5} more</span>}
              </div>
              <ChevronRight size={16} color="var(--slate-400)" />
            </div>
          )}

          {/* Spond-Style 3-State RSVP Breakdown & Nudge Non-Responders (Leaders on upcoming events) */}
          {isLeader && !isEventPast(event) && (
            <div
              style={{
                marginTop: '12px',
                padding: '12px 14px',
                borderRadius: '14px',
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border-strong)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '0.76rem', fontWeight: 700 }}>
                <span style={{ padding: '4px 9px', borderRadius: '999px', background: 'rgba(22, 163, 74, 0.12)', color: '#16a34a' }}>
                  ✓ Going ({confirmedAttendees.length})
                </span>
                <span style={{ padding: '4px 9px', borderRadius: '999px', background: 'rgba(100, 116, 139, 0.14)', color: 'var(--ink-secondary)' }}>
                  ✕ Can&apos;t Go ({declinedAttendees.length})
                </span>
                <span style={{ padding: '4px 9px', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.14)', color: '#d97706' }}>
                  ⏳ No Reply ({nonResponderCount})
                </span>
                {waitlist.length > 0 && (
                  <span style={{ padding: '4px 9px', borderRadius: '999px', background: 'rgba(139, 92, 246, 0.14)', color: '#7c3aed' }}>
                    📋 Waitlist ({waitlist.length})
                  </span>
                )}
              </div>
              {nonResponderCount > 0 && getEventCommGuards(event).canNudgeNonResponders && (
                <button
                  type="button"
                  disabled={isNudgingNonResponders}
                  onClick={handleNudgeNonResponders}
                  className="interactive-press"
                  style={{
                    padding: '6px 12px',
                    borderRadius: '999px',
                    background: 'rgba(235, 87, 56, 0.14)',
                    border: '1px solid rgba(235, 87, 56, 0.36)',
                    color: '#EB5738',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    cursor: isNudgingNonResponders ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <Bell size={12} /> {isNudgingNonResponders ? 'Sending...' : `Nudge Non-Responders (${nonResponderCount})`}
                </button>
              )}
            </div>
          )}

          {/* Compact 1-line Crew Shifts callout when Module #7 is active (full panel lives cleanly inside the Crew tab) */}
          {isCrewEnabled && eventTab !== 'crew' && (
            <button
              type="button"
              onClick={() => setEventTab('crew')}
              className="interactive-press"
              style={{
                width: '100%',
                marginTop: '14px',
                padding: '10px 14px',
                borderRadius: '14px',
                background: crewPlanSummary.openSlots > 0 ? 'rgba(245, 158, 11, 0.1)' : 'rgba(16, 185, 129, 0.08)',
                border: crewPlanSummary.openSlots > 0 ? '1px solid rgba(245, 158, 11, 0.34)' : '1px solid rgba(16, 185, 129, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                <span style={{ fontSize: '1rem', flexShrink: 0 }}>🦺</span>
                <div style={{ fontSize: '0.82rem', color: 'var(--ink-primary)', fontWeight: 700, lineHeight: 1.3 }}>
                  {crewPlanSummary.totalSlots > 0
                    ? crewPlanSummary.openSlots > 0
                      ? `Volunteers needed: ${crewPlanSummary.filledSlots}/${crewPlanSummary.totalSlots} crew filled · ${crewPlanSummary.openSlots} open`
                      : `Event crew full (${crewPlanSummary.filledSlots}/${crewPlanSummary.totalSlots} marshals & helpers)`
                    : isLeader
                      ? 'Set up volunteer shifts & committee checklist'
                      : 'Event Crew & Volunteer Shifts'}
                </div>
              </div>
              <span style={{ fontSize: '0.76rem', fontWeight: 800, color: crewPlanSummary.openSlots > 0 ? '#F59E0B' : '#10B981', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                {crewPlanSummary.openSlots > 0 ? 'Sign up' : 'Open'} <ChevronRight size={13} />
              </span>
            </button>
          )}

          {/* Familiar Faces Social Proof Nudge */}
          {familiarFaces.length > 0 && !isGoing && (
            <div style={{
              background: 'linear-gradient(135deg, rgba(235, 87, 56, 0.12) 0%, rgba(235, 87, 56, 0.03) 100%)',
              border: '1px solid rgba(242, 114, 87, 0.3)',
              borderRadius: '14px',
              padding: '10px 14px',
              marginTop: '12px',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                {familiarFaces.slice(0, 3).map((f, i) => {
                  const u = users.find(x => x.id === f.userId);
                  const av = resolveUserAvatar(u);
                  return (
                    <img
                      key={f.userId}
                      src={av}
                      alt={u?.name}
                      style={{
                        width: '28px', height: '28px', borderRadius: '50%',
                        border: '2px solid var(--surface-canvas)', marginLeft: i === 0 ? 0 : '-8px',
                        objectFit: 'cover'
                      }}
                    />
                  );
                })}
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--slate-200)', lineHeight: 1.3 }}>
                <strong style={{ color: 'var(--teal-300)' }}>
                  {familiarFaces.length === 1
                    ? `${users.find(x => x.id === familiarFaces[0].userId)?.name || 'Someone'} you met at a previous event is going!`
                    : `${familiarFaces.length} people you've met at previous events are going!`}
                </strong>
              </div>
            </div>
          )}

          {!isLive && hostApprovalQueueEl}

          {/* Unconditional hidden file input so Post-Meetup Afterglow and Photos tab always work */}
          {canAccessEventPhotos && (
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              ref={photoInputRef}
              onChange={handlePhotoUpload}
              style={{ display: 'none' }}
            />
          )}

          {/* Sticky Mobile-Friendly Event Content Switcher */}
          <div
            role="tablist"
            aria-label="Event sections"
            className="no-scrollbar"
            style={{
              position: 'sticky',
              top: '56px',
              zIndex: 20,
              background: 'var(--surface-canvas)',
              display: 'flex',
              gap: '8px',
              margin: '18px 0 20px 0',
              padding: '8px 0 6px 0',
              overflowX: 'auto',
              WebkitOverflowScrolling: 'touch',
              borderBottom: '1px solid var(--hairline-border)',
            }}
          >
            {[
              { id: 'details', label: 'Details', Icon: Info, count: 0 },
              ...(isCrewEnabled
                ? [{
                    id: 'crew',
                    label: isCarpoolEnabled ? 'Crew & Lifts' : 'Crew',
                    Icon: Users,
                    count: crewTabCount,
                    badgeLabel: crewPlanSummary.openSlots > 0 ? `${crewPlanSummary.openSlots} open` : null,
                  }]
                : []),
              {
                id: 'chat',
                label: !isCrewEnabled && isCarpoolEnabled ? 'Chat & Lifts' : 'Discussion',
                Icon: MessageSquare,
                count: chatTabCount,
              },
              { id: 'photos', label: 'Photos', Icon: Camera, count: photosTabCount },
            ].map((tab) => {
              const isActive = eventTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setEventTab(tab.id)}
                  className="interactive-press"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '9px 14px',
                    marginBottom: '4px',
                    borderRadius: '999px',
                    border: '1px solid',
                    borderColor: isActive ? 'var(--brand-accent)' : 'var(--hairline-border-strong)',
                    background: isActive ? 'var(--brand-accent)' : 'var(--surface-card)',
                    color: isActive ? '#FFFFFF' : 'var(--ink-secondary)',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.18s ease',
                  }}
                >
                  <tab.Icon size={15} />
                  <span>{tab.label}</span>
                  {(tab.badgeLabel || tab.count > 0) && (
                    <span
                      style={{
                        padding: '1px 7px',
                        borderRadius: '999px',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        background: isActive ? 'rgba(255,255,255,0.22)' : tab.badgeLabel ? 'rgba(245, 158, 11, 0.16)' : 'var(--surface-elevated)',
                        color: isActive ? '#FFFFFF' : tab.badgeLabel ? '#D97706' : 'var(--ink-primary)',
                      }}
                    >
                      {tab.badgeLabel || tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {eventTab === 'details' && (
            <>
              {venuePerkEl}
              {aboutAndMediaEl}
              {(() => {
                const targetCommId = event?.communityId || community?.id;
                const parentCommId = community?.parent_community_id || community?.parentCommunityId || null;
                const seenIds = new Set();
                const matched = (sponsorshipAssignments || [])
                  .filter(
                    (a) =>
                      a.target_type === 'community' &&
                      (a.target_id === targetCommId || (parentCommId && a.target_id === parentCommId))
                  )
                  .map((a) => {
                    const sp = (sponsors || []).find((s) => s.id === a.sponsor_id);
                    if (!sp || sp.status === 'cancelled' || seenIds.has(sp.id)) return null;
                    seenIds.add(sp.id);
                    const isParentNetwork = Boolean(parentCommId && a.target_id === parentCommId);
                    return {
                      ...sp,
                      _targetType: a.target_type,
                      _roleLabel: isParentNetwork ? 'Official Network Partner' : undefined,
                    };
                  })
                  .filter(Boolean);
                return matched.length > 0 ? (
                  <SponsorExposureStrip
                    sponsorsList={matched}
                    communityId={targetCommId}
                    sourcePath={`/events/${event?.id || ''}`}
                    variant="event"
                  />
                ) : null;
              })()}
              {locationMapEl}
              {deepDiveEl}
              {coHostDiscoveryEl}
              {isLive && renderSeriesDatesSection('0px')}
            </>
          )}

          {eventTab === 'crew' && isCrewEnabled && (
            <div id="event-crew-panel">
              <EventCrewPanel
                community={community}
                event={event}
                isLeader={Boolean(isLeader || user?.isAdmin)}
              />
              {carpoolEl && <div style={{ marginTop: '24px' }}>{carpoolEl}</div>}
            </div>
          )}

          {eventTab === 'chat' && (
            <>
              {discussionEl}
              {!isCrewEnabled && carpoolEl && <div style={{ marginTop: '24px' }}>{carpoolEl}</div>}
            </>
          )}

          {eventTab === 'photos' && photosGalleryEl}
        </div>

      {/* Desktop Sticky Booking & Calendar Sidebar */}
      <aside className="desktop-event-sidebar">
        <div style={{
          background: 'var(--surface-card)',
          border: '1px solid var(--hairline-border-strong)',
          borderRadius: '24px',
          padding: '24px',
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.12)'
        }}>
          {/* Price Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--slate-400)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {isAffiliateGroupTrip ? 'More Group Host Pass' : 'Ticket Price'}
                </span>
                <InfoExplainer explainerKey="member_rsvp" size={14} />
              </div>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--white)', fontFamily: 'var(--font-heading)' }}>
                {event.ticketPrice > 0 ? `£${event.ticketPrice.toFixed(2)}` : 'Free'}
              </div>
            </div>
            {spotsLeft !== null && (
              <div style={{
                padding: '6px 12px', borderRadius: '99px',
                background: spotsLeft === 0 ? 'rgba(239, 68, 68, 0.15)' : spotsLeft < 5 ? 'rgba(244, 63, 94, 0.15)' : 'rgba(235, 87, 56, 0.15)',
                border: spotsLeft === 0 ? '1px solid rgba(239, 68, 68, 0.3)' : spotsLeft < 5 ? '1px solid rgba(244, 63, 94, 0.3)' : '1px solid rgba(235, 87, 56, 0.3)',
                color: spotsLeft === 0 ? '#f87171' : spotsLeft < 5 ? '#fb7185' : 'var(--teal-300)',
                fontSize: '0.8rem', fontWeight: 700
              }}>
                {spotsLeft === 0 ? 'Sold Out' : `${spotsLeft} spots remaining`}
              </div>
            )}
          </div>

          {/* Booking Action */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
            {isEventPast(event) ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {isWithinCheckInGraceWindow && !isUserCheckedIn ? (
                  <button
                    type="button"
                    onClick={handleLiveCheckIn}
                    className="interactive-press"
                    style={{
                      width: '100%',
                      padding: '14px 18px',
                      borderRadius: '14px',
                      background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
                      color: '#052e16',
                      border: 'none',
                      fontWeight: 800,
                      fontSize: '0.94rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: '0 4px 16px rgba(34, 197, 94, 0.25)'
                    }}
                  >
                    <span>👋</span> I Attended Today! (Register &amp; Check In)
                  </button>
                ) : isUserCheckedIn ? (
                  <div style={{
                    background: 'rgba(34, 197, 94, 0.14)',
                    border: '1px solid rgba(34, 197, 94, 0.35)',
                    padding: '13px', borderRadius: '14px', textAlign: 'center',
                    color: '#22c55e', fontWeight: 800, fontSize: '0.9rem'
                  }}>
                    <CheckCircle2 size={16} style={{ display: 'inline', marginRight: '6px' }} /> Attendance Verified
                  </div>
                ) : (
                  <div style={{
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    padding: '14px', borderRadius: '14px', textAlign: 'center',
                    color: 'var(--slate-400)', fontWeight: 600, fontSize: '0.9rem'
                  }}>
                    <Archive size={16} style={{ display: 'inline', marginRight: '6px' }} /> This event has ended
                  </div>
                )}
                {isLeader && (
                  <button
                    type="button"
                    onClick={() => setShowRollCallModal(true)}
                    className="interactive-press"
                    style={{
                      width: '100%',
                      padding: '11px 16px',
                      borderRadius: '12px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)',
                      fontWeight: 700,
                      fontSize: '0.86rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <UserCheck size={15} color="#10b981" /> Open Registration &amp; Walk-Ins
                  </button>
                )}
              </div>
            ) : (
              <>
                <button
                  onClick={!user?.id ? () => setShowGuestRsvpModal(true) : (isGoing || isPendingApproval ? handleRSVP : () => setShowRsvpPromptModal(true))}
                  disabled={checkoutState === 'processing'}
                  className="interactive-press"
                  style={{
                    width: '100%',
                    background: isGoing ? 'var(--surface-elevated)' : isPendingApproval ? 'rgba(245,158,11,0.18)' : 'var(--teal-500)',
                    color: isGoing ? 'var(--ink-primary)' : isPendingApproval ? '#b45309' : '#FFFFFF',
                    border: isGoing ? '1px solid var(--hairline-border-strong)' : isPendingApproval ? '1px solid rgba(245,158,11,0.35)' : 'none',
                    padding: '14px 20px', borderRadius: '14px', fontSize: '1rem', fontWeight: 800,
                    cursor: (checkoutState === 'processing' || (spotsLeft === 0 && !isGoing && !isPendingApproval && Boolean(user?.id))) ? 'not-allowed' : 'pointer',
                    opacity: (checkoutState === 'processing' || (spotsLeft === 0 && !isGoing && !isPendingApproval && Boolean(user?.id))) ? 0.7 : 1,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                    boxShadow: isGoing ? 'none' : isPendingApproval ? 'none' : '0 4px 20px rgba(235, 87, 56, 0.35)'
                  }}
                >
                  {!user?.id ? (event.ticketPrice > 0 ? 'Sign In to Buy Ticket' : requiresHostApproval ? 'Sign In to Request to Join' : 'Sign In to RSVP') :
                   checkoutState === 'processing' ? 'Processing...' :
                   isGoing ? 'Cancel RSVP' :
                   isPendingApproval ? '⏳ Request Pending (Cancel)' :
                   isWaitlisted ? `On Waitlist #${myWaitlistPos} (Leave)` :
                   isSoldOut ? (waitlist.length > 0 ? `Join Waitlist (${waitlist.length} in line)` : 'Join Waitlist (Full)') :
                   !isMember ? (requiresHostApproval ? 'Join Community & Request' : 'Join Community & ' + (event.ticketPrice > 0 ? (isAffiliateGroupTrip ? 'Get Host Pass' : 'Buy Ticket') : 'RSVP')) :
                   requiresHostApproval ? 'Request to Join (Host Approval)' :
                   event.ticketPrice > 0 ? (isAffiliateGroupTrip ? 'Join Group & Get Pass' : 'Buy Ticket') : 'RSVP Spot'}
                </button>

                {isGoing && (
                  <button
                    onClick={() => setShowTicket({ ...event, isCashOnArrival: isCashAttendee, ticketType: isCashAttendee ? 'cash_on_arrival' : 'paid' })}
                    className="interactive-press"
                    style={{
                      width: '100%',
                      background: 'rgba(235, 87, 56,0.15)',
                      color: 'var(--teal-300)',
                      border: '1px solid rgba(235, 87, 56,0.35)',
                      padding: '12px 16px', borderRadius: '14px', fontSize: '0.92rem', fontWeight: 700,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', cursor: 'pointer'
                    }}
                  >
                    <Ticket size={16} /> My Event Pass
                  </button>
                )}

                {user?.id && !isGoing && !isPendingApproval && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => setShowDeclineReasons((v) => !v)}
                      className="interactive-press"
                      style={{
                        width: '100%',
                        padding: '10px 14px',
                        borderRadius: '12px',
                        background: isDeclined ? 'rgba(100, 116, 139, 0.16)' : 'var(--surface-elevated)',
                        border: isDeclined ? '1px solid rgba(100, 116, 139, 0.4)' : '1px solid var(--hairline-border)',
                        color: isDeclined ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {isDeclined
                        ? `Marked: Can't Go${myRsvp?.answer ? ` (${myRsvp.answer})` : ''} · Update`
                        : "Can't Make This One"}
                    </button>
                    {showDeclineReasons && (
                      <div style={{ padding: '10px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                          Optional quick reason for the host:
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                          {['Busy', 'Away', 'Working', 'Next time!'].map((reason) => (
                            <button
                              key={reason}
                              type="button"
                              onClick={() => handleDeclineRsvp(reason)}
                              className="interactive-press"
                              style={{
                                padding: '5px 10px',
                                borderRadius: '999px',
                                background: 'var(--surface-card)',
                                border: '1px solid var(--hairline-border-strong)',
                                color: 'var(--ink-primary)',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {reason}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--hairline-border)', margin: '16px 0' }} />

          {/* Calendar Sync Actions */}
          <div style={{ marginBottom: '18px' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--slate-400)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
              Add to Calendar
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                onClick={() => downloadIcs(event, community?.name)}
                className="interactive-press"
                style={{
                  padding: '10px 12px', borderRadius: '10px',
                  background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)',
                  color: 'var(--white)', fontSize: '0.82rem', fontWeight: 600,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', cursor: 'pointer'
                }}
              >
                <Calendar size={14} color="var(--teal-400)" /> Apple / Outlook
              </button>
              <a
                href={getGoogleCalendarEventUrl(event, community?.name)}
                target="_blank"
                rel="noopener noreferrer"
                className="interactive-press"
                style={{
                  padding: '10px 12px', borderRadius: '10px',
                  background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)',
                  color: 'var(--white)', fontSize: '0.82rem', fontWeight: 600,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                  textDecoration: 'none'
                }}
              >
                <ExternalLink size={14} color="#3b82f6" /> Google Cal
              </a>
            </div>
            <div style={{ marginTop: '8px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {community?.id && (
                <a
                  href={getCalendarFeedUrls(community.id, community.calendar_token).webcal}
                  style={{
                    flex: 1,
                    minWidth: '120px',
                    padding: '7px 10px',
                    borderRadius: '9px',
                    background: 'rgba(235, 87, 56, 0.08)',
                    border: '1px solid rgba(235, 87, 56, 0.24)',
                    color: 'var(--brand-accent)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    textDecoration: 'none',
                    textAlign: 'center',
                  }}
                >
                  ↻ Sync All Group Events
                </a>
              )}
              {user?.id && (
                <a
                  href={getUserCalendarFeedUrls(user.id, user.calendar_token).webcal}
                  style={{
                    flex: 1,
                    minWidth: '120px',
                    padding: '7px 10px',
                    borderRadius: '9px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border)',
                    color: 'var(--ink-secondary)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    textDecoration: 'none',
                    textAlign: 'center',
                  }}
                >
                  ↻ Sync My RSVPs
                </a>
              )}
            </div>
          </div>

          {/* WhatsApp Share */}
          <div style={{ marginBottom: '18px' }}>
            <a
              href={getWhatsAppShareUrl(event, community?.name, events)}
              target="_blank"
              rel="noopener noreferrer"
              className="interactive-press"
              style={{
                width: '100%', padding: '11px 16px', borderRadius: '12px',
                background: 'rgba(37, 211, 102, 0.12)', border: '1px solid rgba(37, 211, 102, 0.3)',
                color: '#4ade80', fontWeight: 700, fontSize: '0.88rem',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                textDecoration: 'none'
              }}
            >
              <MessageCircle size={16} /> Share via WhatsApp
            </a>
          </div>

          {/* Host Info */}
          {community && (
            <div style={{
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
              borderRadius: '14px', padding: '14px',
              display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer'
            }} onClick={() => router.push(`/community/${community.id}`)}>
              <img
                src={community.image || community.cover_image || 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=400&q=80'}
                alt={community.name}
                style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover' }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)', textTransform: 'uppercase', fontWeight: 700 }}>Host Community</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--white)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {community.name}
                </div>
              </div>
              <ChevronLeft size={16} style={{ transform: 'rotate(180deg)', color: 'var(--slate-400)' }} />
            </div>
          )}
        </div>
      </aside>
    </div>

      {/* Sticky RSVP Footer (Mobile only, hidden on desktop >= 1024px) */}
      <div className="event-mobile-rsvp-footer" style={{ 
        position: 'fixed', bottom: 0, left: 0, right: 0, 
        padding: '12px 16px', background: 'var(--surface-card)', 
        borderTop: '1px solid var(--hairline-border-strong)', 
        boxShadow: '0 -8px 28px rgba(0,0,0,0.12)',
        zIndex: 100,
        paddingBottom: 'max(12px, env(safe-area-inset-bottom))'
      }}>
        <div style={{ maxWidth: '800px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {isLive && !isEventPast(event) && isLeader ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', width: '100%' }}>
              <button
                type="button"
                onClick={() => setShowLeaderFullscreenQR(true)}
                className="interactive-press"
                style={{
                  background: 'rgba(235, 87, 56, 0.14)',
                  color: '#EB5738',
                  border: '1px solid rgba(235, 87, 56, 0.36)',
                  padding: '11px 12px', borderRadius: '12px', fontSize: '0.82rem', fontWeight: 800,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                }}
              >
                <QrCode size={15} /> Door Check-In QR
              </button>
              <button
                type="button"
                onClick={() => setShowRollCallModal(true)}
                className="interactive-press"
                style={{
                  background: 'rgba(16,185,129,0.16)',
                  color: '#15803D',
                  border: '1px solid rgba(16,185,129,0.38)',
                  padding: '11px 12px', borderRadius: '12px', fontSize: '0.82rem', fontWeight: 800,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                }}
              >
                <UserCheck size={15} /> Registration ({checkedInAttendeesCount}/{confirmedAttendees.length})
              </button>
            </div>
          ) : isLive && !isEventPast(event) && isGoing ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%' }}>
              {isUserCheckedIn ? (
                <button
                  type="button"
                  onClick={() => setShowTicket({ ...event, isCashOnArrival: isCashAttendee, ticketType: isCashAttendee ? 'cash_on_arrival' : 'paid' })}
                  className="interactive-press"
                  style={{
                    flex: 1,
                    background: 'rgba(16, 185, 129, 0.16)',
                    color: '#15803D',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    padding: '11px 12px', borderRadius: '99px', fontSize: '0.84rem', fontWeight: 800,
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', cursor: 'pointer'
                  }}
                >
                  <CheckCircle2 size={15} /> Checked In · Pass
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLiveCheckIn}
                  className="interactive-press"
                  style={{
                    flex: 1,
                    background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
                    color: '#052e16',
                    border: 'none',
                    padding: '11px 14px', borderRadius: '99px', fontSize: '0.86rem', fontWeight: 800,
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', cursor: 'pointer'
                  }}
                >
                  👋 Check In
                </button>
              )}
              {eventGoogleMapsUrl && (
                <a
                  href={eventGoogleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="interactive-press"
                  style={{
                    background: 'var(--surface-elevated)',
                    color: 'var(--ink-primary)',
                    border: '1px solid var(--hairline-border-strong)',
                    padding: '11px 12px', borderRadius: '99px', fontSize: '0.8rem', fontWeight: 700,
                    textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap'
                  }}
                >
                  <Navigation size={14} color="var(--teal-400)" /> Directions
                </a>
              )}
              <button
                type="button"
                onClick={scrollToDiscussion}
                className="interactive-press"
                style={{
                  background: 'var(--surface-elevated)',
                  color: 'var(--ink-primary)',
                  border: '1px solid var(--hairline-border-strong)',
                  padding: '11px 12px', borderRadius: '99px', fontSize: '0.8rem', fontWeight: 700,
                  cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap'
                }}
              >
                <MessageCircle size={14} color="var(--brand-accent)" /> Q&amp;A
              </button>
            </div>
          ) : (
            <>
              {/* Row 1: Price / Status + Primary Action */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', width: '100%' }}>
                <div style={{ minWidth: 0, flexShrink: 1 }}>
                  {isEventPast(event) ? (
                    <>
                      <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                        Event Ended
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', fontWeight: 500 }}>
                        Archived • {formatEventDate(event.date) || event.date}
                      </div>
                    </>
                  ) : (
                    <>
                      <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                        {event.ticketPrice > 0 ? `£${event.ticketPrice.toFixed(2)}` : 'Free'}
                      </div>
                      {spotsLeft !== null && (
                        <div style={{ fontSize: '0.74rem', color: spotsLeft < 5 ? '#dc2626' : 'var(--ink-muted)', fontWeight: 600 }}>
                          {spotsLeft === 0 ? 'Sold Out' : `${spotsLeft} spots left`}
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                  {isEventPast(event) ? (
                    isWithinCheckInGraceWindow && !isUserCheckedIn ? (
                      <button
                        onClick={handleLiveCheckIn}
                        className="interactive-press"
                        style={{
                          background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
                          color: '#052e16',
                          border: 'none',
                          padding: '10px 16px', borderRadius: '99px', fontSize: '0.84rem', fontWeight: 800,
                          display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer', whiteSpace: 'nowrap'
                        }}
                      >
                        👋 Check In
                      </button>
                    ) : isGoing || isUserCheckedIn ? (
                      <button
                        onClick={() => setShowTicket(event)}
                        className="interactive-press"
                        style={{
                          background: 'var(--brand-accent-soft)',
                          color: 'var(--brand-accent)',
                          border: '1px solid rgba(235, 87, 56, 0.3)',
                          padding: '10px 16px', borderRadius: '99px', fontSize: '0.84rem', fontWeight: 700,
                          display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', whiteSpace: 'nowrap'
                        }}
                      >
                        <CheckCircle2 size={15} /> View Pass
                      </button>
                    ) : (
                      <div
                        style={{
                          background: 'var(--surface-elevated)',
                          color: 'var(--ink-muted)',
                          border: '1px solid var(--hairline-border-strong)',
                          padding: '9px 14px', borderRadius: '99px', fontSize: '0.82rem', fontWeight: 600,
                          display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap'
                        }}
                      >
                        <Archive size={14} /> Archived
                      </div>
                    )
                  ) : (
                    <>
                      {isGoing && (
                        <button
                          onClick={() => setShowTicket({ ...event, isCashOnArrival: isCashAttendee, ticketType: isCashAttendee ? 'cash_on_arrival' : 'paid' })}
                          className="interactive-press"
                          style={{
                            background: 'var(--brand-accent-soft)',
                            color: 'var(--brand-accent)',
                            border: '1px solid rgba(235, 87, 56, 0.35)',
                            padding: '10px 12px', borderRadius: '99px', fontSize: '0.82rem', fontWeight: 700,
                            display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer', whiteSpace: 'nowrap'
                          }}
                        >
                          <Ticket size={14} /> My Event Pass
                        </button>
                      )}
                      {user?.id && !isGoing && !isPendingApproval && (
                        <button
                          type="button"
                          onClick={() => handleDeclineRsvp(isDeclined ? '' : "Can't make it")}
                          className="interactive-press"
                          style={{
                            background: isDeclined ? 'rgba(100, 116, 139, 0.2)' : 'var(--surface-elevated)',
                            color: isDeclined ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                            border: '1px solid var(--hairline-border-strong)',
                            padding: '10px 12px', borderRadius: '99px', fontSize: '0.78rem', fontWeight: 700,
                            cursor: 'pointer', whiteSpace: 'nowrap'
                          }}
                        >
                          {isDeclined ? "Can't Go ✓" : "Can't Go"}
                        </button>
                      )}
                      <button  
                        onClick={!user?.id ? () => setShowGuestRsvpModal(true) : (isGoing || isPendingApproval ? handleRSVP : () => setShowRsvpPromptModal(true))}
                        disabled={checkoutState === 'processing'}
                        className="interactive-press"
                        style={{ 
                          background: isGoing ? 'var(--surface-elevated)' : isPendingApproval ? 'rgba(245,158,11,0.18)' : 'var(--brand-accent)', 
                          color: isGoing ? 'var(--ink-primary)' : isPendingApproval ? '#b45309' : '#FFFFFF', 
                          border: isGoing ? '1px solid var(--hairline-border-strong)' : isPendingApproval ? '1px solid rgba(245,158,11,0.35)' : 'none',
                          padding: '10px 18px', borderRadius: '99px', fontSize: '0.86rem', fontWeight: 700, 
                          cursor: (checkoutState === 'processing' || (spotsLeft === 0 && !isGoing && !isPendingApproval && Boolean(user?.id))) ? 'not-allowed' : 'pointer',
                          opacity: (checkoutState === 'processing' || (spotsLeft === 0 && !isGoing && !isPendingApproval && Boolean(user?.id))) ? 0.7 : 1,
                          display: 'inline-flex', alignItems: 'center', gap: '6px',
                          justifyContent: 'center', whiteSpace: 'nowrap'
                        }}
                      >
                        {!user?.id ? (event.ticketPrice > 0 ? 'Sign In & Buy' : 'Sign In to RSVP') :
                         checkoutState === 'processing' ? 'Processing...' : 
                         isGoing ? 'Cancel RSVP' : 
                         isPendingApproval ? '⏳ Pending (Cancel)' :
                         spotsLeft === 0 ? 'Sold Out' :
                         !isMember ? (requiresHostApproval ? 'Join & Request' : (event.ticketPrice > 0 ? 'Join & Buy' : 'Join & RSVP')) :
                         requiresHostApproval ? 'Request to Join' :
                         event.ticketPrice > 0 ? (isAffiliateGroupTrip ? 'Get Host Pass' : 'Buy Ticket') : 'RSVP'}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Row 2: Unified Host Check-In & QR Bar (Leaders only) */}
              {isLeader && (
                <button 
                  onClick={() => setShowRollCallModal(true)}
                  className="interactive-press"
                  style={{ 
                    width: '100%',
                    background: 'rgba(16,185,129,0.14)', 
                    color: '#15803D', 
                    border: '1px solid rgba(16,185,129,0.35)',
                    padding: '9px 14px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 800, 
                    cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px',
                  }}
                >
                  <UserCheck size={15} /> Registration &amp; Walk-Ins
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Payment Choice Modal (Card vs Cash at Door) */}
      {showPaymentChoiceModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 100000,
          background: 'rgba(18, 18, 18, 0.85)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
        }}>
          <div style={{
            width: '100%', maxWidth: '440px',
            background: 'var(--surface-card)',
            border: '1px solid rgba(242, 114, 87, 0.35)',
            borderRadius: '24px', padding: '24px',
            boxShadow: '0 20px 50px rgba(0,0,0,0.7), 0 0 40px rgba(235, 87, 56, 0.15)',
            position: 'relative'
          }}>
            <button
              onClick={() => setShowPaymentChoiceModal(false)}
              style={{
                position: 'absolute', top: '16px', right: '16px',
                background: 'var(--surface-elevated)', border: 'none', borderRadius: '50%',
                width: '32px', height: '32px', color: 'var(--slate-400)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
              }}
            >
              ✕
            </button>

            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <div style={{
                width: '54px', height: '54px', borderRadius: '50%',
                background: 'rgba(235, 87, 56, 0.15)', border: '1px solid rgba(235, 87, 56, 0.35)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 12px', color: 'var(--teal-400)'
              }}>
                <Ticket size={28} />
              </div>
              <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--white)', margin: '0 0 6px 0', fontFamily: 'var(--font-heading)' }}>
                Select Payment Option
              </h3>
              <p style={{ color: 'var(--slate-300)', fontSize: '0.88rem', margin: 0 }}>
                Total: <strong style={{ color: 'var(--white)' }}>£{(event.ticketPrice * (rsvpHasGuest ? 2 : 1)).toFixed(2)}</strong> {rsvpHasGuest ? '(2 tickets — You + 1 Guest)' : ''} for {event.title}
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
              {/* Option 1: Online Card */}
              <button
                type="button"
                onClick={() => {
                  setShowPaymentChoiceModal(false);
                  executeStripeCheckout();
                }}
                disabled={checkoutState === 'processing'}
                className="interactive-press"
                style={{
                  width: '100%',
                  padding: '16px',
                  borderRadius: '16px',
                  background: 'rgba(235, 87, 56, 0.08)',
                  border: '1.5px solid rgba(242, 114, 87, 0.4)',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '14px',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{
                  width: '40px', height: '40px', borderRadius: '12px',
                  background: 'rgba(235, 87, 56, 0.2)', color: 'var(--teal-300)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                }}>
                  <CreditCard size={20} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontWeight: 700, color: 'var(--white)', fontSize: '0.98rem' }}>Pay Online via Card</span>
                    <span style={{ fontWeight: 800, color: 'var(--teal-300)', fontSize: '0.95rem' }}>£{(event.ticketPrice * (rsvpHasGuest ? 2 : 1)).toFixed(2)}</span>
                  </div>
                  <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--slate-300)', lineHeight: 1.35 }}>
                    No extra booking fees. Paid securely to {community?.name || 'the organiser'} via Stripe with instant QR pass.
                  </p>
                </div>
              </button>

              {/* Option 2: Cash at Venue */}
              <button
                type="button"
                onClick={executeCashRsvp}
                disabled={checkoutState === 'processing'}
                className="interactive-press"
                style={{
                  width: '100%',
                  padding: '16px',
                  borderRadius: '16px',
                  background: 'rgba(245, 158, 11, 0.08)',
                  border: '1.5px solid rgba(245, 158, 11, 0.35)',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '14px',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{
                  width: '40px', height: '40px', borderRadius: '12px',
                  background: 'rgba(245, 158, 11, 0.2)', color: '#fbbf24',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                }}>
                  <Banknote size={20} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontWeight: 700, color: 'var(--white)', fontSize: '0.98rem' }}>Pay in Cash at Venue</span>
                    <span style={{ fontWeight: 800, color: '#fbbf24', fontSize: '0.95rem' }}>£{(event.ticketPrice * (rsvpHasGuest ? 2 : 1)).toFixed(2)}</span>
                  </div>
                  <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--slate-300)', lineHeight: 1.35 }}>
                    Reserve your spot right now. Please bring exact cash to the organiser upon arrival.
                  </p>
                </div>
              </button>
            </div>

            <div style={{ textAlign: 'center', fontSize: '0.76rem', color: 'var(--slate-400)' }}>
              Spot is reserved under your name upon selection.
            </div>
          </div>
        </div>
      )}

      {/* RSVP Success & WhatsApp Welcome Bridge Modal */}
      {showRsvpSuccessModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1100,
          background: 'rgba(18, 18, 18, 0.85)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
        }}>
          <div style={{
            width: '100%', maxWidth: '480px',
            background: 'var(--surface-card)',
            border: '1px solid rgba(242, 114, 87, 0.35)',
            borderRadius: '24px', padding: '24px',
            boxShadow: '0 20px 50px rgba(0,0,0,0.7), 0 0 40px rgba(235, 87, 56, 0.18)',
            position: 'relative', overflow: 'hidden'
          }}>
            {/* Ambient teal glow */}
            <div style={{
              position: 'absolute', top: '-60px', right: '-60px', width: '180px', height: '180px',
              borderRadius: '50%', background: 'radial-gradient(circle, rgba(235, 87, 56,0.3) 0%, transparent 70%)', pointerEvents: 'none'
            }} />

            {/* Success Badge */}
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <div style={{
                width: '64px', height: '64px', borderRadius: '50%',
                background: 'linear-gradient(135deg, #10b981 0%, #EB5738 100%)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 14px', color: '#090d16',
                boxShadow: '0 8px 24px rgba(16, 185, 129, 0.35)'
              }}>
                <CheckCircle2 size={36} strokeWidth={2.5} />
              </div>
              <h3 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--white)', margin: '0 0 6px 0', fontFamily: 'var(--font-heading)' }}>
                You're Going!
              </h3>
              <p style={{ color: 'var(--slate-300)', fontSize: '0.92rem', margin: 0, lineHeight: 1.4 }}>
                Your spot is confirmed for <strong style={{ color: 'var(--white)' }}>{event.title}</strong>
              </p>
            </div>

            {/* Event Summary */}
            <div style={{
              background: 'var(--surface-card)', border: '1px solid var(--hairline-border)',
              borderRadius: '16px', padding: '14px 16px', marginBottom: '20px',
              display: 'flex', flexDirection: 'column', gap: '8px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--slate-200)', fontSize: '0.88rem' }}>
                <Calendar size={16} color="var(--teal-400)" style={{ flexShrink: 0 }} />
                <span><strong>{event.date}</strong> at {event.time || '10:00'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--slate-200)', fontSize: '0.88rem' }}>
                <MapPin size={16} color="#ec4899" style={{ flexShrink: 0 }} />
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{canSeeSecretLocation ? cleanLocationName(event.location) : 'Tunbridge Wells (Exact pin secret)'}</span>
              </div>
              {canSeeSecretLocation ? (
                event.meetingPoint && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--slate-400)', paddingLeft: '26px' }}>
                    Meeting point: {event.meetingPoint}
                  </div>
                )
              ) : (
                <div style={{ fontSize: '0.75rem', color: '#fbbf24', paddingLeft: '26px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Lock size={11} /> Secret meeting point revealed upon approval
                </div>
              )}
            </div>

            {isAffiliateGroupTrip && trackedProviderUrl && (
              <a
                href={trackedProviderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="interactive-press"
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  width: '100%', padding: '12px 14px', borderRadius: '12px', marginBottom: '14px',
                  background: 'rgba(235, 87, 56,0.18)', border: '1px solid rgba(242, 114, 87,0.45)',
                  color: 'var(--teal-300)', fontWeight: 700, fontSize: '0.88rem', textDecoration: 'none'
                }}
              >
                Step 2: Book Your Ticket on {tripProvider} (~£{supplierEstimate}) <ExternalLink size={15} />
              </a>
            )}
            {/* Payment Summary Banner */}
            {event.ticketPrice > 0 && (
              <div style={{
                background: isCashAttendee ? 'rgba(245,158,11,0.1)' : 'rgba(235, 87, 56,0.1)',
                border: isCashAttendee ? '1px solid rgba(245,158,11,0.35)' : '1px solid rgba(235, 87, 56,0.35)',
                borderRadius: '14px', padding: '12px 14px', marginBottom: '16px',
                display: 'flex', alignItems: 'center', gap: '10px'
              }}>
                {isCashAttendee ? (
                  <>
                    <Banknote size={20} color="#fbbf24" style={{ flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#fbbf24' }}>
                        Cash Due at Door: £{event.ticketPrice.toFixed(2)}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--slate-300)', marginTop: '2px' }}>
                        Please bring exact cash to the organiser upon arrival. Your spot is reserved.
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={20} color="#F27257" style={{ flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#F27257' }}>
                        {isAffiliateGroupTrip ? `Host Pass Confirmed: £${event.ticketPrice.toFixed(2)}` : `Ticket Paid Online: £${event.ticketPrice.toFixed(2)}`}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--slate-300)', marginTop: '2px' }}>
                        {isAffiliateGroupTrip
                          ? `Now book your own ~£${supplierEstimate} ticket on ${tripProvider} once ${minTripGroup}+ group members join.`
                          : 'Your digital pass is ready. Show the QR code at check-in.'}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Auto-Invite WhatsApp Carpool & Trail Coordination */}
            {(() => {
              const resolvedWa = event?.whatsappGroup || (event?.description?.match(/\[WhatsApp: ([^\]]+)\]/)?.[1] || '') || community?.whatsapp_group || null;
              const waUrl = resolvedWa ? (resolvedWa.startsWith('http') ? resolvedWa : `https://${resolvedWa}`) : null;
              const carpoolOfferMsg = `🚗 Carpool Offer for ${event.title}!\n\nHey everyone, I just booked my ticket for ${event.title} (${event.date} at ${event.time}).\n\nI am driving and have spare seats in my car. If anyone needs a ride, let me know!`;
              const carpoolReqMsg = `🙋 Need a Lift for ${event.title}?\n\nHey everyone, I just got my ticket for ${event.title} (${event.date} at ${event.time}).\n\nIs anyone driving with a spare seat? Happy to chip in for fuel!`;

              return (
                <div style={{ marginBottom: '18px', background: 'rgba(37, 211, 102, 0.06)', border: '1px solid rgba(37, 211, 102, 0.25)', borderRadius: '16px', padding: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#4ade80', textTransform: 'uppercase', letterSpacing: '0.6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <MessageCircle size={14} /> Private WhatsApp & Carpool
                    </div>
                    <span style={{ fontSize: '0.68rem', padding: '2px 6px', borderRadius: '4px', background: 'rgba(37, 211, 102, 0.2)', color: '#86efac', fontWeight: 700 }}>
                      UNLOCKED
                    </span>
                  </div>

                  <p style={{ margin: '0 0 12px 0', fontSize: '0.82rem', color: 'var(--slate-300)', lineHeight: 1.4 }}>
                    Coordinate lifts, meet fellow attendees, and get live event updates before heading out.
                  </p>

                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="interactive-press"
                      style={{
                        width: '100%', padding: '12px 16px', borderRadius: '12px',
                        background: 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)',
                        color: '#FFFFFF', fontWeight: 700, fontSize: '0.92rem',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                        textDecoration: 'none', marginBottom: '10px',
                        boxShadow: '0 4px 16px rgba(37, 211, 102, 0.25)'
                      }}
                    >
                      <MessageCircle size={18} /> Join WhatsApp Carpool & Chat
                    </a>
                  )}

                  {(community?.allow_carpool !== false && community?.allowCarpool !== false && event?.allowCarpool !== false && event?.allow_carpool !== false && !event?.description?.includes('[Carpool: disabled]')) && (() => {
                    const eventCarpools = carpools?.[event.id] || [];
                    const myReservedLift = eventCarpools.find(c => (c.passengers || []).some(p => p.userId === user?.id));
                    const availableLifts = eventCarpools.filter(c => c.driverId !== user?.id && Number(c.seatsAvailable ?? Math.max(0, (c.seatsTotal || 0) - (c.passengers || []).length)) > 0);
                    const myOfferedLift = eventCarpools.find(c => c.driverId === user?.id);

                    const openCarpoolSection = (triggerOffer = false) => {
                      setShowRsvpSuccessModal(false);
                      setEventTab(isCrewEnabled ? 'crew' : 'chat');
                      if (triggerOffer) setOpenCarpoolOfferSignal(n => n + 1);
                      setTimeout(() => {
                        document.getElementById('carpool')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }, 140);
                    };

                    const handleQuickClaimSeat = async (lift) => {
                      setClaimingSeatId(lift.id);
                      try {
                        await reserveCarpoolSeat(event.id, lift.id);
                        toast.success('Seat Reserved!', `You are signed up with ${lift.driverName}. Tap Coordinate Pickup to arrange details.`);
                      } catch (err) {
                        toast.error('Could not reserve seat', err?.message || 'Please try again.');
                      } finally {
                        setClaimingSeatId(null);
                      }
                    };

                    if (myReservedLift) {
                      return (
                        <div style={{ background: 'rgba(235, 87, 56,0.12)', border: '1px solid rgba(242, 114, 87,0.35)', borderRadius: '12px', padding: '12px' }}>
                          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--teal-300)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Car size={15} /> Seat Reserved with {myReservedLift.driverName}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--slate-300)', marginBottom: '10px' }}>
                            Leaving {myReservedLift.time} from {myReservedLift.origin}
                          </div>
                          <a
                            href={`https://api.whatsapp.com/send?text=${encodeURIComponent(getCarpoolHandshakeMessage(myReservedLift, event))}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="interactive-press"
                            style={{
                              width: '100%', padding: '9px 12px', borderRadius: '10px',
                              background: '#25D366', color: '#ffffff', fontWeight: 700, fontSize: '0.8rem',
                              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                              textDecoration: 'none'
                            }}
                          >
                            <MessageCircle size={14} /> Coordinate Pickup on WhatsApp
                          </a>
                        </div>
                      );
                    }

                    if (availableLifts.length > 0) {
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--teal-300)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span>🚗 {availableLifts.length} {availableLifts.length === 1 ? 'Lift Already Offered' : 'Lifts Already Offered'}</span>
                            <button
                              type="button"
                              onClick={() => openCarpoolSection(true)}
                              style={{ background: 'none', border: 'none', color: 'var(--ink-muted)', fontSize: '0.72rem', textDecoration: 'underline', cursor: 'pointer', padding: 0 }}
                            >
                              Or offer yours
                            </button>
                          </div>

                          {availableLifts.slice(0, 3).map((lift) => {
                            const seatsLeft = Number(lift.seatsAvailable ?? Math.max(0, (lift.seatsTotal || 0) - (lift.passengers || []).length));
                            return (
                              <div key={lift.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', background: 'var(--surface-card)', border: '1px solid rgba(242, 114, 87,0.25)', borderRadius: '10px', padding: '9px 10px' }}>
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {lift.driverName} • {seatsLeft} {seatsLeft === 1 ? 'seat' : 'seats'} left
                                  </div>
                                  <div style={{ fontSize: '0.72rem', color: 'var(--slate-400)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    From {lift.origin} ({lift.time})
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={claimingSeatId === lift.id}
                                  onClick={() => handleQuickClaimSeat(lift)}
                                  className="interactive-press"
                                  style={{
                                    flexShrink: 0, padding: '7px 11px', borderRadius: '9px',
                                    background: 'linear-gradient(135deg, #10b981 0%, #EB5738 100%)',
                                    color: '#FFFFFF', fontWeight: 800, fontSize: '0.76rem',
                                    border: 'none', cursor: 'pointer'
                                  }}
                                >
                                  {claimingSeatId === lift.id ? 'Booking...' : '🙋 Claim Seat'}
                                </button>
                              </div>
                            );
                          })}

                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '2px' }}>
                            <button
                              type="button"
                              onClick={() => openCarpoolSection(false)}
                              style={{ background: 'none', border: 'none', color: 'var(--teal-300)', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                            >
                              View all lift details ↓
                            </button>
                            <a
                              href={`https://api.whatsapp.com/send?text=${encodeURIComponent(carpoolReqMsg)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: 'var(--slate-400)', fontSize: '0.72rem', textDecoration: 'underline' }}
                            >
                              None match? Ask on WhatsApp
                            </a>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {myOfferedLift && (
                          <div style={{ fontSize: '0.76rem', color: 'var(--teal-300)', fontWeight: 600, padding: '6px 10px', borderRadius: '8px', background: 'rgba(235, 87, 56,0.12)' }}>
                            🚗 Your lift from {myOfferedLift.origin} is live ({myOfferedLift.seatsAvailable} seats left)
                          </div>
                        )}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => openCarpoolSection(true)}
                            className="interactive-press"
                            style={{
                              padding: '9px 10px', borderRadius: '10px',
                              background: 'var(--surface-elevated)', border: '1px solid rgba(242, 114, 87,0.3)',
                              color: 'var(--teal-300)', fontSize: '0.78rem', fontWeight: 700,
                              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', cursor: 'pointer'
                            }}
                          >
                            🚗 Offer a Ride
                          </button>
                          <a
                            href={`https://api.whatsapp.com/send?text=${encodeURIComponent(carpoolReqMsg)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="interactive-press"
                            style={{
                              padding: '9px 10px', borderRadius: '10px',
                              background: 'rgba(255,255,255,0.05)', border: '1px solid var(--hairline-border-strong)',
                              color: 'var(--slate-200)', fontSize: '0.78rem', fontWeight: 600,
                              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
                              textDecoration: 'none'
                            }}
                          >
                            🙋 Need a Ride (WhatsApp)
                          </a>
                        </div>
                        <a
                          href={`https://api.whatsapp.com/send?text=${encodeURIComponent(carpoolOfferMsg)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: 'var(--slate-400)', fontSize: '0.72rem', textAlign: 'center', textDecoration: 'underline' }}
                        >
                          Or post spare seats straight to WhatsApp
                        </a>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}

            {/* High-Intent Push Reminder Opt-In (only if push isn't granted on this device yet) */}
            {typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted' && !pushOptedInLocally && (
              <div
                style={{
                  marginBottom: '16px',
                  padding: '12px 14px',
                  borderRadius: '14px',
                  background: 'rgba(235, 87, 56, 0.1)',
                  border: '1px solid rgba(235, 87, 56, 0.32)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  flexWrap: 'wrap',
                  textAlign: 'left',
                }}
              >
                <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#EB5738', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <Bell size={13} /> Don’t miss day-of updates
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--slate-300)', marginTop: '2px', lineHeight: 1.35 }}>
                    Get a 2h reminder, “We’re Here” pins, and any start-time delays.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      if (typeof subscribeToPushNotifications === 'function') {
                        await subscribeToPushNotifications();
                      }
                      setPushOptedInLocally(true);
                      toast.success('Event reminders enabled! 🔔', 'We’ll ping you 2h before and if the host drops a pin.');
                    } catch {
                      toast.info('Check browser notification settings', 'You can enable reminders anytime in Settings.');
                    }
                  }}
                  className="btn btn-primary interactive-press"
                  style={{ padding: '7px 12px', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 800, color: '#FFFFFF', flexShrink: 0 }}
                >
                  Turn On
                </button>
              </div>
            )}

            {/* Calendar Sync Options */}
            <div style={{ marginBottom: '20px' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--slate-400)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: '8px' }}>
                Add to Your Calendar
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  onClick={() => downloadIcs(event, community?.name)}
                  className="interactive-press"
                  style={{
                    padding: '10px', borderRadius: '12px',
                    background: 'rgba(255,255,255,0.05)', border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--white)', fontSize: '0.82rem', fontWeight: 600,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', cursor: 'pointer'
                  }}
                >
                  <Calendar size={15} color="var(--teal-400)" /> Apple / Outlook
                </button>
                <a
                  href={getGoogleCalendarEventUrl(event, community?.name)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="interactive-press"
                  style={{
                    padding: '10px', borderRadius: '12px',
                    background: 'rgba(255,255,255,0.05)', border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--white)', fontSize: '0.82rem', fontWeight: 600,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                    textDecoration: 'none'
                  }}
                >
                  <ExternalLink size={15} color="#3b82f6" /> Google Cal
                </a>
              </div>
            </div>

            {/* Smart Post-RSVP Add to Home Screen Prompt */}
            <InstallAppPromptCard compact />

            {/* Bottom Actions */}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={() => {
                  setShowRsvpSuccessModal(false);
                  setShowTicket({ ...event, isCashOnArrival: isCashAttendee, ticketType: isCashAttendee ? 'cash_on_arrival' : 'paid' });
                }}
                className="interactive-press"
                style={{
                  flex: 1, padding: '12px', borderRadius: '12px',
                  background: 'rgba(235, 87, 56,0.15)', border: '1px solid rgba(235, 87, 56,0.3)',
                  color: 'var(--teal-300)', fontSize: '0.9rem', fontWeight: 700,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                }}
              >
                <Ticket size={16} /> View Pass
              </button>
              <button
                onClick={() => setShowRsvpSuccessModal(false)}
                className="interactive-press"
                style={{
                  flex: 1, padding: '12px', borderRadius: '12px',
                  background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)',
                  color: 'var(--white)', fontSize: '0.9rem', fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ticket Modal */}
      {showTicket && (
        <DigitalTicket 
          event={showTicket} 
          community={communities.find(c => c.id === showTicket.communityId)}
          user={user}
          userName={user?.name || 'Community Member'} 
          onClose={() => setShowTicket(null)} 
        />
      )}

      {/* QR Scanner */}
      {showScanner && (
        <QRScanner 
          onScan={handleScan}
          onClose={() => setShowScanner(false)}
        />
      )}

      {/* Who's Going Attendee Modal (Lu.ma style) */}
      {showAttendeesModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 100000,
          background: 'rgba(18, 18, 18, 0.85)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
        }}>
          <div style={{
            width: '100%', maxWidth: '440px', maxHeight: '80vh',
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border-strong)',
            borderRadius: '24px', padding: '24px',
            boxShadow: '0 20px 50px rgba(0,0,0,0.7)',
            display: 'flex', flexDirection: 'column'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--white)', margin: 0 }}>
                  Who&apos;s Going
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--slate-400)', marginTop: '2px' }}>
                  {confirmedAttendees.length} {confirmedAttendees.length === 1 ? 'attendee' : 'attendees'} confirmed
                </div>
              </div>
              <button
                onClick={() => setShowAttendeesModal(false)}
                className="interactive-press"
                style={{ background: 'var(--surface-elevated)', border: 'none', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--slate-400)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '8px', paddingRight: '4px' }}>
              {confirmedAttendees
                .filter((att) => {
                  if (isLeader || att.userId === user?.id) return true;
                  const u = users.find((x) => x.id === att.userId);
                  if (u?.privacy_visibility === 'private') return false;
                  return true;
                })
                .map(att => {
                const u = users.find(x => x.id === att.userId);
                const isHost = u?.id === event.host_id || u?.id === event.hostId;
                const canSeePrivateAnswer = Boolean(isLeader || att.userId === user?.id);
                const avatar = resolveUserAvatar(u);
                return (
                  <div key={att.userId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <img src={avatar} alt={u?.name || 'Member'} style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', background: 'var(--surface-card)' }} />
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {u?.name || 'Community Member'}
                          {isHost && <span style={{ fontSize: '0.65rem', padding: '2px 6px', borderRadius: '6px', background: 'rgba(235, 87, 56,0.2)', color: 'var(--teal-300)', fontWeight: 700 }}>HOST</span>}
                          {att.guestName && (
                            <span style={{ fontSize: '0.7rem', padding: '2px 6px', borderRadius: '6px', background: 'rgba(56,189,248,0.2)', color: '#7dd3fc', fontWeight: 600 }}>
                              +1 {att.guestName}
                            </span>
                          )}
                        </div>
                        {canSeePrivateAnswer && att.answer && (
                          <div style={{ fontSize: '0.76rem', color: '#d97706', marginTop: '2px' }}>
                            &ldquo;{att.answer}&rdquo;
                          </div>
                        )}
                        {(() => {
                          const cleanBio = sanitizeUserBio(u?.bio);
                          return cleanBio && !(canSeePrivateAnswer && att.answer) ? (
                            <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', maxWidth: '240px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cleanBio}</div>
                          ) : null;
                        })()}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}


      {/* RSVP Options Modal (Guest Pass + Micro-Question) */}
      {showRsvpPromptModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 100000,
          background: 'rgba(18, 18, 18, 0.85)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
        }}>
          <div style={{
            width: '100%', maxWidth: '440px',
            background: 'var(--surface-card)',
            border: '1px solid rgba(242, 114, 87, 0.35)',
            borderRadius: '24px', padding: '24px',
            boxShadow: '0 20px 50px rgba(0,0,0,0.7)',
            position: 'relative'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--white)', margin: 0 }}>
                  {requiresHostApproval ? 'Request to Join' : 'Confirm Your Spot'}
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--slate-400)', marginTop: '2px' }}>
                  {event.title}
                </div>
              </div>
              <button
                onClick={() => setShowRsvpPromptModal(false)}
                className="interactive-press"
                style={{ background: 'var(--surface-elevated)', border: 'none', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--slate-400)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Transparent Price Summary for Paid Events */}
            {Number(event.ticketPrice) > 0 && (() => {
              const qty = rsvpHasGuest ? 2 : 1;
              const total = Number(event.ticketPrice) * qty;
              return (
                <div style={{ marginBottom: '16px', padding: '12px 14px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--white)' }}>
                      Total: £{total.toFixed(2)} {qty === 2 ? '(2 tickets — You + 1 Guest)' : ''} · No extra booking fees
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--slate-300)', marginTop: '2px' }}>
                      Paid directly to {community?.name || 'the organiser'} via Stripe
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Emergency Contact (ICE) — shown when enabled by event leader */}
            {requiresEmergencyContact && (
              <div style={{ marginBottom: '18px', background: 'rgba(235, 87, 56, 0.08)', border: '1px solid rgba(235, 87, 56, 0.32)', borderRadius: '14px', padding: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 800, color: 'var(--brand-accent)', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '4px' }}>
                  <HeartPulse size={15} /> Emergency Contact (Required)
                  <InfoExplainer explainerKey="member_emergency_contact" size={13} style={{ minWidth: '24px', minHeight: '24px' }} />
                </div>
                <p style={{ margin: '0 0 10px', fontSize: '0.75rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                  In case anything goes wrong on the day. Kept strictly private and visible only to the event leader.
                </p>
                {rsvpEmergencyError && (
                  <div role="alert" style={{ marginBottom: '8px', padding: '8px 10px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.14)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#ef4444', fontSize: '0.76rem', fontWeight: 600 }}>
                    {rsvpEmergencyError}
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <input
                    type="text"
                    autoComplete="off"
                    placeholder="Emergency contact full name *"
                    value={rsvpEmergencyName}
                    onChange={(e) => {
                      setRsvpEmergencyName(e.target.value);
                      if (rsvpEmergencyError) setRsvpEmergencyError('');
                    }}
                    style={{
                      width: '100%', padding: '10px 14px', borderRadius: '10px',
                      background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)', fontSize: '0.88rem', outline: 'none'
                    }}
                  />
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    placeholder="Emergency contact phone number *"
                    value={rsvpEmergencyPhone}
                    onChange={(e) => {
                      setRsvpEmergencyPhone(e.target.value);
                      if (rsvpEmergencyError) setRsvpEmergencyError('');
                    }}
                    style={{
                      width: '100%', padding: '10px 14px', borderRadius: '10px',
                      background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)', fontSize: '0.88rem', outline: 'none'
                    }}
                  />
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '0.75rem', color: 'var(--ink-secondary)', cursor: 'pointer', marginTop: '2px' }}>
                    <input
                      type="checkbox"
                      checked={rsvpSaveEmergencyToProfile}
                      onChange={(e) => setRsvpSaveEmergencyToProfile(e.target.checked)}
                      style={{ width: '15px', height: '15px', accentColor: 'var(--brand-accent)' }}
                    />
                    <span>Save to my profile to pre-fill future events</span>
                  </label>
                </div>
              </div>
            )}

            {/* Host Micro-Question */}
            {event.rsvpQuestion && (
              <div style={{ marginBottom: '18px', background: 'rgba(235, 87, 56,0.08)', border: '1px solid rgba(235, 87, 56,0.25)', borderRadius: '14px', padding: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 700, color: 'var(--teal-300)', textTransform: 'uppercase', marginBottom: '6px' }}>
                  <HelpCircle size={14} /> Host Question
                </div>
                <div style={{ fontSize: '0.9rem', color: 'var(--white)', fontWeight: 600, marginBottom: '8px' }}>
                  {event.rsvpQuestion}
                </div>
                <input
                  type="text"
                  placeholder="Your answer (e.g. Vegetarian, bringing puppy, beginner)..."
                  value={rsvpAnswer}
                  onChange={e => setRsvpAnswer(e.target.value)}
                  style={{
                    width: '100%', padding: '10px 14px', borderRadius: '10px',
                    background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--white)', fontSize: '0.88rem', outline: 'none'
                  }}
                />
              </div>
            )}

            {/* +1 Guest Pass (Controlled by leader slider) */}
            {(event?.allow_guests !== false && event?.allowGuests !== false && community?.allow_guests !== false && community?.allowGuests !== false) && (
              <div style={{ marginBottom: '20px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '14px', padding: '14px' }}>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', cursor: 'pointer' }}>
                  <div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Users size={16} color="var(--brand-accent)" /> Bring a friend (+1)
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '2px', lineHeight: 1.4 }}>
                      {Number(event?.ticketPrice ?? event?.ticket_price ?? 0) > 0
                        ? `Reserves 2 tickets total (£${(Number(event?.ticketPrice ?? event?.ticket_price ?? 0) * 2).toFixed(2).replace(/\.00$/, '')}) — your friend doesn't need an account.`
                        : "Reserve 1 extra spot for a friend so they don't need to create an account."}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={rsvpHasGuest}
                    onChange={e => setRsvpHasGuest(e.target.checked)}
                    style={{ width: '18px', height: '18px', accentColor: 'var(--brand-accent)', cursor: 'pointer', flexShrink: 0 }}
                  />
                </label>

                {rsvpHasGuest && (
                  <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="Friend's full or first name (shown on Roll Call)..."
                      value={rsvpGuestName}
                      onChange={e => setRsvpGuestName(e.target.value)}
                      style={{
                        width: '100%', padding: '10px 14px', borderRadius: '10px',
                        background: 'var(--surface-elevated)', border: '1px solid rgba(242, 114, 87,0.35)',
                        color: 'var(--ink-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box'
                      }}
                    />
                    <input
                      type="email"
                      placeholder="Friend's email (optional — sends them the meeting point)"
                      value={rsvpGuestEmail}
                      onChange={e => setRsvpGuestEmail(e.target.value)}
                      style={{
                        width: '100%', padding: '10px 14px', borderRadius: '10px',
                        background: 'var(--surface-elevated)', border: '1px solid rgba(242, 114, 87,0.35)',
                        color: 'var(--ink-primary)', fontSize: '0.88rem', outline: 'none', boxSizing: 'border-box'
                      }}
                    />
                    {hasCommunityModule(community, 'waiver') && (
                      <div style={{ fontSize: '0.73rem', color: '#d97706', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.28)', borderRadius: '9px', padding: '8px 10px', lineHeight: 1.4 }}>
                        Heads up: Your +1 guest hasn&apos;t signed the digital club waiver yet — please make sure they attend the host&apos;s safety briefing on arrival.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              onClick={() => handleRSVP({
                guestName: rsvpHasGuest ? rsvpGuestName.trim() : null,
                guestEmail: rsvpHasGuest ? rsvpGuestEmail.trim() : null,
                answer: rsvpAnswer.trim(),
                emergencyContactName: rsvpEmergencyName.trim() || null,
                emergencyContactPhone: rsvpEmergencyPhone.trim() || null,
                saveEmergencyToProfile: rsvpSaveEmergencyToProfile,
              })}
              className="interactive-press"
              style={{
                width: '100%', padding: '14px', borderRadius: '12px',
                background: 'linear-gradient(135deg, var(--brand-accent), var(--brand-accent-pressed))',
                color: '#FFFFFF', fontWeight: 700, fontSize: '0.98rem', border: 'none',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
              }}
            >
              <CheckCircle2 size={18} /> {requiresHostApproval ? 'Send Join Request ⏳' : Number(event.ticketPrice) > 0 ? `Continue to Payment (£${(Number(event.ticketPrice) * (rsvpHasGuest ? 2 : 1)).toFixed(2)})` : 'Confirm RSVP ✓'}
            </button>
          </div>
        </div>
      )}

      {/* Paid RSVP Cancel "Are You Sure?" Confirmation Modal */}
      {showCancelPaidConfirm && (
        <div
          onClick={() => setShowCancelPaidConfirm(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 100001,
            background: 'rgba(18, 18, 18, 0.82)', backdropFilter: 'blur(10px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: '420px',
              background: 'var(--surface-card)', border: '1px solid rgba(239, 68, 68, 0.35)',
              borderRadius: '20px', padding: '22px', boxShadow: '0 24px 60px rgba(0,0,0,0.6)'
            }}
          >
            <h3 style={{ margin: '0 0 8px', fontSize: '1.12rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
              Cancel your spot?
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: '0.85rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
              Cancelling releases your spot on the attendee list. Refunds for paid tickets are handled directly by <strong style={{ color: 'var(--ink-primary)' }}>{community?.name || 'the organiser'}</strong> — message the host if you need a refund.
            </p>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setShowCancelPaidConfirm(false)}
                className="btn btn-outline interactive-press"
                style={{ padding: '9px 14px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 600 }}
              >
                Keep My Spot
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowCancelPaidConfirm(false);
                  await handleRSVP({ confirmedPaidCancel: true });
                }}
                className="btn btn-danger interactive-press"
                style={{ padding: '9px 16px', borderRadius: '10px', fontSize: '0.84rem', fontWeight: 700 }}
              >
                Yes, Cancel Spot
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Photo / Video Modal with Prev / Next Navigation */}
      {activePhotoModal && (() => {
        const galleryList = Array.isArray(event?.galleryImages) ? event.galleryImages : [];
        const currentIdx = galleryList.indexOf(activePhotoModal);
        const hasPrev = currentIdx > 0;
        const hasNext = currentIdx >= 0 && currentIdx < galleryList.length - 1;
        const isActiveVideo = isVideoMediaUrl(activePhotoModal);
        return (
        <div
          onClick={() => setActivePhotoModal(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 100001,
            background: 'rgba(0,0,0,0.95)', backdropFilter: 'blur(20px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
          }}
        >
          <div onClick={e => e.stopPropagation()} style={{ maxWidth: '90vw', maxHeight: '90vh', position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            {isActiveVideo ? (
              <video
                key={activePhotoModal}
                src={activePhotoModal}
                controls
                autoPlay
                playsInline
                style={{ maxWidth: '100%', maxHeight: '78vh', borderRadius: '16px', background: '#000000' }}
              />
            ) : (
              <img src={activePhotoModal} alt="Event memory" style={{ maxWidth: '100%', maxHeight: '78vh', objectFit: 'contain', borderRadius: '16px' }} />
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '14px', flexWrap: 'wrap', justifyContent: 'center' }}>
              {galleryList.length > 1 && (
                <>
                  <button
                    type="button"
                    disabled={!hasPrev}
                    onClick={() => hasPrev && setActivePhotoModal(galleryList[currentIdx - 1])}
                    aria-label="Previous memory"
                    style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'rgba(255,255,255,0.16)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.25)', opacity: hasPrev ? 1 : 0.35, cursor: hasPrev ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'rgba(255,255,255,0.8)' }}>
                    {currentIdx + 1} / {galleryList.length}
                  </span>
                  <button
                    type="button"
                    disabled={!hasNext}
                    onClick={() => hasNext && setActivePhotoModal(galleryList[currentIdx + 1])}
                    aria-label="Next memory"
                    style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'rgba(255,255,255,0.16)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.25)', opacity: hasNext ? 1 : 0.35, cursor: hasNext ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <ChevronRight size={18} />
                  </button>
                </>
              )}
              <a
                href={activePhotoModal}
                download={isActiveVideo ? 'event-memory.mp4' : 'event-memory.jpg'}
                target="_blank"
                rel="noreferrer"
                className="interactive-press"
                style={{ padding: '8px 16px', borderRadius: '99px', background: 'var(--teal-500)', color: '#FFFFFF', fontWeight: 700, fontSize: '0.85rem', textDecoration: 'none' }}
              >
                {isActiveVideo ? 'Download Video' : 'Download Photo'}
              </a>
              <button
                onClick={() => setActivePhotoModal(null)}
                style={{ padding: '8px 16px', borderRadius: '99px', background: 'rgba(255,255,255,0.16)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.25)', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      <PostMeetupReviewModal
        isOpen={showPostMeetupReviewModal}
        onClose={() => {
          setShowPostMeetupReviewModal(false);
          handledPromptRef.current = '';
        }}
        event={event}
        community={community}
        events={events}
        nextCommunityEvent={nextCommunityEvent}
        hasExistingReview={hasReviewedCommunity}
        canAccessEventPhotos={canAccessEventPhotos}
        onUploadMedia={canAccessEventPhotos ? () => photoInputRef.current?.click() : undefined}
        onSeeWhoYouMet={() => {
          const el = typeof document !== 'undefined' ? document.getElementById('afterglow') : null;
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
      />

      
      {showGuestRsvpModal && (
        <GuestRsvpModal
          event={event}
          community={community}
          walkInMode={isWalkInQrVisit}
          aiPrefill={aiRsvpPrefill}
          isOpen={showGuestRsvpModal}
          onClose={() => setShowGuestRsvpModal(false)}
        />
      )}

      {showRollCallModal && (
        <RollCallModal
          event={event}
          onClose={() => setShowRollCallModal(false)}
        />
      )}

      {/* Fullscreen High-Contrast Leader Check-In / Walk-In QR Card */}
      {showLeaderFullscreenQR && event && (
        <div
          onClick={() => setShowLeaderFullscreenQR(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1200,
            background: '#FFFFFF',
            color: '#111111',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            textAlign: 'center',
          }}
        >
          <button
            type="button"
            onClick={() => setShowLeaderFullscreenQR(false)}
            aria-label="Close Check-In QR"
            style={{
              position: 'absolute',
              top: '20px',
              right: '20px',
              width: '44px',
              height: '44px',
              borderRadius: '50%',
              background: '#F1F5F9',
              border: '1px solid #CBD5E1',
              color: '#0F172A',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={22} />
          </button>

          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '380px',
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '16px',
            }}
          >
            <div style={{ fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#EB5738' }}>
              Scan to Check In or Join
            </div>
            <h2 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 900, color: '#0F172A', lineHeight: 1.2 }}>
              {event.title}
            </h2>
            {leaderQrDataUrl ? (
              <img
                src={leaderQrDataUrl}
                alt="Event Check-In QR Code"
                style={{
                  width: '270px',
                  height: '270px',
                  borderRadius: '18px',
                  border: '2px solid #E2E8F0',
                  padding: '8px',
                  background: '#FFFFFF',
                }}
              />
            ) : (
              <div style={{ width: '270px', height: '270px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748B', fontWeight: 700 }}>
                Generating QR…
              </div>
            )}
            <div
              style={{
                width: '100%',
                padding: '14px 18px',
                borderRadius: '16px',
                background: '#F8FAFC',
                border: '1.5px solid #E2E8F0',
              }}
            >
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Or enter 4-Digit Check-In PIN
              </div>
              <div style={{ fontSize: '2.2rem', fontWeight: 900, letterSpacing: '0.28em', color: '#0F172A', marginTop: '4px' }}>
                {getEventCheckInCode(event)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowLeaderFullscreenQR(false)}
              style={{
                marginTop: '4px',
                padding: '12px 28px',
                borderRadius: '999px',
                background: '#0F172A',
                color: '#FFFFFF',
                border: 'none',
                fontWeight: 800,
                fontSize: '0.9rem',
                cursor: 'pointer',
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {showShareModal && (
        <ShareModal 
          isOpen={showShareModal} 
          onClose={() => setShowShareModal(false)} 
          title={event?.title || 'Community Event'} 
          text={eventShareText}
          url={eventShareUrl}
        />
      )}

      {/* Zero-Cost Multi-Format Story & Flyer Studio */}
      {showFlyerModal && event && (
        <EventFlyerGenerator
          event={event}
          community={community}
          onClose={() => setShowFlyerModal(false)}
        />
      )}

      {/* In-App Stripe Embedded Checkout */}
      {embeddedCheckout && (
        <StripeEmbeddedCheckoutModal
          isOpen={true}
          clientSecret={embeddedCheckout.clientSecret}
          stripeAccount={embeddedCheckout.stripeAccount}
          sessionId={embeddedCheckout.sessionId}
          returnUrl={embeddedCheckout.returnUrl}
          title={embeddedCheckout.title}
          subtitle="Pay securely with Card, Apple Pay, or Google Pay inside More Community"
          onClose={() => setEmbeddedCheckout(null)}
        />
      )}

      <ConfirmDialog {...confirmDialogProps} />
    </div>
  );
}
