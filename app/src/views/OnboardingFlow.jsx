import { useState, useRef, useMemo, useEffect } from 'react';
import { ArrowRight, Camera, Check, Users, CalendarBlank as Calendar, ChatCircle as MessageCircle, Eye, TextT as Type, Moon, Sun, Monitor, Pulse as Activity, Heart, X as XIcon, MapPin, Sparkle as Sparkles } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { useAppContext } from '../context/AppContext';
import { supabase } from '../lib/supabaseClient';
import { useToast } from '../components/Toast';
import { resolveUserAvatar, isPlaceholderAvatar } from '../lib/avatar';
import { isCommunityPubliclyListed, getCommunityVisibility } from '../lib/communityVisibility';
import { isCommunityEligibleForUser, isEventEligibleForUser } from '../lib/audienceFilter';
import { isEventUpcoming, parseEventDateTime } from '../lib/calendar';
import { cleanLocationName, resolveLocationStringCoords, resolveEntityCoords, haversineMiles } from '../lib/location';

const INTEREST_PILLS = [
  '🏃 Fitness', '🚶 Walking', '🐕 Dog Walking', '🧘 Wellness', '⛰️ Outdoors',
  '🤝 Volunteering', '🎨 Creative', '💼 Professional', '🎵 Music',
  '📚 Book Club', '🍳 Cooking', '🌱 Gardening', '👶 Parenting',
  '🎓 Learning', '🎮 Gaming', '🎭 Theatre & Arts', '🎸 Gigs & Live Music',
  '🍸 Singles & Social', '🧩 Quizzing'
];

const STEP_BANNERS = {
  interests: {
    src: '/images/covers/16-bewl-water-16x9.webp',
    alt: 'More Community walking group together outdoors at Bewl Water',
    objectPosition: 'center 42%',
  },
  profile: {
    src: '/images/covers/02-body4life-16x9.webp',
    alt: 'Local members enjoying an outdoor group session in the park',
    objectPosition: 'center 22%',
  },
};

// Clean text: strip emojis, punctuation, symbols, trim, lowercase
const cleanText = (str) => {
  if (!str) return '';
  return String(str)
    .replace(/[\p{Emoji}\p{Symbol}\p{Punctuation}]/gu, '')
    .toLowerCase()
    .trim();
};

const INTEREST_SYNONYMS = {
  fitness: ['fitness', 'gym', 'sports', 'running', 'exercise', 'workout', 'training', 'athletics', 'pilates', 'yoga'],
  walking: ['walking', 'hiking', 'walk', 'rambling', 'steps', 'outdoors', 'trails', 'nature'],
  dogwalking: ['dog', 'dogs', 'puppy', 'puppies', 'pet', 'pets', 'canine', 'dog walking', 'dog walker', 'hound'],
  wellness: ['wellness', 'wellbeing', 'health', 'mental health', 'mindfulness', 'meditation', 'breathing', 'breathwork', 'chill', 'relax', 'peer support'],
  outdoors: ['outdoors', 'outdoor', 'adventure', 'walking', 'hiking', 'nature', 'camping', 'wild'],
  volunteering: ['volunteering', 'volunteer', 'charity', 'community', 'support', 'giving back', 'peer support', 'help'],
  creative: ['creative', 'art', 'arts', 'crafts', 'painting', 'drawing', 'photography', 'design', 'making'],
  professional: ['professional', 'business', 'networking', 'career', 'entrepreneur', 'tech', 'work', 'leadership'],
  music: ['music', 'gigs', 'concerts', 'singing', 'choir', 'bands', 'acoustic', 'live music', 'festival'],
  bookclub: ['book', 'books', 'reading', 'literature', 'learning', 'discussion'],
  cooking: ['cooking', 'food', 'baking', 'culinary', 'dinner', 'chef'],
  gardening: ['gardening', 'garden', 'plants', 'allotment', 'nature', 'growing', 'green'],
  parenting: ['parenting', 'parents', 'mum', 'mums', 'dad', 'dads', 'baby', 'toddler', 'kids', 'family'],
  learning: ['learning', 'education', 'skills', 'workshop', 'study', 'talks', 'growth'],
  gaming: ['gaming', 'games', 'board games', 'video games', 'rpg', 'esports'],
  theatrearts: ['theatre', 'theater', 'arts', 'drama', 'acting', 'plays', 'culture'],
  gigslivemusic: ['gigs', 'live music', 'music', 'concerts', 'shows'],
  singlessocial: ['singles', 'social', 'meetup', 'drinks', 'chill vibes', 'chat', 'mingle', 'community'],
  quizzing: ['quizzing', 'quiz', 'trivia', 'pub quiz', 'games']
};

const calculateMatchScore = (community, selectedInterests) => {
  if (!community || !selectedInterests || selectedInterests.length === 0) return 0;
  
  const commTagsClean = (community.tags || []).map(cleanText).filter(Boolean);
  const commNameClean = cleanText(community.name);
  const commDescClean = cleanText(community.description);
  
  let score = 0;
  
  for (const rawInterest of selectedInterests) {
    const interestClean = cleanText(rawInterest);
    if (!interestClean) continue;
    
    // Direct match against tags
    for (const tagClean of commTagsClean) {
      if (tagClean === interestClean) {
        score += 3;
      } else if (tagClean.includes(interestClean) || interestClean.includes(tagClean)) {
        score += 2;
      }
    }
    
    // Direct match against name or description
    if (commNameClean.includes(interestClean)) score += 2;
    if (commDescClean.includes(interestClean)) score += 1;
    
    // Synonym matching
    const synonymKey = Object.keys(INTEREST_SYNONYMS).find(k => interestClean.includes(k) || k.includes(interestClean));
    if (synonymKey) {
      const relatedWords = INTEREST_SYNONYMS[synonymKey];
      for (const word of relatedWords) {
        for (const tagClean of commTagsClean) {
          if (tagClean.includes(word) || word.includes(tagClean)) {
            score += 1.5;
          }
        }
        if (commDescClean.includes(word)) {
          score += 0.5;
        }
      }
    }
  }
  
  return score;
};

export default function OnboardingFlow({ onComplete }) {
  const { authUser, signOut } = useAuth();
  const { user, updateUser, uploadImage, communities, events = [], joinCommunity, rsvpToEvent, theme, setTheme, highContrast, setHighContrast, largeText, setLargeText, reduceMotion, setReduceMotion, detectDeviceLocation, isLocatingDevice } = useAppContext();
  const [step, setStep] = useState(0);
  const [rsvpedFirstEventId, setRsvpedFirstEventId] = useState(null);
  const [isRsvpingFirst, setIsRsvpingFirst] = useState(false);
  const [gender, setGender] = useState(user?.gender || '');
  const [name, setName] = useState(() => {
    const candidate = user?.name || authUser?.user_metadata?.full_name || authUser?.user_metadata?.name || '';
    return candidate && candidate !== 'New User' && !candidate.includes('@') ? candidate : '';
  });
  const [bio, setBio] = useState('');
  const [dob, setDob] = useState('');
  const [location, setLocation] = useState('');
  const [detectedCoords, setDetectedCoords] = useState(null);
  const [interests, setInterests] = useState([]);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [avatarFile, setAvatarFile] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const fileInputRef = useRef(null);
  const hasHydratedNameRef = useRef(Boolean(name));

  // Pre-fill display name once Google / Supabase user hydrates if the user hasn't typed yet
  useEffect(() => {
    if (hasHydratedNameRef.current) return;
    const candidate = user?.name || authUser?.user_metadata?.full_name || authUser?.user_metadata?.name || '';
    if (candidate && candidate !== 'New User' && !candidate.includes('@')) {
      setName(candidate);
      hasHydratedNameRef.current = true;
    }
  }, [user?.name, authUser?.user_metadata?.full_name, authUser?.user_metadata?.name]);

  const existingAvatarUrl =
    (user?.avatar && !isPlaceholderAvatar(user.avatar) ? user.avatar : '') ||
    authUser?.user_metadata?.avatar_url ||
    authUser?.user_metadata?.picture ||
    '';

  // Swipe state for community matching
  const [swipeIndex, setSwipeIndex] = useState(0);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [swipedLiked, setSwipedLiked] = useState([]);
  const [swipedPassed, setSwipedPassed] = useState([]);
  const [swipeLeaveDir, setSwipeLeaveDir] = useState(null);

  const isLightTheme =
    theme === 'light' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: light)').matches);

  const formatMeetupDate = (dateStr, timeStr) => {
    const dt = parseEventDateTime(dateStr, timeStr);
    if (dt && !Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    }
    return dateStr || 'Upcoming';
  };

  // Resolve user's entered town or GPS coords for proximity-ranked onboarding matches
  const onboardingUserCoords = useMemo(() => {
    if (detectedCoords?.lat != null && detectedCoords?.lng != null) return detectedCoords;
    const raw = cleanLocationName(location || '');
    if (!raw) return null;
    const hit = resolveLocationStringCoords(raw);
    return hit ? { lat: hit.lat, lng: hit.lng } : null;
  }, [detectedCoords, location]);

  // Filter communities by selected interests AND proximity to the member's UK town
  const matchingCommunities = useMemo(() => {
    if (!communities || communities.length === 0) return [];

    // Filter candidate communities using universal audience eligibility
    const onboardingProfile = { gender, interests, dob };
    const candidates = communities.filter(c => {
      if (getCommunityVisibility(c) !== 'public' || c.id === 'more-leaders-network' || !isCommunityPubliclyListed(c)) return false;
      return isCommunityEligibleForUser(c, onboardingProfile);
    });

    if (candidates.length === 0) return [];

    const townLower = cleanLocationName(location || '').toLowerCase();

    // Score and rank communities by location proximity + interest relevance
    const scored = candidates.map(c => {
      let score = calculateMatchScore(c, interests);
      if (onboardingUserCoords) {
        const cCoords = resolveEntityCoords(c);
        if (cCoords) {
          const miles = haversineMiles(onboardingUserCoords.lat, onboardingUserCoords.lng, cCoords.lat, cCoords.lng);
          if (miles <= 15) score += 10;
          else if (miles <= 30) score += 6;
          else if (miles <= 60) score += 2;
        }
      } else if (townLower && `${c.location_name || ''} ${c.name || ''}`.toLowerCase().includes(townLower)) {
        score += 8;
      }
      return { community: c, score };
    });

    // Sort descending by score, keeping local + high matches first
    scored.sort((a, b) => b.score - a.score);

    return scored.map(item => item.community).slice(0, 10);
  }, [communities, interests, gender, dob, onboardingUserCoords, location]);

  // Pick a real upcoming meetup for the final Welcome step (prioritizing liked & local communities)
  const firstMeetupPick = useMemo(() => {
    const onboardingProfile = { gender, interests, dob };
    const eligiblePublicEvents = (events || []).filter((ev) => {
      if (!ev?.id || ev.status === 'cancelled' || ev.status === 'proposed') return false;
      if (!isEventUpcoming(ev)) return false;
      if (Number(ev.ticketPrice ?? ev.ticket_price ?? 0) > 0) return false;
      const comm = (communities || []).find((c) => c.id === ev.communityId);
      if (!comm || getCommunityVisibility(comm) !== 'public' || !isCommunityPubliclyListed(comm)) return false;
      return isEventEligibleForUser(ev, comm, onboardingProfile);
    });
    if (eligiblePublicEvents.length === 0) return null;

    const likedSet = new Set(swipedLiked || []);
    return [...eligiblePublicEvents].sort((a, b) => {
      const aLiked = likedSet.has(a.communityId) ? 0 : 1;
      const bLiked = likedSet.has(b.communityId) ? 0 : 1;
      if (aLiked !== bLiked) return aLiked - bLiked;
      if (onboardingUserCoords) {
        const aComm = (communities || []).find((c) => c.id === a.communityId);
        const bComm = (communities || []).find((c) => c.id === b.communityId);
        const aCoords = resolveEntityCoords(a, aComm);
        const bCoords = resolveEntityCoords(b, bComm);
        const aNear = aCoords ? haversineMiles(onboardingUserCoords.lat, onboardingUserCoords.lng, aCoords.lat, aCoords.lng) <= 25 : false;
        const bNear = bCoords ? haversineMiles(onboardingUserCoords.lat, onboardingUserCoords.lng, bCoords.lat, bCoords.lng) <= 25 : false;
        if (aNear !== bNear) return aNear ? -1 : 1;
      }
      return (parseEventDateTime(a.date, a.time)?.getTime() || 0) - (parseEventDateTime(b.date, b.time)?.getTime() || 0);
    })[0] || null;
  }, [events, communities, swipedLiked, gender, interests, dob, onboardingUserCoords]);

  const currentSwipeCommunity = matchingCommunities[swipeIndex];

  // Reset swipeIndex if the community deck changes
  const prevDeckSignatureRef = useRef('');
  useEffect(() => {
    const signature = matchingCommunities.map(c => c.id).join(',');
    if (prevDeckSignatureRef.current && prevDeckSignatureRef.current !== signature) {
      setSwipeIndex(0);
      setSwipedLiked([]);
      setSwipedPassed([]);
    }
    prevDeckSignatureRef.current = signature;
  }, [matchingCommunities]);

  const handlePointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    setIsDragging(true);
    setDragStartX(e.clientX);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (_) {}
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    setSwipeOffset(e.clientX - dragStartX);
  };

  const handlePointerUp = (e) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      if (e.currentTarget?.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch (_) {}

    if (swipeOffset > 75) {
      doSwipe('right');
    } else if (swipeOffset < -75) {
      doSwipe('left');
    } else {
      setSwipeOffset(0);
    }
  };

  const handlePointerCancel = (e) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      if (e.currentTarget?.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch (_) {}
    setSwipeOffset(0);
  };

  const doSwipe = (direction) => {
    const c = currentSwipeCommunity;
    if (!c) return;
    setSwipeLeaveDir(direction);
    setSwipeOffset(direction === 'right' ? 600 : -600);
    setTimeout(() => {
      if (direction === 'right') {
        setSwipedLiked(prev => (prev.some(item => item.id === c.id) ? prev : [...prev, c]));
      } else if (direction === 'left') {
        setSwipedPassed(prev => (prev.some(item => item.id === c.id) ? prev : [...prev, c]));
      }
      setSwipeIndex(prev => prev + 1);
      setSwipeOffset(0);
      setSwipeLeaveDir(null);
    }, 240);
  };

  // Build affinityProfile from swipe data
  const buildAffinityProfile = () => {
    const tagScores = {};
    swipedLiked.forEach(c => {
      (c.tags || []).forEach(tag => {
        const key = cleanText(tag);
        if (key) {
          tagScores[key] = (tagScores[key] || 0) + 1;
        }
      });
    });
    swipedPassed.forEach(c => {
      (c.tags || []).forEach(tag => {
        const key = cleanText(tag);
        if (key) {
          tagScores[key] = (tagScores[key] || 0) - 0.5;
        }
      });
    });
    return {
      tagScores,
      likedCommunityIds: swipedLiked.map(c => c.id),
      passedCommunityIds: swipedPassed.map(c => c.id)
    };
  };

  const toggleInterest = (interest) => {
    setInterests(prev =>
      prev.includes(interest)
        ? prev.filter(i => i !== interest)
        : [...prev, interest]
    );
  };

  const handleAvatarSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setAvatarFile(file);
    const reader = new FileReader();
    reader.onloadend = () => setAvatarPreview(reader.result);
    reader.readAsDataURL(file);
  };

  const handleFinish = async () => {
    if (!name.trim()) return;
    setIsSubmitting(true);

    try {
      let avatarUrl;
      if (avatarFile) {
        try {
          avatarUrl = await uploadImage(avatarFile, 'avatars');
        } catch (err) {
          console.error("Avatar upload failed:", err);
          toast.error("Avatar Upload Failed", "Could not upload image, using default");
        }
      }

      const updates = {
        name: name.trim(),
        gender: gender,
        bio: bio.trim(),
        dob: dob,
        location: location.trim(),
        interests: interests,
        affinityProfile: buildAffinityProfile(),
        avatar: avatarUrl || (user?.avatar && !isPlaceholderAvatar(user.avatar) ? user.avatar : ''),
        onboarded: true,
      };

      await updateUser(authUser.id, updates);

      // Fire-and-forget Day-0 Welcome Email (server-side idempotent via welcome_email_sent_at)
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.access_token) {
          fetch('/api/email/welcome', {
            method: 'POST',
            headers: { Authorization: `Bearer ${session.access_token}` },
          }).catch(() => {});
        }
      }).catch(() => {});

      // Auto-join communities user swiped right on during swipe matching
      if (swipedLiked && swipedLiked.length > 0) {
        for (const comm of swipedLiked) {
          try {
            await joinCommunity(comm.id);
          } catch (e) {
            console.error("Auto-joining community failed:", e);
          }
        }
      }

      toast.success('Welcome!', 'Your profile has been created');
      onComplete?.();
    } catch (err) {
      console.error('Failed to finish onboarding:', err);
      toast.error("Onboarding Failed", "Please try again later");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      if (typeof window !== 'undefined') window.location.href = '/login';
    } catch (e) {
      console.error('Sign out failed:', e);
    }
  };

  const steps = [
    // Step 0: Interests
    <div key="interests" className="page-wrapper" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Real community photo strip */}
      <div style={{ borderRadius: '16px', overflow: 'hidden', height: '132px', marginBottom: '8px', position: 'relative', background: 'var(--surface-elevated)' }}>
        <img
          src={STEP_BANNERS.interests.src}
          alt={STEP_BANNERS.interests.alt}
          style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: STEP_BANNERS.interests.objectPosition, display: 'block' }}
        />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(18,18,18,0.08) 0%, rgba(18,18,18,0.82) 100%)' }}></div>
        <div style={{ position: 'absolute', bottom: '12px', left: '16px', fontSize: '0.82rem', color: '#F79984', fontWeight: 700, textShadow: '0 1px 6px rgba(0,0,0,0.6)' }}>We&apos;ll match you to the right groups ✨</div>
      </div>

      <div style={{ textAlign: 'center' }}>
        <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.6rem', margin: '0 0 8px 0' }}>How do you identify?</h2>
        <p style={{ color: 'var(--slate-400)', fontSize: '0.9rem', margin: '0 0 16px 0' }}>This helps us tailor your experience</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center', marginBottom: '32px' }}>
          {['Female', 'Male', 'Non-binary', 'Prefer not to say'].map(g => (
            <button
              key={g}
              onClick={() => setGender(g)}
              className="interactive-press"
              style={{
                padding: '8px 16px',
                borderRadius: '12px',
                border: gender === g ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                background: gender === g ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
                color: gender === g ? 'var(--teal-300)' : 'var(--ink-secondary)',
                fontSize: '0.85rem',
                cursor: 'pointer'
              }}
            >
              {g}
            </button>
          ))}
        </div>

        <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.6rem', margin: '0 0 8px 0' }}>What are you into?</h2>
        <p style={{ color: 'var(--slate-400)', fontSize: '0.9rem', margin: 0 }}>Pick a few interests to personalise your feed</p>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center' }}>
        {INTEREST_PILLS.map(interest => {
          const selected = interests.includes(interest);
          return (
            <button
              key={interest}
              onClick={() => toggleInterest(interest)}
              className="interactive-press"
              style={{
                padding: '10px 18px',
                borderRadius: '999px',
                border: selected ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                background: selected ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
                color: selected ? 'var(--teal-300)' : 'var(--ink-secondary)',
                fontWeight: selected ? 600 : 400,
                fontSize: '0.9rem',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
            >
              {interest}
              {selected && <Check size={14} style={{ marginLeft: '6px', verticalAlign: 'middle' }} />}
            </button>
          );
        })}
      </div>

      <p style={{ textAlign: 'center', color: 'var(--slate-500)', fontSize: '0.8rem' }}>
        {interests.length === 0 ? 'Select at least one' : `${interests.length} selected`}
      </p>
    </div>,

    // Step 1: Community Swipe Matching
    <div key="swipe" className="page-wrapper" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ textAlign: 'center' }}>
        <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.6rem', margin: '0 0 6px 0' }}>Communities for you</h2>
        <p style={{ color: 'var(--slate-400)', fontSize: '0.9rem', margin: '0 0 4px 0' }}>Swipe right to join communities you like, swipe left to pass.</p>
        <p style={{ color: 'var(--slate-500)', fontSize: '0.8rem', margin: 0, fontStyle: 'italic' }}>Like Tinder, but for community! 💚</p>
      </div>

      <div style={{ position: 'relative', width: '100%', height: '390px', display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}>
        {currentSwipeCommunity ? (
          <>
            {/* Background card preview (next in deck) */}
            {matchingCommunities[swipeIndex + 1] && (
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  width: '92%',
                  maxWidth: '380px',
                  height: '315px',
                  borderRadius: '20px',
                  overflow: 'hidden',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  transform: `scale(${0.94 + Math.min(0.06, Math.abs(swipeOffset) / 1200)}) translateY(10px)`,
                  opacity: 0.45 + Math.min(0.35, Math.abs(swipeOffset) / 600),
                  transition: isDragging ? 'none' : 'transform 0.25s ease, opacity 0.25s ease',
                  pointerEvents: 'none',
                  zIndex: 5,
                }}
              >
                <div
                  style={{
                    height: '55%',
                    backgroundImage: `url(${matchingCommunities[swipeIndex + 1].image || 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=400'})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    filter: 'brightness(0.6)',
                  }}
                />
              </div>
            )}

            {/* Active draggable card */}
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              style={{
                position: 'absolute',
                top: 0,
                width: '92%',
                maxWidth: '380px',
                height: '315px',
                borderRadius: '20px',
                overflow: 'hidden',
                background: 'var(--slate-900)',
                border: '1px solid var(--hairline-border-strong)',
                boxShadow: '0 12px 36px rgba(0,0,0,0.45)',
                transform: `translateX(${swipeOffset}px) rotate(${swipeOffset * 0.04}deg)`,
                opacity: swipeLeaveDir ? 0 : 1,
                transition: isDragging ? 'none' : 'transform 0.25s ease-out, opacity 0.25s ease-out',
                cursor: isDragging ? 'grabbing' : 'grab',
                userSelect: 'none',
                touchAction: 'none',
                willChange: 'transform',
                zIndex: 10,
              }}
            >
              {/* Image banner */}
              <div
                style={{
                  height: '55%',
                  backgroundImage: `url(${currentSwipeCommunity.image || 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=400'})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  position: 'relative',
                }}
              >
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, transparent 30%, rgba(27, 27, 27,0.95))' }} />

                {/* LIKE indicator */}
                <div
                  style={{
                    position: 'absolute',
                    top: '16px',
                    left: '16px',
                    padding: '6px 16px',
                    border: '3px solid #22c55e',
                    borderRadius: '8px',
                    color: '#22c55e',
                    fontWeight: 800,
                    fontSize: '1.25rem',
                    transform: 'rotate(-12deg)',
                    opacity: swipeOffset > 25 ? Math.min(1, (swipeOffset - 25) / 50) : 0,
                    transition: isDragging ? 'none' : 'opacity 0.15s ease',
                    pointerEvents: 'none',
                    zIndex: 20,
                  }}
                >
                  LIKE
                </div>

                {/* PASS indicator */}
                <div
                  style={{
                    position: 'absolute',
                    top: '16px',
                    right: '16px',
                    padding: '6px 16px',
                    border: '3px solid #ef4444',
                    borderRadius: '8px',
                    color: '#ef4444',
                    fontWeight: 800,
                    fontSize: '1.25rem',
                    transform: 'rotate(12deg)',
                    opacity: swipeOffset < -25 ? Math.min(1, (-swipeOffset - 25) / 50) : 0,
                    transition: isDragging ? 'none' : 'opacity 0.15s ease',
                    pointerEvents: 'none',
                    zIndex: 20,
                  }}
                >
                  PASS
                </div>

                <div style={{ position: 'absolute', bottom: '12px', left: '16px', right: '16px' }}>
                  <div style={{ fontWeight: 800, fontSize: '1.25rem', color: 'var(--white)', lineHeight: 1.2 }}>
                    {currentSwipeCommunity.name}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--slate-300)', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                    <MapPin size={12} /> {currentSwipeCommunity.location || 'Local community'}
                  </div>
                </div>
              </div>

              {/* Community info */}
              <div style={{ padding: '12px 16px', height: '45%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <p
                  style={{
                    color: 'var(--slate-300)',
                    fontSize: '0.85rem',
                    lineHeight: 1.45,
                    margin: 0,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {currentSwipeCommunity.description || 'A community near you'}
                </p>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                  {(currentSwipeCommunity.tags || []).slice(0, 4).map(tag => (
                    <span
                      key={tag}
                      style={{
                        padding: '3px 10px',
                        borderRadius: '99px',
                        background: 'rgba(235, 87, 56,0.12)',
                        color: 'var(--teal-300)',
                        fontSize: '0.7rem',
                        fontWeight: 600,
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Swipe Action Buttons */}
            <div style={{ position: 'absolute', bottom: '8px', display: 'flex', gap: '28px', justifyContent: 'center', width: '100%', zIndex: 30 }}>
              <button
                type="button"
                onClick={() => doSwipe('left')}
                className="interactive-press"
                aria-label="Pass"
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'rgba(239,68,68,0.12)',
                  border: '2px solid rgba(239,68,68,0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#ef4444',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
                }}
              >
                <XIcon size={24} strokeWidth={2.5} />
              </button>
              <button
                type="button"
                onClick={() => doSwipe('right')}
                className="interactive-press"
                aria-label="Save to shortlist"
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'rgba(34,197,94,0.12)',
                  border: '2px solid rgba(34,197,94,0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#22c55e',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
                }}
              >
                <Heart size={24} color="#22c55e" weight="duotone" />
              </button>
            </div>
          </>
        ) : (
          <div style={{ textAlign: 'center', padding: '36px 20px', maxWidth: '360px', margin: '0 auto' }}>
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: 'rgba(235, 87, 56,0.12)',
                border: '1px solid rgba(235, 87, 56,0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
              }}
            >
              <Sparkles size={28} color="var(--teal-400)" />
            </div>
            <h3 style={{ color: 'var(--white)', margin: '0 0 8px 0', fontSize: '1.3rem', fontFamily: 'var(--font-heading)' }}>
              {swipedLiked.length > 0 ? "You're all set!" : "All caught up!"}
            </h3>
            <p style={{ color: 'var(--slate-400)', fontSize: '0.88rem', margin: '0 0 16px 0', lineHeight: 1.5 }}>
              {swipedLiked.length > 0
                ? `You saved ${swipedLiked.length} ${swipedLiked.length === 1 ? 'community' : 'communities'} to your shortlist. We'll add them to your feed!`
                : "You've reviewed the available communities for now. Tap Continue to set up your profile."}
            </p>
            {swipedLiked.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'center' }}>
                {swipedLiked.map(c => (
                  <span
                    key={c.id}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '99px',
                      background: 'rgba(235, 87, 56,0.15)',
                      color: 'var(--teal-300)',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    💚 {c.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Progress indicator */}
      <div style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--slate-500)', minHeight: '20px' }}>
        {currentSwipeCommunity ? <span>Card {swipeIndex + 1} of {matchingCommunities.length}</span> : null}
        {swipedLiked.length > 0 && (
          <span style={{ color: 'var(--teal-400)', marginLeft: '10px', fontWeight: 600 }}>
            💚 {swipedLiked.length} saved
          </span>
        )}
      </div>
    </div>,

    // Step 1: Name, Bio & Avatar
    <div key="name" className="page-wrapper" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Real community photo strip */}
      <div style={{ borderRadius: '16px', overflow: 'hidden', height: '132px', marginBottom: '8px', position: 'relative', background: 'var(--surface-elevated)' }}>
        <img
          src={STEP_BANNERS.profile.src}
          alt={STEP_BANNERS.profile.alt}
          style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: STEP_BANNERS.profile.objectPosition, display: 'block' }}
        />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(18,18,18,0.08) 0%, rgba(18,18,18,0.82) 100%)' }}></div>
        <div style={{ position: 'absolute', bottom: '12px', left: '16px', fontSize: '0.82rem', color: '#F79984', fontWeight: 700, textShadow: '0 1px 6px rgba(0,0,0,0.6)' }}>Join your local community 🤝</div>
      </div>

      <div style={{ textAlign: 'center' }}>
        {/* Avatar upload */}
        <div
          onClick={() => fileInputRef.current?.click()}
          className="interactive-press"
          style={{
            width: '100px', height: '100px', borderRadius: '50%',
            border: (avatarPreview || existingAvatarUrl) ? '3px solid var(--teal-500)' : '2px solid rgba(242, 114, 87,0.45)',
            margin: '0 auto 12px', cursor: 'pointer', transition: 'border-color 0.2s',
            position: 'relative',
          }}
        >
          <img
            src={avatarPreview || resolveUserAvatar({ name: name.trim(), avatar: existingAvatarUrl })}
            alt="Profile preview"
            style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', display: 'block' }}
          />
          <div style={{
            position: 'absolute', bottom: '0', right: '0',
            width: '30px', height: '30px', borderRadius: '50%',
            background: 'var(--brand-accent)', color: '#FFFFFF',
            border: '2px solid var(--surface-canvas)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 4px 10px rgba(0,0,0,0.4)'
          }}>
            <Camera size={15} />
          </div>
        </div>
        <input type="file" ref={fileInputRef} onChange={handleAvatarSelect} accept="image/*" style={{ display: 'none' }} />
        <div style={{ fontSize: '0.8rem', color: 'var(--slate-400)', marginBottom: '16px' }}>
          {avatarPreview
            ? 'Photo selected — tap to change'
            : existingAvatarUrl
              ? 'Using your profile photo — tap to change'
              : 'Optional photo (defaults to your initials)'}
        </div>
        
        <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.6rem', margin: '0 0 8px 0' }}>What should we call you?</h2>
        <p style={{ color: 'var(--slate-400)', fontSize: '0.9rem', margin: 0 }}>This is how you'll appear in communities</p>
      </div>

      <div>
        <label style={{ display: 'block', marginBottom: '8px', color: 'var(--slate-300)', fontSize: '0.85rem', fontWeight: 500 }}>Display Name</label>
        <input
          type="text"
          placeholder="e.g. Sarah Chen"
          value={name}
          onChange={e => setName(e.target.value)}
          autoFocus
          style={{
            width: '100%', padding: '14px 16px',
            background: 'var(--surface-card)', border: '1px solid var(--slate-700)',
            borderRadius: '12px', color: 'var(--white)', fontSize: '1rem',
            transition: 'border-color 0.2s',
          }}
          onFocus={e => e.target.style.borderColor = 'rgba(235, 87, 56,0.4)'}
          onBlur={e => e.target.style.borderColor = 'var(--slate-700)'}
        />
      </div>

      <div>
        <label style={{ display: 'block', marginBottom: '8px', color: 'var(--slate-300)', fontSize: '0.85rem', fontWeight: 500 }}>Short Bio <span style={{ color: 'var(--slate-500)' }}>(optional)</span></label>
        <textarea
          placeholder="Tell us a bit about yourself..."
          value={bio}
          onChange={e => setBio(e.target.value)}
          style={{
            width: '100%', padding: '14px 16px',
            background: 'var(--surface-card)', border: '1px solid var(--slate-700)',
            borderRadius: '12px', color: 'var(--white)', fontSize: '0.95rem',
            minHeight: '80px', resize: 'none', fontFamily: 'inherit',
            transition: 'border-color 0.2s', marginBottom: '16px'
          }}
          onFocus={e => e.target.style.borderColor = 'rgba(235, 87, 56,0.4)'}
          onBlur={e => e.target.style.borderColor = 'var(--slate-700)'}
        />
      </div>

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 150px', minWidth: '140px' }}>
          <label style={{ display: 'block', marginBottom: '8px', color: 'var(--slate-300)', fontSize: '0.85rem', fontWeight: 500 }}>Your UK Town or Postcode</label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'stretch' }}>
            <input
              type="text"
              placeholder="e.g. Bath, Brighton, or BS1"
              value={location}
              onChange={e => {
                setLocation(e.target.value);
                setDetectedCoords(null);
              }}
              style={{
                flex: 1, minWidth: 0, padding: '14px 16px',
                background: 'var(--surface-card)', border: '1px solid var(--slate-700)',
                borderRadius: '12px', color: 'var(--white)', fontSize: '1rem',
                transition: 'border-color 0.2s', boxSizing: 'border-box',
              }}
              onFocus={e => e.target.style.borderColor = 'rgba(235, 87, 56,0.4)'}
              onBlur={e => e.target.style.borderColor = 'var(--slate-700)'}
            />
            <button
              type="button"
              disabled={isLocatingDevice}
              onClick={async () => {
                const res = await detectDeviceLocation?.({ interactive: true, applyToFilter: true });
                if (res?.ok) {
                  setLocation(res.label || '');
                  setDetectedCoords({ lat: res.lat, lng: res.lng });
                  toast.success(`Location set to ${res.label || 'Near You'}`, 'We will prioritise local clubs and meetups near you.');
                } else {
                  toast.info('Type your town instead', res?.error || 'Could not detect GPS location.');
                }
              }}
              className="interactive-press"
              style={{
                padding: '0 14px',
                borderRadius: '12px',
                background: 'rgba(235, 87, 56, 0.14)',
                border: '1px solid rgba(235, 87, 56, 0.4)',
                color: '#EB5738',
                fontSize: '0.82rem',
                fontWeight: 800,
                cursor: isLocatingDevice ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <MapPin size={15} weight="fill" />
              {isLocatingDevice ? 'Locating…' : 'Use GPS'}
            </button>
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--slate-400)', marginTop: '5px' }}>
            Used to show local clubs &amp; events within 20 miles.
          </div>
        </div>
        <div style={{ flex: '1 1 150px', minWidth: '140px' }}>
          <label style={{ display: 'block', marginBottom: '8px', color: 'var(--slate-300)', fontSize: '0.85rem', fontWeight: 500 }}>Date of Birth</label>
          <input
            type="date"
            value={dob}
            onChange={e => setDob(e.target.value)}
            style={{
              width: '100%', padding: '14px 16px',
              background: 'var(--surface-card)', border: '1px solid var(--slate-700)',
              borderRadius: '12px', color: 'var(--white)', fontSize: '1rem',
              transition: 'border-color 0.2s', fontFamily: 'inherit', boxSizing: 'border-box',
              colorScheme: isLightTheme ? 'light' : 'dark',
            }}
            onFocus={e => e.target.style.borderColor = 'rgba(235, 87, 56,0.4)'}
            onBlur={e => e.target.style.borderColor = 'var(--slate-700)'}
          />
        </div>
      </div>
    </div>,

    // Step 2: App Experience
    <div key="experience" className="page-wrapper" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ textAlign: 'center', marginBottom: '8px' }}>
        <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.6rem', margin: '0 0 8px 0' }}>App Experience</h2>
        <p style={{ color: 'var(--slate-400)', fontSize: '0.9rem', margin: 0 }}>Customize how More Community looks and feels for you.</p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <label style={{ display: 'block', marginBottom: '8px', color: 'var(--ink-secondary)', fontSize: '0.85rem', fontWeight: 600 }}>Theme</label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={() => setTheme('light')} aria-pressed={theme === 'light'} className="interactive-press" style={{ flex: 1, padding: '12px', borderRadius: '12px', border: theme === 'light' ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)', background: theme === 'light' ? 'var(--brand-accent-soft)' : 'var(--surface-card)', color: theme === 'light' ? 'var(--brand-accent)' : 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: theme === 'light' ? 700 : 500 }}>
              <Sun size={20} /> <span style={{ fontSize: '0.8rem' }}>Light</span>
            </button>
            <button type="button" onClick={() => setTheme('dark')} aria-pressed={theme === 'dark'} className="interactive-press" style={{ flex: 1, padding: '12px', borderRadius: '12px', border: theme === 'dark' ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)', background: theme === 'dark' ? 'var(--brand-accent-soft)' : 'var(--surface-card)', color: theme === 'dark' ? 'var(--brand-accent)' : 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: theme === 'dark' ? 700 : 500 }}>
              <Moon size={20} /> <span style={{ fontSize: '0.8rem' }}>Dark</span>
            </button>
            <button type="button" onClick={() => setTheme('system')} aria-pressed={theme === 'system'} className="interactive-press" style={{ flex: 1, padding: '12px', borderRadius: '12px', border: theme === 'system' ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)', background: theme === 'system' ? 'var(--brand-accent-soft)' : 'var(--surface-card)', color: theme === 'system' ? 'var(--brand-accent)' : 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: theme === 'system' ? 700 : 500 }}>
              <Monitor size={20} /> <span style={{ fontSize: '0.8rem' }}>Auto</span>
            </button>
          </div>
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '8px', color: 'var(--ink-secondary)', fontSize: '0.85rem', fontWeight: 600 }}>Accessibility</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <button type="button" role="switch" aria-checked={highContrast} onClick={() => setHighContrast(!highContrast)} className="interactive-press" style={{ width: '100%', padding: '12px 16px', borderRadius: '12px', background: 'var(--surface-card)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', border: '1px solid var(--hairline-border-strong)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Eye size={18} color="var(--brand-accent)" />
                <span style={{ fontSize: '0.9rem', color: 'var(--ink-primary)', fontWeight: 500 }}>High Contrast</span>
              </div>
              <div style={{ width: '40px', height: '22px', borderRadius: '11px', background: highContrast ? 'var(--brand-accent)' : 'var(--slate-700)', position: 'relative', transition: '0.2s', flexShrink: 0 }}>
                <div style={{ position: 'absolute', top: '2px', left: highContrast ? '20px' : '2px', width: '18px', height: '18px', borderRadius: '50%', background: '#FFFFFF', transition: '0.2s' }}></div>
              </div>
            </button>
            
            <button type="button" role="switch" aria-checked={largeText} onClick={() => setLargeText(!largeText)} className="interactive-press" style={{ width: '100%', padding: '12px 16px', borderRadius: '12px', background: 'var(--surface-card)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', border: '1px solid var(--hairline-border-strong)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Type size={18} color="var(--brand-accent)" />
                <span style={{ fontSize: '0.9rem', color: 'var(--ink-primary)', fontWeight: 500 }}>Large Text</span>
              </div>
              <div style={{ width: '40px', height: '22px', borderRadius: '11px', background: largeText ? 'var(--brand-accent)' : 'var(--slate-700)', position: 'relative', transition: '0.2s', flexShrink: 0 }}>
                <div style={{ position: 'absolute', top: '2px', left: largeText ? '20px' : '2px', width: '18px', height: '18px', borderRadius: '50%', background: '#FFFFFF', transition: '0.2s' }}></div>
              </div>
            </button>
            
            <button type="button" role="switch" aria-checked={reduceMotion} onClick={() => setReduceMotion(!reduceMotion)} className="interactive-press" style={{ width: '100%', padding: '12px 16px', borderRadius: '12px', background: 'var(--surface-card)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', border: '1px solid var(--hairline-border-strong)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Activity size={18} color="var(--brand-accent)" />
                <span style={{ fontSize: '0.9rem', color: 'var(--ink-primary)', fontWeight: 500 }}>Reduce Motion</span>
              </div>
              <div style={{ width: '40px', height: '22px', borderRadius: '11px', background: reduceMotion ? 'var(--brand-accent)' : 'var(--slate-700)', position: 'relative', transition: '0.2s', flexShrink: 0 }}>
                <div style={{ position: 'absolute', top: '2px', left: reduceMotion ? '20px' : '2px', width: '18px', height: '18px', borderRadius: '50%', background: '#FFFFFF', transition: '0.2s' }}></div>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>,

    // Step 4: Welcome
    <div key="welcome" className="page-wrapper" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px' }}>
      {/* Embedded explainer */}
      <div style={{ borderRadius: '16px', overflow: 'hidden', width: '100%', aspectRatio: '16/9', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)' }}>
        <iframe
          src="/explainer.html"
          style={{ width: '100%', height: '100%', border: 'none' }}
          title="How More Community works"
        />
      </div>

      <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.8rem', margin: 0, lineHeight: 1.15 }}>
        Welcome, {name || 'friend'}!
      </h2>
      <p style={{ color: 'var(--slate-400)', fontSize: '0.92rem', margin: 0, lineHeight: 1.5, maxWidth: '340px' }}>
        You are all set! Here is how to get the most out of <strong style={{ color: 'var(--teal-300)' }}>More Community</strong> from day one:
      </p>

      {/* Your First Meetup Pick (1-tap free RSVP right from onboarding) */}
      {firstMeetupPick && (() => {
        const pickComm = (communities || []).find((c) => c.id === firstMeetupPick.communityId);
        const alreadyRsvped = rsvpedFirstEventId === firstMeetupPick.id;
        return (
          <div
            style={{
              width: '100%',
              padding: '14px 16px',
              borderRadius: '16px',
              background: alreadyRsvped
                ? 'rgba(16, 185, 129, 0.14)'
                : 'linear-gradient(135deg, rgba(235, 87, 56, 0.14) 0%, rgba(235, 87, 56, 0.04) 100%)',
              border: alreadyRsvped
                ? '1.5px solid rgba(16, 185, 129, 0.45)'
                : '1.5px solid rgba(235, 87, 56, 0.38)',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: alreadyRsvped ? '#10b981' : '#EB5738' }}>
                {alreadyRsvped ? '✓ You’re Going!' : '✨ Your First Meetup Pick'}
              </span>
              {pickComm?.name && (
                <span style={{ fontSize: '0.7rem', color: 'var(--slate-400)', fontWeight: 600 }}>
                  {pickComm.name}
                </span>
              )}
            </div>
            <div>
              <div style={{ fontSize: '0.98rem', fontWeight: 800, color: 'var(--white)', lineHeight: 1.25 }}>
                {firstMeetupPick.title}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '4px' }}>
                📅 {formatMeetupDate(firstMeetupPick.date, firstMeetupPick.time)} {firstMeetupPick.time ? `· ${firstMeetupPick.time}` : ''}
                {firstMeetupPick.location ? ` · 📍 ${cleanLocationName(firstMeetupPick.location)}` : ''}
              </div>
            </div>
            <button
              type="button"
              disabled={isRsvpingFirst || alreadyRsvped}
              onClick={async () => {
                if (!firstMeetupPick?.id || isRsvpingFirst) return;
                setIsRsvpingFirst(true);
                try {
                  if (firstMeetupPick.communityId && typeof joinCommunity === 'function') {
                    await joinCommunity(firstMeetupPick.communityId);
                  }
                  if (typeof rsvpToEvent === 'function') {
                    await rsvpToEvent(firstMeetupPick.id, 'going', 'free');
                  }
                  setRsvpedFirstEventId(firstMeetupPick.id);
                  toast.success('Spot reserved! 🎉', `You’re booked for ${firstMeetupPick.title}.`);
                } catch (err) {
                  toast.error('Could not RSVP right now', err?.message || 'You can RSVP on the Home screen.');
                } finally {
                  setIsRsvpingFirst(false);
                }
              }}
              className="interactive-press"
              style={{
                width: '100%',
                padding: '10px 14px',
                borderRadius: '11px',
                border: 'none',
                background: alreadyRsvped ? '#10b981' : '#EB5738',
                color: '#FFFFFF',
                fontSize: '0.84rem',
                fontWeight: 800,
                cursor: alreadyRsvped ? 'default' : 'pointer',
              }}
            >
              {alreadyRsvped ? '✓ Reserved — See You There!' : isRsvpingFirst ? 'Reserving...' : '1-Tap Free RSVP'}
            </button>
          </div>
        );
      })()}

      <div style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', textAlign: 'left' }}>
        <div style={{ padding: '12px', borderRadius: '14px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)' }}>
          <div style={{ fontSize: '1.1rem', marginBottom: '4px' }}>📅</div>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '2px' }}>1-Tap RSVP &amp; Sync</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', lineHeight: 1.35 }}>Browse by List or Map, RSVP in one tap, and add straight to your calendar.</div>
        </div>
        <div style={{ padding: '12px', borderRadius: '14px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)' }}>
          <div style={{ fontSize: '1.1rem', marginBottom: '4px' }}>🎟️</div>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '2px' }}>+1 Guest Pass</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', lineHeight: 1.35 }}>Nervous coming alone? Reserve a +1 spot for a friend without extra sign-up.</div>
        </div>
        <div style={{ padding: '12px', borderRadius: '14px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)' }}>
          <div style={{ fontSize: '1.1rem', marginBottom: '4px' }}>🚗</div>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '2px' }}>Share a Lift</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', lineHeight: 1.35 }}>Offer or request a carpool seat safely without sharing phone numbers.</div>
        </div>
        <div style={{ padding: '12px', borderRadius: '14px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)' }}>
          <div style={{ fontSize: '1.1rem', marginBottom: '4px' }}>💡</div>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '2px' }}>Polls, Ideas &amp; Standing</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', lineHeight: 1.35 }}>Vote in polls, pitch event ideas, and unlock Verified Member standing after your 1st meetup.</div>
        </div>
      </div>
    </div>,
  ];

  const canProceed = step === 0 ? interests.length > 0 : step === 1 ? true : step === 2 ? name.trim().length > 0 : true;
  const primaryButtonLabel = isSubmitting
    ? 'Setting up...'
    : step === 0 && interests.length === 0
      ? 'Pick at least 1 interest'
      : step === 1
        ? swipedLiked.length > 0
          ? `Continue with ${swipedLiked.length} ${swipedLiked.length === 1 ? 'group' : 'groups'}`
          : currentSwipeCommunity
            ? 'Skip for now'
            : 'Continue'
        : step === 2 && !name.trim()
          ? 'Enter your name to continue'
          : step < 4
            ? 'Continue'
            : "Let's Go!";

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--surface-canvas)',
      maxWidth: '480px',
      margin: '0 auto',
    }}>
      {/* Progress bar and header */}
      <div style={{ padding: '20px 24px 0', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <img
            src={`/images/logo.webp`}
            alt="More Community"
            style={{
              height: '24px',
              opacity: 0.92,
              filter: isLightTheme ? 'none' : 'brightness(0) invert(1)',
            }}
          />
          <button 
            type="button"
            onClick={handleSignOut}
            className="interactive-press"
            style={{ 
              background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', 
              color: 'var(--ink-primary)', padding: '6px 12px', borderRadius: '99px', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' 
            }}
          >
            Sign Out
          </button>
        </div>
        <div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {[0, 1, 2, 3, 4].map(i => (
              <div
                key={i}
                style={{
                  flex: 1,
                  height: '3px',
                  borderRadius: '99px',
                  background: i <= step ? 'var(--brand-accent)' : 'var(--hairline-border-strong)',
                  transition: 'background 0.3s ease',
                }}
              />
            ))}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', marginTop: '12px' }}>
            Step {step + 1} of 5
          </div>
        </div>
      </div>

      {/* Content */}
      <div style={{ flex: 1, padding: '24px 24px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        {steps[step]}
      </div>

      {/* Bottom button */}
      <div style={{ padding: '16px 24px 32px' }}>
        <button
          type="button"
          onClick={() => {
            if (step < 4) setStep(step + 1);
            else handleFinish();
          }}
          disabled={!canProceed || isSubmitting}
          className="btn btn-primary interactive-press"
          style={{
            width: '100%',
            padding: '16px',
            borderRadius: '14px',
            fontSize: '1.05rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            opacity: canProceed && !isSubmitting ? 1 : 0.5,
            cursor: canProceed && !isSubmitting ? 'pointer' : 'not-allowed',
          }}
        >
          {primaryButtonLabel}
          {!isSubmitting && canProceed && <ArrowRight size={18} />}
        </button>

        {step > 0 && (
          <button
            onClick={() => setStep(step - 1)}
            style={{
              width: '100%',
              background: 'none',
              border: 'none',
              color: 'var(--slate-400)',
              padding: '12px',
              cursor: 'pointer',
              fontSize: '0.9rem',
              marginTop: '4px',
            }}
          >
            Back
          </button>
        )}
      </div>
    </div>
  );
}
