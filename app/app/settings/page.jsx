"use client";
import { useState, useEffect } from 'react';
import {
  DeviceMobile as Smartphone,
  DownloadSimple as Download,
  User,
  Shield,
  Info,
  CaretRight as ChevronRight,
  SignOut as LogOut,
  Sun,
  Moon,
  Monitor,
  Pulse as Activity,
  Heart,
  Check,
  TextT as Type,
  CircleHalf as Contrast,
  Storefront as Store,
  EnvelopeSimple as Mail,
  FirstAidKit as HeartPulse,
  ChatCenteredText,
} from '@phosphor-icons/react';
import AppHeader from '../../src/components/AppHeader';
import InfoExplainer from '../../src/components/InfoExplainer';
import { useRouter as useNavigate } from 'next/navigation';
import { useAuth } from '../../src/context/AuthContext';
import { useAppContext } from '../../src/context/AppContext';
import { useToast } from '../../src/components/Toast';
import PushNotificationManager from '../../src/components/PushNotificationManager';
import { resolveUserAvatar } from '../../src/lib/avatar';
import { supabase } from '../../src/lib/supabaseClient';
import {
  getEmailPreferencesAction,
  updateEmailPreferencesAction,
  getMyEmergencyContactAction,
} from '../../src/lib/actions';

const INTEREST_OPTIONS = [
  '🏃 Fitness',
  '🚶 Walking',
  '🐕 Dog Walking',
  '🧘 Wellness',
  '⛰️ Outdoors',
  '🤝 Volunteering',
  '🎨 Creative',
  '💼 Professional',
  '🎵 Music',
  '📚 Book Club',
  '🍳 Cooking',
  '🌱 Gardening',
  '👶 Parenting',
  '🎓 Learning',
  '🎮 Gaming',
  '🎭 Theatre & Arts',
  '🎸 Gigs & Live Music',
  '🍸 Singles & Social',
  '🧩 Quizzing',
];

export default function SettingsScreen() {
  const navigate = useNavigate();
  const { signOut, authUser } = useAuth();
  const {
    user,
    communities = [],
    updateUser,
    theme,
    setTheme,
    highContrast,
    setHighContrast,
    largeText,
    setLargeText,
    textScale,
    setTextScale,
    reduceMotion,
    setReduceMotion,
    extraHints,
    setExtraHints,
  } = useAppContext();
  const { toast } = useToast();

  const [showInterestsEditor, setShowInterestsEditor] = useState(false);
  const [selectedInterests, setSelectedInterests] = useState(() => user?.interests || []);
  const [isSavingInterests, setIsSavingInterests] = useState(false);
  const [showIceEditor, setShowIceEditor] = useState(false);
  const [showWaiversDrawer, setShowWaiversDrawer] = useState(false);
  const mySignedWaivers = (communities || [])
    .filter((c) => user?.id && c?.waiver_signatures?.[user.id])
    .map((c) => ({ community: c, sig: c.waiver_signatures[user.id] }));
  const [iceName, setIceName] = useState(() => user?.emergencyContactName || '');
  const [icePhone, setIcePhone] = useState(() => user?.emergencyContactPhone || '');
  const [isSavingIce, setIsSavingIce] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token || cancelled) return;
        const ec = await getMyEmergencyContactAction(session.access_token);
        if (!cancelled && ec) {
          setIceName(ec.contactName || '');
          setIcePhone(ec.contactPhone || '');
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);
  const [weeklyDigestOptIn, setWeeklyDigestOptIn] = useState(true);
  const [savingDigestPref, setSavingDigestPref] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [installGuidePlatform, setInstallGuidePlatform] = useState(() => {
    if (typeof window === 'undefined') return 'ios';
    const ua = window.navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod/.test(ua)) return 'ios';
    if (/android/.test(ua)) return 'android';
    return 'desktop';
  });
  const [isInstalled, setIsInstalled] = useState(() => {
    return typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);
  });

  useEffect(() => {
    if (Array.isArray(user?.interests)) {
      setSelectedInterests(user.interests);
    }
  }, [user?.interests]);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token || !active) return;
        const res = await getEmailPreferencesAction(session.access_token);
        if (active && typeof res?.weeklyDigestOptIn === 'boolean') {
          setWeeklyDigestOptIn(res.weeklyDigestOptIn);
        }
      } catch {}
    })();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const handleToggleWeeklyDigest = async () => {
    if (!user?.id || savingDigestPref) return;
    const prev = weeklyDigestOptIn;
    const next = !prev;
    setWeeklyDigestOptIn(next);
    setSavingDigestPref(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in again.');
      await updateEmailPreferencesAction(next, session.access_token);
      toast.success(
        next ? 'Weekly Digest Enabled' : 'Weekly Digest Paused',
        next ? "You'll get a Sunday roundup of upcoming meetups." : 'You can re-enable the weekly email anytime.'
      );
    } catch (err) {
      setWeeklyDigestOptIn(prev);
      toast.error('Could not save preference', err?.message || 'Please try again.');
    } finally {
      setSavingDigestPref(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleInstallStatus = (e) => setIsInstalled(e.matches);
    const mql = window.matchMedia('(display-mode: standalone)');
    mql.addEventListener?.('change', handleInstallStatus);

    const handler = (e) => {
      e.preventDefault();
      window.deferredPrompt = e;
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => {
      mql.removeEventListener?.('change', handleInstallStatus);
      window.removeEventListener('beforeinstallprompt', handler);
    };
  }, []);

  const handleInstallApp = async () => {
    const promptEvent = (typeof window !== 'undefined' && window.deferredPrompt) || deferredPrompt;
    if (promptEvent) {
      promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        toast.success('App installed!', 'Find More Community on your home screen');
      }
      if (typeof window !== 'undefined') window.deferredPrompt = null;
      setDeferredPrompt(null);
    } else {
      setShowInstallModal(true);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      toast.info('Signed out', 'See you next time!');
      navigate.push('/login');
    } catch {
      toast.error('Sign out failed', 'Please try again.');
    }
  };

  const ToggleSwitch = ({ checked, onChange, label }) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      style={{
        width: '46px',
        height: '26px',
        borderRadius: '999px',
        border: checked ? 'none' : '1px solid var(--hairline-border-strong)',
        cursor: 'pointer',
        position: 'relative',
        background: checked ? 'var(--brand-accent)' : 'var(--surface-elevated)',
        transition: 'background 0.2s',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          width: '20px',
          height: '20px',
          borderRadius: '50%',
          background: '#FFFFFF',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.25)',
          position: 'absolute',
          top: checked ? '3px' : '2px',
          left: checked ? '23px' : '2px',
          transition: 'left 0.2s',
        }}
      />
    </button>
  );

  const MenuItem = ({ icon, label, subtext, color, onClick, rightElement }) => (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      className="interactive-press"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '14px',
        padding: '14px 16px',
        background: 'var(--surface-card)',
        border: '1px solid var(--hairline-border)',
        borderRadius: '14px',
        color: 'var(--ink-primary)',
        width: '100%',
        cursor: 'pointer',
        textAlign: 'left',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: '38px',
          height: '38px',
          borderRadius: '10px',
          background: 'var(--surface-elevated)',
          border: '1px solid var(--hairline-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: color || 'var(--brand-accent)',
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <span style={{ fontWeight: 600, fontSize: '0.92rem', display: 'block', color: 'var(--ink-primary)' }}>
          {label}
        </span>
        {subtext && (
          <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', display: 'block', marginTop: '1px' }}>
            {subtext}
          </span>
        )}
      </div>
      {rightElement || <ChevronRight size={17} color="var(--ink-muted)" style={{ flexShrink: 0 }} />}
    </div>
  );

  return (
    <div
      className="view-settings"
      style={{
        minHeight: '100dvh',
        background: 'var(--surface-canvas)',
        paddingBottom: '100px',
      }}
    >
      <AppHeader title="Settings" showBack={true} />

      <div
        style={{
          width: '100%',
          maxWidth: '720px',
          margin: '0 auto',
          padding: '18px 20px 0',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: '24px',
        }}
      >
        {/* Profile Summary Card */}
        {user?.id ? (
          <div
            onClick={() => navigate.push(`/profile/${user.id}`)}
            className="interactive-press"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              padding: '16px 18px',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border)',
              borderRadius: '16px',
              cursor: 'pointer',
            }}
          >
            <img
              src={resolveUserAvatar(user)}
              alt={user.name || 'Profile'}
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2px solid var(--hairline-border-strong)',
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: '1.08rem',
                  fontFamily: 'var(--font-heading)',
                  color: 'var(--ink-primary)',
                  marginBottom: '2px',
                }}
              >
                {user.name || 'Community Member'}
              </div>
              <div
                style={{
                  color: 'var(--ink-muted)',
                  fontSize: '0.8rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {authUser?.email || user.bio || 'Community member'}
              </div>
            </div>
            <ChevronRight size={18} color="var(--ink-muted)" />
          </div>
        ) : (
          <div
            style={{
              padding: '20px',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, color: 'var(--ink-primary)' }}>
                Browsing as Guest
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                Sign in to manage your profile, interests, and privacy settings.
              </div>
            </div>
            <button
              onClick={() => navigate.push('/login?redirect=/settings')}
              className="btn btn-primary interactive-press"
              style={{ borderRadius: '999px', padding: '8px 18px', color: '#FFFFFF', fontWeight: 700 }}
            >
              Sign In
            </button>
          </div>
        )}

        {/* Account & Profile */}
        {user?.id && (
          <section>
            <h2
              style={{
                color: 'var(--ink-muted)',
                fontSize: '0.73rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.07em',
                margin: '0 0 10px 4px',
              }}
            >
              Account
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <MenuItem
                icon={<User size={18} />}
                label="Edit Profile"
                subtext="Photo, bio, and display name"
                color="#2563EB"
                onClick={() => navigate.push(`/profile/${user.id}?edit=1`)}
              />
              <MenuItem
                icon={<Heart size={18} />}
                label="My Interests"
                subtext={`${user?.interests?.length || 0} selected — shapes your recommendations`}
                color="#DC2626"
                onClick={() => {
                  if (!showInterestsEditor) setSelectedInterests(user?.interests || []);
                  setShowInterestsEditor((prev) => !prev);
                }}
              />
              {showInterestsEditor && (
                <div
                  style={{
                    padding: '16px',
                    background: 'var(--surface-card)',
                    border: '1px solid var(--hairline-border-strong)',
                    borderRadius: '14px',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.84rem',
                      color: 'var(--ink-primary)',
                      fontWeight: 700,
                      marginBottom: '12px',
                    }}
                  >
                    Tap to toggle your interests
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {(() => {
                      const normKey = (v) => String(v || '').replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase();
                      const seen = new Set();
                      const mergedPills = [];
                      [...INTEREST_OPTIONS, ...selectedInterests].forEach((p) => {
                        const k = normKey(p);
                        if (!k || seen.has(k)) return;
                        seen.add(k);
                        mergedPills.push(p);
                      });
                      return mergedPills.map((pill) => {
                        const pillKey = normKey(pill);
                        const isSelected = selectedInterests.some((p) => normKey(p) === pillKey);
                        return (
                          <button
                            key={pillKey}
                            type="button"
                            onClick={() =>
                              setSelectedInterests((prev) =>
                                isSelected ? prev.filter((p) => normKey(p) !== pillKey) : [...prev, pill]
                              )
                            }
                            className="interactive-press"
                            style={{
                              padding: '7px 13px',
                              borderRadius: '999px',
                              fontSize: '0.82rem',
                              fontWeight: isSelected ? 700 : 600,
                              background: isSelected ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                              border: isSelected
                                ? '1px solid var(--brand-accent)'
                                : '1px solid var(--hairline-border)',
                              color: isSelected ? 'var(--teal-300)' : 'var(--ink-secondary)',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                            }}
                          >
                            {isSelected && <Check size={13} />}
                            <span>{pill}</span>
                          </button>
                        );
                      });
                    })()}
                  </div>
                  <button
                    type="button"
                    disabled={isSavingInterests}
                    onClick={async () => {
                      setIsSavingInterests(true);
                      try {
                        await updateUser(user.id, { interests: selectedInterests });
                        toast.success(
                          'Interests updated!',
                          'Your feed and recommendations will update accordingly.'
                        );
                        setShowInterestsEditor(false);
                      } catch (e) {
                        toast.error('Failed to save', e.message);
                      } finally {
                        setIsSavingInterests(false);
                      }
                    }}
                    className="btn btn-primary interactive-press"
                    style={{
                      marginTop: '14px',
                      width: '100%',
                      padding: '11px',
                      borderRadius: '10px',
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      color: '#FFFFFF',
                    }}
                  >
                    {isSavingInterests ? 'Saving...' : 'Save Interests'}
                  </button>
                </div>
              )}
              <MenuItem
                icon={<HeartPulse size={18} />}
                label="Emergency Contact (ICE)"
                subtext={
                  iceName && icePhone
                    ? `${iceName} · ${icePhone} (private — shared only with event hosts when required)`
                    : 'Optional — pre-fills safety contact for walks, runs & outdoor events'
                }
                color="#EB5738"
                onClick={() => setShowIceEditor((prev) => !prev)}
              />
              {showIceEditor && (
                <div
                  style={{
                    padding: '16px',
                    background: 'var(--surface-card)',
                    border: '1px solid var(--hairline-border-strong)',
                    borderRadius: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ fontSize: '0.84rem', color: 'var(--ink-primary)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                    <span>In Case of Emergency (ICE)</span>
                    <InfoExplainer explainerKey="member_emergency_contact" size={14} />
                  </div>
                  <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                    Saved privately to your profile so you don&apos;t have to re-type it when joining outdoor events that require an emergency contact. Only visible to the event leader if you sign up.
                  </p>
                  <input
                    type="text"
                    placeholder="Emergency contact full name (e.g. Sarah Cole)"
                    value={iceName}
                    onChange={(e) => setIceName(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: '1px solid var(--hairline-border-strong)',
                      background: 'var(--surface-elevated)',
                      color: 'var(--ink-primary)',
                      fontSize: '0.88rem',
                    }}
                  />
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="Emergency contact phone number"
                    value={icePhone}
                    onChange={(e) => setIcePhone(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: '1px solid var(--hairline-border-strong)',
                      background: 'var(--surface-elevated)',
                      color: 'var(--ink-primary)',
                      fontSize: '0.88rem',
                    }}
                  />
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      disabled={isSavingIce}
                      onClick={async () => {
                        const cleanN = iceName.trim();
                        const cleanP = icePhone.trim();
                        if ((cleanN && !cleanP) || (!cleanN && cleanP)) {
                          toast.error('Both fields needed', 'Enter both a contact name and phone number, or leave both blank to clear.');
                          return;
                        }
                        if (cleanP && cleanP.replace(/[^0-9+]/g, '').length < 6) {
                          toast.error('Invalid phone', 'Please enter a valid emergency contact phone number.');
                          return;
                        }
                        setIsSavingIce(true);
                        try {
                          await updateUser(user.id, {
                            emergency_contact_name: cleanN || null,
                            emergency_contact_phone: cleanP || null,
                          });
                          toast.success(
                            cleanN ? 'Emergency contact saved' : 'Emergency contact cleared',
                            cleanN ? 'We’ll pre-fill this on events that request an emergency contact.' : 'Removed from your profile.'
                          );
                          setShowIceEditor(false);
                        } catch (e) {
                          toast.error('Could not save', e?.message || 'Please try again.');
                        } finally {
                          setIsSavingIce(false);
                        }
                      }}
                      className="btn btn-primary interactive-press"
                      style={{
                        flex: 1,
                        padding: '10px',
                        borderRadius: '10px',
                        fontSize: '0.86rem',
                        fontWeight: 700,
                        color: '#FFFFFF',
                      }}
                    >
                      {isSavingIce ? 'Saving...' : 'Save Emergency Contact'}
                    </button>
                  </div>
                </div>
              )}
              {mySignedWaivers.length > 0 && (
                <>
                  <MenuItem
                    icon={<Shield size={18} />}
                    label="My Signed Waivers & Photo Consent"
                    subtext={`${mySignedWaivers.length} club waiver${mySignedWaivers.length === 1 ? '' : 's'} on file`}
                    color="#0ea5e9"
                    onClick={() => setShowWaiversDrawer((prev) => !prev)}
                  />
                  {showWaiversDrawer && (
                    <div
                      style={{
                        padding: '14px',
                        background: 'var(--surface-card)',
                        border: '1px solid var(--hairline-border-strong)',
                        borderRadius: '14px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      {mySignedWaivers.map(({ community: c, sig }) => (
                        <div
                          key={c.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '10px',
                            padding: '8px 10px',
                            borderRadius: '10px',
                            background: 'var(--surface-elevated)',
                            border: '1px solid var(--hairline-border)',
                            flexWrap: 'wrap',
                          }}
                        >
                          <div>
                            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)' }}>{c.name}</div>
                            <div style={{ fontSize: '0.71rem', color: 'var(--ink-muted)' }}>
                              Signed as {sig.typed_name || sig.name} · {sig.signed_at ? new Date(sig.signed_at).toLocaleDateString('en-GB') : 'On file'}
                              {sig.photo_opt_out ? ' · 📷 No Photos' : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => navigate.push(`/community/${c.id}`)}
                            className="btn btn-outline interactive-press"
                            style={{ padding: '4px 9px', borderRadius: '8px', fontSize: '0.72rem', fontWeight: 700 }}
                          >
                            View Club →
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
              <MenuItem
                icon={<Shield size={18} />}
                label="Privacy & Security"
                subtext="Profile visibility, DMs, export & account deletion"
                color="#7C3AED"
                onClick={() => navigate.push('/settings/security')}
              />
            </div>
          </section>
        )}

        {/* Preferences & Accessibility */}
        <section>
          <h2
            style={{
              color: 'var(--ink-muted)',
              fontSize: '0.73rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.07em',
              margin: '0 0 10px 4px',
            }}
          >
            Appearance &amp; Accessibility
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {/* Theme Switch Row */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
                padding: '14px 16px',
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border)',
                borderRadius: '14px',
              }}
            >
            {(() => {
              const isEffectiveLight =
                theme === 'light' ||
                (theme === 'system' &&
                  typeof document !== 'undefined' &&
                  document.documentElement.getAttribute('data-theme') === 'light');
              const themeLabel =
                theme === 'system'
                  ? `Following System (${isEffectiveLight ? 'Day' : 'Night'})`
                  : theme === 'light'
                    ? 'Day Mode (Warm Paper)'
                    : 'Night Mode (Gallery Dark)';
              return (
                <>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '10px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#D97706',
                      flexShrink: 0,
                    }}
                  >
                    {theme === 'system' ? <Monitor size={18} /> : isEffectiveLight ? <Sun size={18} /> : <Moon size={18} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--ink-primary)' }}>
                      Theme
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                      {themeLabel}
                    </div>
                  </div>
                  <div
                    role="group"
                    aria-label="Color theme"
                    style={{
                      display: 'inline-flex',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border)',
                      borderRadius: '10px',
                      padding: '3px',
                      gap: '2px',
                    }}
                  >
                    {[
                      { id: 'dark', label: 'Dark' },
                      { id: 'light', label: 'Light' },
                      { id: 'system', label: 'Auto' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={theme === opt.id}
                        onClick={() => {
                          setTheme(opt.id);
                          toast.info('Theme updated', `${opt.label} mode enabled.`);
                        }}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '7px',
                          border: 'none',
                          background: theme === opt.id ? 'var(--brand-accent)' : 'transparent',
                          color: theme === opt.id ? '#FFFFFF' : 'var(--ink-secondary)',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </>
              );
            })()}
            </div>

            <MenuItem
              icon={<Contrast size={18} />}
              label="High Contrast"
              subtext="Sharper borders and stronger text contrast"
              color="#15803D"
              onClick={() => setHighContrast((prev) => !prev)}
              rightElement={
                <ToggleSwitch
                  checked={Boolean(highContrast)}
                  onChange={() => setHighContrast((prev) => !prev)}
                  label="Toggle high contrast"
                />
              }
            />

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
                padding: '13px 14px',
                borderRadius: '14px',
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: 'rgba(37, 99, 235, 0.14)',
                    color: '#2563EB',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Type size={18} />
                </div>
                <div>
                  <div style={{ color: 'var(--ink-primary)', fontWeight: 700, fontSize: '0.92rem' }}>
                    Text Size
                  </div>
                  <div style={{ color: 'var(--ink-muted)', fontSize: '0.76rem' }}>
                    Choose comfortable reading size across the app
                  </div>
                </div>
              </div>
              <div
                style={{
                  display: 'inline-flex',
                  gap: '4px',
                  padding: '3px',
                  borderRadius: '10px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                }}
              >
                {[
                  { id: 'standard', label: 'Standard' },
                  { id: 'large', label: 'Large' },
                  { id: 'xlarge', label: 'XL' },
                ].map((opt) => {
                  const active = (textScale || (largeText ? 'large' : 'standard')) === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => (setTextScale ? setTextScale(opt.id) : setLargeText(opt.id !== 'standard'))}
                      style={{
                        minHeight: '34px',
                        padding: '0 11px',
                        borderRadius: '8px',
                        border: 'none',
                        background: active ? 'var(--brand-accent)' : 'transparent',
                        color: active ? '#FFFFFF' : 'var(--ink-secondary)',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {typeof setExtraHints === 'function' && (
              <MenuItem
                icon={<ChatCenteredText size={18} />}
                label="Extra Help Labels (? What's this?)"
                subtext="Show clearer text labels next to every ? help button across the app"
                color="#EB5738"
                onClick={() => setExtraHints((prev) => !prev)}
                rightElement={
                  <ToggleSwitch
                    checked={Boolean(extraHints)}
                    onChange={() => setExtraHints((prev) => !prev)}
                    label="Toggle extra help labels"
                  />
                }
              />
            )}

            {typeof setReduceMotion === 'function' && (
              <MenuItem
                icon={<Activity size={18} />}
                label="Reduce Motion"
                subtext="Minimise animations and transitions"
                color="#7C3AED"
                onClick={() => setReduceMotion((prev) => !prev)}
                rightElement={
                  <ToggleSwitch
                    checked={Boolean(reduceMotion)}
                    onChange={() => setReduceMotion((prev) => !prev)}
                    label="Toggle reduce motion"
                  />
                }
              />
            )}
          </div>
        </section>

        {/* App Experience */}
        <section>
          <h2
            style={{
              color: 'var(--ink-muted)',
              fontSize: '0.73rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.07em',
              margin: '0 0 10px 4px',
            }}
          >
            App Experience
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <MenuItem
              icon={isInstalled ? <Smartphone size={18} /> : <Download size={18} />}
              label={isInstalled ? 'App Installed ✓' : 'Install App to Home Screen'}
              subtext={isInstalled ? 'Running as an installed app on your device' : 'Tap to install or view 3-step setup for iPhone & Android'}
              color="var(--brand-accent)"
              onClick={handleInstallApp}
            />

            <PushNotificationManager onOpenInstallGuide={() => setShowInstallModal(true)} />

            {user?.id && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '14px',
                  padding: '14px 16px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border)',
                  borderRadius: '14px',
                }}
              >
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#2563EB',
                    flexShrink: 0,
                  }}
                >
                  <Mail size={18} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--ink-primary)' }}>
                    Weekly &ldquo;What&apos;s On&rdquo; Digest
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                    Sunday evening email of upcoming meetups from your groups &amp; nearby
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={weeklyDigestOptIn}
                  aria-label="Toggle weekly local digest email"
                  disabled={savingDigestPref}
                  onClick={handleToggleWeeklyDigest}
                  style={{
                    width: '48px',
                    height: '26px',
                    borderRadius: '999px',
                    border: weeklyDigestOptIn ? 'none' : '1px solid var(--hairline-border-strong)',
                    cursor: savingDigestPref ? 'wait' : 'pointer',
                    position: 'relative',
                    background: weeklyDigestOptIn ? 'var(--brand-accent)' : 'var(--surface-elevated)',
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      width: '20px',
                      height: '20px',
                      borderRadius: '50%',
                      background: '#FFFFFF',
                      boxShadow: '0 1px 3px rgba(0, 0, 0, 0.25)',
                      position: 'absolute',
                      top: weeklyDigestOptIn ? '3px' : '2px',
                      left: weeklyDigestOptIn ? '25px' : '2px',
                      transition: 'left 0.2s',
                    }}
                  />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Local Partners & Sponsors */}
        <section>
          <h2
            style={{
              color: 'var(--ink-muted)',
              fontSize: '0.73rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.07em',
              margin: '0 0 10px 4px',
            }}
          >
            Partner &amp; Sponsor Portal
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <MenuItem
              icon={<Store size={18} />}
              label="Host a Workshop or Sponsor Local Clubs"
              subtext="Pitch guest sessions, offer member perks, or track active sponsorships"
              color="#d97706"
              onClick={() => navigate.push('/partner')}
            />
          </div>
        </section>

        {/* Legal & About */}
        <section>
          <h2
            style={{
              color: 'var(--ink-muted)',
              fontSize: '0.73rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.07em',
              margin: '0 0 10px 4px',
            }}
          >
            About &amp; Legal
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <MenuItem
              icon={<Info size={18} />}
              label="About More Community"
              color="#4F46E5"
              onClick={() => navigate.push('/legal/about')}
            />
            <MenuItem
              icon={<Shield size={18} />}
              label="Terms of Use"
              color="#7C3AED"
              onClick={() => navigate.push('/legal/terms')}
            />
            <MenuItem
              icon={<Shield size={18} />}
              label="Privacy Policy"
              color="#2563EB"
              onClick={() => navigate.push('/legal/privacy')}
            />
            <MenuItem
              icon={<Shield size={18} />}
              label="Cookies Policy"
              color="#D97706"
              onClick={() => navigate.push('/legal/cookies')}
            />
            <div style={{ padding: '8px 4px', fontSize: '0.76rem', color: 'var(--ink-muted)', lineHeight: 1.55 }}>
              <strong>Disclaimer:</strong> More Community is a platform for independent local
              communities. Members and leaders are responsible for their own interactions and local
              guidelines.
            </div>
          </div>
        </section>

        {/* Sign Out */}
        {user?.id && (
          <button
            onClick={handleSignOut}
            className="interactive-press"
            style={{
              width: '100%',
              padding: '14px',
              borderRadius: '14px',
              background: 'rgba(220, 38, 38, 0.1)',
              border: '1px solid rgba(220, 38, 38, 0.28)',
              color: '#DC2626',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.94rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <LogOut size={18} /> Sign Out
          </button>
        )}
      </div>

      {/* Interactive Install App Guide Modal */}
      {showInstallModal && (
        <div
          onClick={() => setShowInstallModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'rgba(18, 18, 18, 0.72)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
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
              maxWidth: '440px',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '20px',
              padding: '22px 20px',
              boxShadow: '0 24px 48px rgba(0, 0, 0, 0.4)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <img src="/logo.png" alt="More." style={{ width: '36px', height: '36px', borderRadius: '10px' }} className="theme-invert" />
                <div>
                  <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.15rem', color: 'var(--ink-primary)' }}>
                    Install More Community
                  </h3>
                  <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                    Full-screen app + instant push notifications
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border)',
                  color: 'var(--ink-secondary)',
                  cursor: 'pointer',
                  fontSize: '1.1rem',
                  lineHeight: 1,
                }}
              >
                ×
              </button>
            </div>

            {/* Platform Switcher Pills */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', background: 'var(--surface-elevated)', padding: '4px', borderRadius: '12px', marginBottom: '16px' }}>
              {[
                { id: 'ios', label: 'iPhone / iPad' },
                { id: 'android', label: 'Android' },
                { id: 'desktop', label: 'Desktop' },
              ].map((tab) => {
                const active = installGuidePlatform === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setInstallGuidePlatform(tab.id)}
                    style={{
                      padding: '7px 8px',
                      borderRadius: '9px',
                      border: 'none',
                      background: active ? 'var(--brand-accent)' : 'transparent',
                      color: active ? '#FFFFFF' : 'var(--ink-secondary)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {installGuidePlatform === 'ios' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--teal-300)', textTransform: 'uppercase', marginBottom: '2px' }}>Step 1</div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                    Tap the <strong>Share</strong> button <span style={{ display: 'inline-block', padding: '1px 6px', borderRadius: '5px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', fontWeight: 700 }}>↑</span> at the bottom of Safari (or top-right in Chrome).
                  </div>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--teal-300)', textTransform: 'uppercase', marginBottom: '2px' }}>Step 2</div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                    Scroll down the share sheet and tap <strong>&ldquo;Add to Home Screen&rdquo;</strong> <span style={{ display: 'inline-block', padding: '1px 6px', borderRadius: '5px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', fontWeight: 700 }}>＋</span>.
                  </div>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--teal-300)', textTransform: 'uppercase', marginBottom: '2px' }}>Step 3</div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                    Tap <strong>Add</strong> in the top-right corner, then open <strong>More.</strong> from your Home Screen to enable push notifications.
                  </div>
                </div>
              </div>
            )}

            {installGuidePlatform === 'android' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--teal-300)', textTransform: 'uppercase', marginBottom: '2px' }}>Step 1</div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                    Tap the <strong>browser menu</strong> <span style={{ display: 'inline-block', padding: '1px 6px', borderRadius: '5px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', fontWeight: 700 }}>⋮</span> in the top-right corner of Chrome.
                  </div>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--teal-300)', textTransform: 'uppercase', marginBottom: '2px' }}>Step 2</div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                    Tap <strong>&ldquo;Install app&rdquo;</strong> or <strong>&ldquo;Add to Home screen&rdquo;</strong> and confirm.
                  </div>
                </div>
              </div>
            )}

            {installGuidePlatform === 'desktop' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--teal-300)', textTransform: 'uppercase', marginBottom: '2px' }}>Chrome / Edge / Brave</div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                    Click the <strong>Install icon</strong> (monitor with downward arrow) on the right side of your address bar.
                  </div>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--teal-300)', textTransform: 'uppercase', marginBottom: '2px' }}>Mac Safari</div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                    Click <strong>File → Add to Dock</strong> from the Safari menu bar.
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowInstallModal(false)}
              className="btn btn-primary interactive-press"
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '12px',
                fontWeight: 700,
                fontSize: '0.9rem',
                color: '#FFFFFF',
              }}
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
