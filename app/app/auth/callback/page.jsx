"use client";
import { Suspense, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '../../../src/lib/supabaseClient';

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    let active = true;
    const rawNext = searchParams?.get('next') || '/app';
    const safeNext = /^\/(?!\/)/.test(rawNext) ? rawNext : '/app';

    const redirectWithError = (message) => {
      if (!active) return;
      const params = new URLSearchParams();
      if (safeNext && safeNext !== '/app') params.set('redirect', safeNext);
      if (message) params.set('auth_error', message);
      router.replace(`/login?${params.toString()}`);
    };

    const finishSuccess = async () => {
      if (!active) return;
      try {
        const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aalData?.currentLevel === 'aal1' && aalData?.nextLevel === 'aal2') {
          if (!active) return;
          router.replace(`/login?mfa=1&redirect=${encodeURIComponent(safeNext)}`);
          return;
        }
      } catch {}
      if (!active) return;
      router.replace(safeNext);
    };

    // Check OAuth error returned in query or hash
    const queryErr = searchParams?.get('error_description') || searchParams?.get('error');
    const hashParams =
      typeof window !== 'undefined' && window.location.hash
        ? new URLSearchParams(window.location.hash.replace(/^#/, ''))
        : null;
    const hashErr = hashParams?.get('error_description') || hashParams?.get('error');

    if (queryErr || hashErr) {
      redirectWithError(queryErr || hashErr);
      return;
    }

    const code = searchParams?.get('code');

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED')) {
        finishSuccess();
      }
    });

    const timeout = setTimeout(() => {
      redirectWithError('Sign-in timed out while completing Google authentication. Please try again.');
    }, 10000);

    (async () => {
      try {
        // First check if detectSessionInUrl already completed the exchange
        const { data: existing, error: sessionErr } = await supabase.auth.getSession();
        if (sessionErr) {
          redirectWithError(sessionErr.message || 'Could not complete sign-in.');
          return;
        }
        if (existing?.session) {
          finishSuccess();
          return;
        }

        // Explicitly exchange PKCE code if detectSessionInUrl has not exchanged it yet
        if (code) {
          const { data, error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeErr) {
            // Re-check session in case auto-exchange raced and succeeded
            const { data: retryData } = await supabase.auth.getSession();
            if (retryData?.session) {
              finishSuccess();
              return;
            }
            redirectWithError(exchangeErr.message || 'Could not complete Google sign-in.');
            return;
          }
          if (data?.session) {
            finishSuccess();
            return;
          }
        }
      } catch (err) {
        redirectWithError(err?.message || 'Could not complete Google sign-in.');
      }
    })();

    return () => {
      active = false;
      clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, [router, searchParams]);

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: 'var(--slate-950)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'column',
        gap: '16px',
        padding: '24px',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          width: '40px',
          height: '40px',
          border: '3px solid rgba(235, 87, 56, 0.2)',
          borderTopColor: 'var(--teal-500)',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
        }}
      />
      <span style={{ color: 'var(--slate-300)', fontSize: '0.95rem', fontWeight: 600 }}>
        Completing sign-in...
      </span>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            minHeight: '100dvh',
            background: 'var(--slate-950)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        />
      }
    >
      <AuthCallbackContent />
    </Suspense>
  );
}
