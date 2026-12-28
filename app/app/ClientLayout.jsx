"use client";

import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect, Component } from 'react';
import dynamic from 'next/dynamic';
import { IconContext } from '@phosphor-icons/react';
import { AppProvider, useAppContext } from '../src/context/AppContext';
import { ChatProvider } from '../src/context/ChatContext';
import { FeedProvider } from '../src/context/FeedContext';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { ToastProvider } from '../src/components/Toast';
import BottomNav from '../src/components/BottomNav';
import { supabase } from '../src/lib/supabaseClient';
import { reportClientError } from '../src/lib/clientMonitoring';
import { initPwaInstallListener } from '../src/lib/pwaInstall';

const AdminSimulateUserModal = dynamic(() => import('../src/components/admin/AdminSimulateUserModal'), { ssr: false });

// Custom Error Boundary that catches ALL errors including in providers
class GlobalErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error('GlobalErrorBoundary caught:', error, errorInfo);
    reportClientError({
      source: 'global_boundary',
      severity: 'fatal',
      message: error?.message || String(error || 'Client boundary crash'),
      stack: error?.stack || errorInfo?.componentStack || '',
    });
    const msg = String(error?.message || error || '');
    if (
      typeof window !== 'undefined' &&
      (/Loading chunk [\d\w-]+ failed/i.test(msg) || /ChunkLoadError/i.test(msg))
    ) {
      const key = 'more_chunk_reload_ts';
      const last = Number(sessionStorage.getItem(key) || 0);
      if (Date.now() - last > 15000) {
        sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
      }
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ background: '#1B1B1B', color: '#f8fafc', fontFamily: 'system-ui, sans-serif', padding: '40px 20px', minHeight: '100vh' }}>
          <div style={{ maxWidth: '600px', margin: '0 auto' }}>
            <h1 style={{ color: '#f43f5e', fontSize: '1.5rem', marginBottom: '12px' }}>⚠️ Something went wrong</h1>
            <p style={{ color: '#94a3b8', marginBottom: '20px' }}>The app encountered an error. Please try refreshing.</p>
            {process.env.NODE_ENV !== 'production' && (
              <div style={{ background: '#252525', borderRadius: '12px', padding: '16px', border: '1px solid #334155' }}>
                <pre style={{ color: '#fb7185', whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontSize: '0.85rem', margin: 0 }}>
                  {this.state.error?.message}
                </pre>
                <pre style={{ color: '#64748b', whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontSize: '0.75rem', marginTop: '12px' }}>
                  {this.state.error?.stack}
                </pre>
              </div>
            )}
            <button
              onClick={() => window.location.reload()}
              style={{ marginTop: '20px', padding: '12px 24px', background: '#EB5738', color: '#fff', border: 'none', borderRadius: '8px', fontSize: '0.9rem', cursor: 'pointer' }}
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

class SafeBottomNav extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error) {
    console.error('BottomNav crashed:', error);
  }
  render() {
    if (this.state.hasError) return null;
    return <BottomNav />;
  }
}

function GlobalSimulatorBar() {
  const { isSimulating, simulatedPersona, impersonatedUserId, users, communities, communityMemberships, exitSimulator, simulatorReadOnly, setSimulatorReadOnly } = useAppContext();
  const router = useRouter();
  const [showSwitchModal, setShowSwitchModal] = useState(false);

  if (!isSimulating) return null;

  const impersonatedUser = impersonatedUserId ? users?.find(u => u.id === impersonatedUserId) : null;
  const ledComm = impersonatedUser
    ? (communities || []).find(
        (c) =>
          c.leader_id === impersonatedUser.id ||
          (communityMemberships?.[c.id] || []).some(
            (m) => (m.userId || m.user_id) === impersonatedUser.id && (m.role === 'Leader' || m.role === 'Co-Leader')
          )
      )
    : null;
  const targetLabel = impersonatedUser
    ? `${impersonatedUser.name}${ledComm ? ` · ${ledComm.name}` : ' (Member)'}`
    : simulatedPersona === 'leader' ? 'Community Leader'
    : simulatedPersona === 'member' ? 'Regular Member'
    : simulatedPersona === 'sponsor' ? 'Local Business Sponsor'
    : simulatedPersona === 'partner' ? 'Experience Host'
    : simulatedPersona;

  return (
    <>
      <div style={{
        position: 'fixed',
        top: '12px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 999999,
        background: 'rgba(27, 27, 27, 0.96)',
        border: '1.5px solid #f59e0b',
        boxShadow: '0 10px 30px rgba(0,0,0,0.5), 0 0 15px rgba(245, 158, 11, 0.25)',
        borderRadius: '999px',
        padding: '6px 12px 6px 14px',
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        backdropFilter: 'blur(16px)',
        color: '#fff',
        fontSize: '0.78rem',
        fontWeight: 600,
        maxWidth: '94vw'
      }}>
        <div style={{
          width: '8px',
          height: '8px',
          borderRadius: '50%',
          background: '#f59e0b',
          boxShadow: '0 0 8px #f59e0b',
          flexShrink: 0
        }} />
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          Viewing as: <strong style={{ color: '#fbbf24' }}>{targetLabel}</strong>
        </span>
        <button
          type="button"
          onClick={() => setSimulatorReadOnly?.(!simulatorReadOnly)}
          title={simulatorReadOnly ? 'Read-only safety lock ON — click to allow live writes' : 'Live writes enabled — click to lock read-only'}
          className="interactive-press"
          style={{
            background: simulatorReadOnly ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.25)',
            border: simulatorReadOnly ? '1px solid rgba(16, 185, 129, 0.45)' : '1px solid rgba(239, 68, 68, 0.5)',
            color: simulatorReadOnly ? '#34d399' : '#fca5a5',
            fontWeight: 800,
            fontSize: '0.68rem',
            borderRadius: '999px',
            padding: '4px 9px',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}
        >
          {simulatorReadOnly ? '🔒 Safe' : '⚠️ Live'}
        </button>
        <button
          type="button"
          onClick={() => setShowSwitchModal(true)}
          className="interactive-press"
          style={{
            background: 'rgba(255,255,255,0.12)',
            border: '1px solid rgba(255,255,255,0.22)',
            color: '#fff',
            fontWeight: 700,
            fontSize: '0.72rem',
            borderRadius: '999px',
            padding: '4px 10px',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}
        >
          Switch
        </button>
        <button
          type="button"
          onClick={() => {
            exitSimulator();
            router.push('/admin');
          }}
          className="interactive-press"
          style={{
            background: '#f59e0b',
            border: 'none',
            color: '#090d16',
            fontWeight: 800,
            fontSize: '0.72rem',
            borderRadius: '999px',
            padding: '4px 11px',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}
        >
          Exit
        </button>
      </div>
      {showSwitchModal && (
        <AdminSimulateUserModal
          isOpen={showSwitchModal}
          onClose={() => setShowSwitchModal(false)}
        />
      )}
    </>
  );
}

function SuspendedAccountBanner() {
  const { user, isSimulating, exitSimulator } = useAppContext();
  const { signOut } = useAuth();
  const router = useRouter();
  const currentPath = usePathname();

  if (!user?.is_suspended || currentPath === '/login' || currentPath === '/admin') return null;

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 999998,
      background: 'rgba(18, 18, 18, 0.92)',
      backdropFilter: 'blur(14px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px'
    }}>
      <div style={{
        width: '100%',
        maxWidth: '440px',
        background: 'var(--surface-card)',
        border: '1.5px solid rgba(239, 68, 68, 0.45)',
        borderRadius: '24px',
        padding: '28px 24px',
        textAlign: 'center',
        boxShadow: '0 24px 60px rgba(0,0,0,0.6)'
      }}>
        <div style={{
          width: '60px',
          height: '60px',
          borderRadius: '50%',
          background: 'rgba(239, 68, 68, 0.14)',
          border: '1px solid rgba(239, 68, 68, 0.35)',
          color: '#ef4444',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 16px',
          fontSize: '1.6rem',
          fontWeight: 800
        }}>
          🚫
        </div>
        <h2 style={{ margin: '0 0 8px 0', fontSize: '1.35rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)' }}>
          Account Suspended
        </h2>
        <p style={{ margin: '0 0 20px 0', fontSize: '0.88rem', color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
          <strong>{user.name || 'This account'}</strong> has been suspended by a More. Community administrator and cannot access communities, messages, or events.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {isSimulating ? (
            <button
              type="button"
              onClick={() => {
                exitSimulator();
                router.push('/admin');
              }}
              className="btn btn-primary interactive-press"
              style={{
                width: '100%',
                padding: '12px 18px',
                borderRadius: '12px',
                fontWeight: 800,
                fontSize: '0.9rem',
                background: '#f59e0b',
                color: '#090d16',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              Exit Impersonation &amp; Return to Admin
            </button>
          ) : (
            <>
              <a
                href="mailto:support@morecommunity.app?subject=Account%20Suspension%20Appeal"
                className="btn btn-outline interactive-press"
                style={{
                  width: '100%',
                  padding: '11px 18px',
                  borderRadius: '12px',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  textDecoration: 'none',
                  display: 'inline-block',
                  boxSizing: 'border-box'
                }}
              >
                Contact Support
              </a>
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (typeof signOut === 'function') await signOut();
                  } catch {}
                  router.push('/login');
                }}
                className="interactive-press"
                style={{
                  width: '100%',
                  padding: '11px 18px',
                  borderRadius: '12px',
                  background: 'rgba(239, 68, 68, 0.14)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  color: '#ef4444',
                  fontWeight: 800,
                  fontSize: '0.88rem',
                  cursor: 'pointer'
                }}
              >
                Sign Out
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function MainLayout({ children }) {
  const currentPath = usePathname();
  const router = useRouter();
  const { user, isLoading: appLoading } = useAppContext();
  const { authUser, isLoading: authLoading } = useAuth();
  const isChatRoom = currentPath?.match(/^\/chat\/.+/);
  const hideTabBar = currentPath === '/login' || currentPath === '/dev-login' || currentPath === '/onboarding' || currentPath === '/auth/callback' || isChatRoom;
  const isDesktopFriendly = true;

  const isCommunityAdminRoute = Boolean(
    currentPath?.startsWith('/community/') && currentPath?.endsWith('/admin')
  );
  const isPublicRoute = Boolean(
    currentPath === '/' ||
    currentPath === '/login' ||
    currentPath === '/dev-login' ||
    currentPath === '/auth/callback' ||
    currentPath === '/discover' ||
    currentPath === '/events' ||
    currentPath === '/invite' ||
    currentPath === '/update-password' ||
    currentPath === '/leaderboard' ||
    currentPath?.startsWith('/events/') ||
    (currentPath?.startsWith('/community/') && !isCommunityAdminRoute) ||
    currentPath?.startsWith('/network/') ||
    currentPath?.startsWith('/legal/') ||
    currentPath === '/experiences' ||
    currentPath === '/partner' ||
    currentPath?.startsWith('/sponsors/') ||
    currentPath?.startsWith('/experiences/')
  );

  useEffect(() => {
    // Wait for auth to initialize
    if (authLoading || appLoading) return;

    if (!authUser && !isPublicRoute) {
      const searchStr = typeof window !== 'undefined' ? window.location.search || '' : '';
      const fullTarget = currentPath && currentPath !== '/' ? `${currentPath}${searchStr}` : '';
      const redirectUrl = fullTarget ? `/login?redirect=${encodeURIComponent(fullTarget)}` : '/login';
      router.push(redirectUrl);
      return;
    }

    if (authUser && user && user.onboarded === false && currentPath !== '/onboarding' && currentPath !== '/login' && !isPublicRoute) {
      router.push('/onboarding');
    }
  }, [authUser, user, authLoading, appLoading, currentPath, isPublicRoute, router]);

  // Enforce TOTP 2FA (aal2) across all protected routes when the user has an enrolled verified MFA factor
  useEffect(() => {
    if (authLoading || !authUser || isPublicRoute) return;
    let cancelled = false;
    supabase.auth.mfa
      .getAuthenticatorAssuranceLevel()
      .then(({ data }) => {
        if (cancelled) return;
        if (data?.currentLevel === 'aal1' && data?.nextLevel === 'aal2') {
          const searchStr = typeof window !== 'undefined' ? window.location.search || '' : '';
          const target = currentPath ? `${currentPath}${searchStr}` : '/app';
          router.replace(`/login?mfa=1&redirect=${encodeURIComponent(target)}`);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authUser, authLoading, isPublicRoute, currentPath, router]);

  useEffect(() => {
    initPwaInstallListener();
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(err => console.error('SW registration failed', err));
    }
  }, []);

  // Capture uncaught browser runtime errors and unhandled promise rejections in production
  useEffect(() => {
    const onWindowError = (event) => {
      reportClientError({
        source: 'window_error',
        severity: 'error',
        message: event?.error?.message || event?.message || 'Uncaught window error',
        stack: event?.error?.stack || `${event?.filename || ''}:${event?.lineno || 0}:${event?.colno || 0}`,
      });
    };
    const onUnhandledRejection = (event) => {
      const reason = event?.reason;
      reportClientError({
        source: 'unhandled_rejection',
        severity: 'error',
        message: reason?.message || (typeof reason === 'string' ? reason : 'Unhandled promise rejection'),
        stack: reason?.stack || '',
        meta: reason?.digest ? { digest: reason.digest } : {},
      });
    };
    window.addEventListener('error', onWindowError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => {
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
    };
  }, []);

  // Don't render content until auth checks are done (exempt public routes so guests can browse immediately)
  if (!isPublicRoute && (authLoading || (authUser && !user))) return (
    <div style={{ minHeight: '100dvh', background: 'var(--slate-950)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '16px' }}>
      <div style={{ width: '40px', height: '40px', border: '3px solid rgba(235, 87, 56,0.2)', borderTopColor: 'var(--teal-500)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
      <span style={{ color: 'var(--slate-400)', fontSize: '0.9rem' }}>Loading...</span>
    </div>
  );

  return (
    <div className={`app-container ${isDesktopFriendly ? 'desktop-mode' : ''}`}>
      <ChatProvider user={user}>
        <FeedProvider user={user}>
          <div className="app-content" style={hideTabBar ? { paddingBottom: 0 } : {}}>
            <GlobalSimulatorBar />
            <SuspendedAccountBanner />
            {children}
          </div>
          {!hideTabBar && <SafeBottomNav />}
        </FeedProvider>
      </ChatProvider>
    </div>
  );
}

export default function ClientLayout({ children }) {
  return (
    <GlobalErrorBoundary>
      <IconContext.Provider value={{ weight: 'duotone' }}>
        <AuthProvider>
          <AppProvider>
            <ToastProvider>
              <MainLayout>{children}</MainLayout>
            </ToastProvider>
          </AppProvider>
        </AuthProvider>
      </IconContext.Provider>
    </GlobalErrorBoundary>
  );
}
