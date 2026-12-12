"use client";
import React, { useState, useEffect } from 'react';
import { Bell, BellSlash as BellOff, CircleNotch as Loader2, DeviceMobile as Smartphone, CheckCircle as CheckCircle2, Question as HelpCircle, SlidersHorizontal } from '@phosphor-icons/react';
import { useToast } from './Toast';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabaseClient';
import {
  subscribeToPushNotificationsAction,
  unsubscribeFromPushNotificationsAction,
  getNotificationPrefsAction,
  updateNotificationPrefsAction,
  sendTestPushAction,
} from '../lib/actions';

const PUBLIC_VAPID_KEY = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '').trim();

const DEFAULT_PREFS = {
  reminders: true,
  announcements: true,
  messages: true,
  leader_alerts: true,
};

const PREF_ITEMS = [
  { key: 'reminders', label: 'Event Reminders', desc: '24h & 2h before meetups + post-meetup recap' },
  { key: 'announcements', label: 'Community Announcements', desc: 'Leader broadcasts and club updates' },
  { key: 'messages', label: 'Messages & Event Q&A', desc: 'Direct messages and event discussion replies' },
  { key: 'leader_alerts', label: 'Leader Alerts', desc: 'New RSVPs, member joins & co-host sign-offs' },
];

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function PushNotificationManager({ onOpenInstallGuide }) {
  const [isSupported, setIsSupported] = useState(false);
  const [isIosBrowserTab, setIsIosBrowserTab] = useState(false);
  const [permission, setPermission] = useState('default');
  const [isDeviceSubscribed, setIsDeviceSubscribed] = useState(false);
  const [deviceCount, setDeviceCount] = useState(0);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [showDeniedHelp, setShowDeniedHelp] = useState(false);
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [savingPrefKey, setSavingPrefKey] = useState(null);
  const { toast } = useToast();
  const { user } = useAppContext();
  const { session } = useAuth();

  const getValidToken = async () => {
    if (session?.access_token) return session.access_token;
    try {
      const { data } = await supabase.auth.getSession();
      return data?.session?.access_token || null;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const ua = window.navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    if ('Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window) {
      setIsSupported(true);
      setPermission(Notification.permission);
      navigator.serviceWorker.getRegistration().then(async (reg) => {
        try {
          const sub = await reg?.pushManager?.getSubscription();
          setIsDeviceSubscribed(Boolean(sub && Notification.permission === 'granted'));
        } catch {}
      });
    } else if (isIos && !isStandalone) {
      setIsIosBrowserTab(true);
    }
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    (async () => {
      try {
        const token = await getValidToken();
        if (!token) return;
        const res = await getNotificationPrefsAction(user.id, token);
        if (active && res) {
          setPrefs({ ...DEFAULT_PREFS, ...(res.prefs || {}) });
          setDeviceCount(Number(res.deviceCount || 0));
        }
      } catch {}
    })();
    return () => { active = false; };
  }, [user?.id, session?.access_token]);

  const subscribeToNotifications = async () => {
    if (!isSupported) return;
    if (!user?.id) {
      toast.info('Sign in required', 'Please sign in first to enable push notifications.');
      return;
    }

    try {
      setIsSubscribing(true);
      const result = await Notification.requestPermission();
      setPermission(result);

      if (result === 'granted') {
        setShowDeniedHelp(false);
        if (!PUBLIC_VAPID_KEY) {
          throw new Error('Push notifications are not configured on this server yet.');
        }
        const token = await getValidToken();
        if (!token) {
          throw new Error('Please sign in again to register this device.');
        }
        const registration = await navigator.serviceWorker.ready;
        let subscription = await registration.pushManager.getSubscription();

        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(PUBLIC_VAPID_KEY),
          });
        }

        const plainSub = typeof subscription?.toJSON === 'function'
          ? subscription.toJSON()
          : {
              endpoint: subscription?.endpoint,
              expirationTime: subscription?.expirationTime ?? null,
              keys: subscription?.keys,
            };

        if (!plainSub?.endpoint) {
          throw new Error('Browser did not return a valid push subscription.');
        }

        const saved = await subscribeToPushNotificationsAction(user.id, plainSub, token);
        if (!saved) {
          throw new Error('Could not save your push subscription on the server.');
        }

        setIsDeviceSubscribed(true);
        setDeviceCount((prev) => Math.max(1, prev));
        toast.success('Push Notifications Active! 🔔', 'This device is now registered for instant alerts.');
      } else if (result === 'denied') {
        setShowDeniedHelp(true);
        toast.info(
          'Notifications Blocked by Browser',
          'Tap the site settings icon next to your browser address bar and set Notifications to Allow.'
        );
      }
    } catch (err) {
      console.error('Failed to subscribe:', err);
      toast.error('Could Not Enable Alerts', err?.message || 'Please check your browser notification permissions.');
    } finally {
      setIsSubscribing(false);
    }
  };

  const unsubscribeFromNotifications = async () => {
    if (!user?.id) return;
    try {
      setIsSubscribing(true);
      let endpoint = null;
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager?.getSubscription();
        if (sub) {
          endpoint = sub.endpoint;
          await sub.unsubscribe().catch(() => {});
        }
      }
      const token = await getValidToken();
      if (token) {
        await unsubscribeFromPushNotificationsAction(user.id, endpoint, token);
      }
      setIsDeviceSubscribed(false);
      setDeviceCount((prev) => Math.max(0, prev - 1));
      toast.info('Push Paused on This Device', 'You can re-enable device alerts at any time.');
    } catch (err) {
      toast.error('Could Not Pause Alerts', err?.message || 'Please try again.');
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleSendTestAlert = async () => {
    setIsTesting(true);
    try {
      const token = await getValidToken();
      if (token) {
        const res = await sendTestPushAction(token);
        if (res?.sent > 0) {
          toast.success('Server Push Sent! 🔔', `Delivered to ${res.sent} registered device${res.sent === 1 ? '' : 's'}.`);
          setIsTesting(false);
          return;
        }
      }
      // Graceful local fallback if server push isn't active yet
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && 'showNotification' in reg) {
          await reg.showNotification('More Community 🔔', {
            body: 'Local push preview active on this device! Tap to open your feed.',
            icon: '/logo.png',
            badge: '/logo.png',
            data: { url: '/app' },
          });
          toast.success('Test notification sent!', 'Check your device notification banner.');
          return;
        }
      }
      toast.info('Notifications Active', 'Your device is registered to receive push alerts.');
    } catch {
      toast.info('Notifications Active', 'Your device is registered to receive push alerts.');
    } finally {
      setIsTesting(false);
    }
  };

  const handleTogglePref = async (key) => {
    if (!user?.id) return;
    const nextPrefs = { ...prefs, [key]: !prefs[key] };
    setPrefs(nextPrefs);
    setSavingPrefKey(key);
    try {
      const token = await getValidToken();
      if (token) {
        await updateNotificationPrefsAction(user.id, nextPrefs, token);
      }
    } catch {
      setPrefs(prefs);
      toast.error('Could not save preference', 'Please try again.');
    } finally {
      setSavingPrefKey(null);
    }
  };

  const isGranted = permission === 'granted';
  const isDenied = permission === 'denied';
  const isActive = isGranted && isDeviceSubscribed;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {/* Case 1: iPhone / iPad Safari tab (not yet installed to Home Screen) */}
      {!isSupported && isIosBrowserTab ? (
        <div
          style={{
            padding: '15px 16px',
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border-strong)',
            borderRadius: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'var(--brand-accent-soft)',
                border: '1px solid rgba(200, 90, 50, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Smartphone size={18} color="var(--brand-accent)" />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h4 style={{ margin: '0 0 2px', fontSize: '0.92rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                Push Notifications on iPhone / iPad
              </h4>
              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                On iOS, Apple unlocks push notifications as soon as you add <strong>More.</strong> to your Home Screen.
              </p>
            </div>
          </div>
          {onOpenInstallGuide && (
            <button
              type="button"
              onClick={onOpenInstallGuide}
              className="btn btn-primary interactive-press"
              style={{
                alignSelf: 'flex-start',
                padding: '8px 14px',
                borderRadius: '10px',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: '#FFFFFF',
              }}
            >
              Show 3-Step iPhone Setup →
            </button>
          )}
        </div>
      ) : !isSupported ? (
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
              flexShrink: 0,
            }}
          >
            <BellOff size={18} color="var(--ink-muted)" />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--ink-primary)' }}>
              Push Notifications Unavailable
            </div>
            <div style={{ fontSize: '0.77rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
              Install the app to your Home Screen or open in Chrome/Safari to enable device alerts.
            </div>
          </div>
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            padding: '14px 16px',
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border)',
            borderRadius: '14px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0, flex: 1 }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: isActive ? 'rgba(21, 128, 61, 0.12)' : 'var(--surface-elevated)',
                  border: isActive
                    ? '1px solid rgba(21, 128, 61, 0.28)'
                    : '1px solid var(--hairline-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Bell size={18} color={isActive ? '#15803D' : 'var(--brand-accent)'} />
              </div>
              <div style={{ minWidth: 0 }}>
                <h4 style={{ margin: '0 0 2px', fontSize: '0.92rem', fontWeight: 600, color: 'var(--ink-primary)' }}>
                  Push Notifications
                </h4>
                <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ink-muted)', lineHeight: 1.35 }}>
                  {isActive
                    ? `Active on this device${deviceCount > 1 ? ` (${deviceCount} devices linked)` : ''}`
                    : isDenied
                    ? 'Blocked in browser permissions — tap How to Enable'
                    : isGranted
                    ? 'Paused on this device — tap Enable to resume'
                    : 'Get instant alerts for meetups, messages & announcements'}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexShrink: 0, flexWrap: 'wrap' }}>
              {isActive ? (
                <>
                  <button
                    type="button"
                    disabled={isTesting}
                    onClick={handleSendTestAlert}
                    className="interactive-press"
                    style={{
                      padding: '6px 11px',
                      borderRadius: '999px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: isTesting ? 'wait' : 'pointer',
                    }}
                  >
                    {isTesting ? 'Sending...' : 'Send Test'}
                  </button>
                  <button
                    type="button"
                    disabled={isSubscribing}
                    onClick={unsubscribeFromNotifications}
                    className="interactive-press"
                    style={{
                      padding: '6px 11px',
                      borderRadius: '999px',
                      background: 'transparent',
                      border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-muted)',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Pause
                  </button>
                  <span
                    style={{
                      fontSize: '0.74rem',
                      color: '#15803D',
                      background: 'rgba(21, 128, 61, 0.12)',
                      border: '1px solid rgba(21, 128, 61, 0.28)',
                      padding: '6px 10px',
                      borderRadius: '999px',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <CheckCircle2 size={12} /> Active
                  </span>
                </>
              ) : isDenied ? (
                <button
                  type="button"
                  onClick={() => setShowDeniedHelp((prev) => !prev)}
                  className="interactive-press"
                  style={{
                    padding: '7px 12px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <HelpCircle size={14} color="var(--brand-accent)" />
                  {showDeniedHelp ? 'Hide Guide' : 'How to Enable'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={subscribeToNotifications}
                  disabled={isSubscribing}
                  className="btn btn-primary interactive-press"
                  style={{
                    padding: '8px 16px',
                    borderRadius: '10px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: '#FFFFFF',
                    cursor: isSubscribing ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  {isSubscribing ? <Loader2 size={16} className="animate-spin" /> : isGranted ? 'Resume Alerts' : 'Allow Alerts'}
                </button>
              )}
            </div>
          </div>

          {(isDenied || showDeniedHelp) && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: '12px',
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border-strong)',
                fontSize: '0.79rem',
                color: 'var(--ink-secondary)',
                lineHeight: 1.5,
              }}
            >
              <div style={{ fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '4px' }}>
                How to turn notifications back on:
              </div>
              <div>
                1. Tap the <strong>tune / lock icon</strong> on the left side of your browser&apos;s address bar.
                <br />
                2. Tap <strong>Permissions</strong> or <strong>Site settings</strong> → set <strong>Notifications</strong> to <strong>Allow</strong>.
                <br />
                3. Reload this page and tap <strong>Allow Alerts</strong>.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Per-Category Push Preferences (shown for signed-in users) */}
      {user?.id && (
        <div
          style={{
            padding: '14px 16px',
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border)',
            borderRadius: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <SlidersHorizontal size={14} color="var(--brand-accent)" />
            <span style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Alert Categories
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {PREF_ITEMS.map((item) => {
              const enabled = prefs[item.key] !== false;
              return (
                <div
                  key={item.key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--ink-primary)' }}>
                      {item.label}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                      {item.desc}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`Toggle ${item.label}`}
                    disabled={savingPrefKey === item.key}
                    onClick={() => handleTogglePref(item.key)}
                    style={{
                      width: '44px',
                      height: '24px',
                      borderRadius: '999px',
                      border: enabled ? 'none' : '1px solid var(--hairline-border-strong)',
                      background: enabled ? 'var(--brand-accent)' : 'var(--surface-elevated)',
                      cursor: 'pointer',
                      position: 'relative',
                      flexShrink: 0,
                      transition: 'background 0.18s ease',
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        top: '2px',
                        left: enabled ? '22px' : '2px',
                        width: '20px',
                        height: '20px',
                        borderRadius: '50%',
                        background: '#FFFFFF',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.22)',
                        transition: 'left 0.18s ease',
                      }}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
