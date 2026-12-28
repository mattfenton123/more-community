"use client";
import { useState, useEffect, useRef, Suspense } from 'react';
import { EnvelopeSimple as Mail, ArrowRight, Users, CalendarBlank as Calendar, ChatCircle as MessageCircle, Key as KeyRound, CheckCircle as CheckCircle2, WarningCircle as AlertCircle, Eye, EyeSlash as EyeOff } from '@phosphor-icons/react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabaseClient';
import MoreIcon from '../../src/components/ui/MoreIcon';
import { FALLBACK_IMAGES, LAUNCH_CITY } from '../../src/lib/constants';
import { checkPasswordStrengthAndBreach } from '../../src/lib/passwordSecurity';

function LoginScreenContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const joinCommunityParam = (searchParams?.get('joinCommunity') || '').trim();
  const rawRedirect =
    searchParams?.get('redirect') ||
    (joinCommunityParam ? `/community/${encodeURIComponent(joinCommunityParam)}` : '/app');
  const redirectTarget = /^\/(?!\/)/.test(rawRedirect) ? rawRedirect : '/app';
  const isJoinInvite = Boolean(
    redirectTarget.includes('/community/') || 
    redirectTarget.includes('/events/') || 
    Boolean(joinCommunityParam) ||
    searchParams?.get('action') === 'join' ||
    searchParams?.get('mode') === 'signup' ||
    searchParams?.get('signup') === '1'
  );

  const [email, setEmail] = useState(() => (searchParams?.get('email') || '').trim());
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState(() => (searchParams?.get('name') || '').trim());
  const [isSignUp, setIsSignUp] = useState(() => isJoinInvite);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [resetEmailSent, setResetEmailSent] = useState(false);
  const [signUpEmailSent, setSignUpEmailSent] = useState(false);
  const [resendNotice, setResendNotice] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(() => searchParams?.get('mfa') === '1');
  const [mfaFactorId, setMfaFactorId] = useState(null);
  const [mfaCode, setMfaCode] = useState('');
  const [isVerifyingMfa, setIsVerifyingMfa] = useState(false);
  const initialAuthError = searchParams?.get('auth_error');
  const allowSwitchAccount = searchParams?.get('switch') === '1';
  const [error, setError] = useState(() => (initialAuthError ? { title: 'Sign In Failed', message: initialAuthError } : null));
  const { authUser, isLoading: authLoading, signOut, signInWithEmail, signUpWithEmail, signInWithGoogle, resetPassword, resendConfirmationEmail } = useAuth();
  const hasRedirectedRef = useRef(false);

  // If the visitor is already signed in (or just signed in), check whether TOTP 2FA verification is required before redirecting
  useEffect(() => {
    let cancelled = false;
    let fallbackTimer = null;

    if (!authLoading && authUser && !allowSwitchAccount) {
      (async () => {
        try {
          const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
          if (cancelled) return;
          if (aalData?.currentLevel === 'aal1' && aalData?.nextLevel === 'aal2') {
            setMfaRequired(true);
            const { data: factorsData } = await supabase.auth.mfa.listFactors();
            if (cancelled) return;
            const verifiedTotp = (factorsData?.totp || []).find((f) => f.status === 'verified');
            setMfaFactorId(verifiedTotp?.id || null);
            return;
          }
        } catch {}

        if (cancelled) return;
        setMfaRequired(false);
        if (!hasRedirectedRef.current) {
          hasRedirectedRef.current = true;
          router.replace(redirectTarget);
        }
        // Safety net: if a Next.js App Router soft transition ever stalls while auth state hydrates, complete navigation cleanly
        fallbackTimer = setTimeout(() => {
          if (typeof window !== 'undefined' && window.location.pathname === '/login') {
            window.location.replace(redirectTarget);
          }
        }, 1500);
      })();

      return () => {
        cancelled = true;
        if (fallbackTimer) clearTimeout(fallbackTimer);
      };
    } else if (!authUser) {
      hasRedirectedRef.current = false;
      setMfaRequired(false);
      setMfaFactorId(null);
      setMfaCode('');
    }
  }, [authLoading, authUser, allowSwitchAccount, redirectTarget, router]);

  const handleVerifyMfa = async (e) => {
    e.preventDefault();
    const cleanCode = mfaCode.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6 || isVerifyingMfa) return;
    setIsVerifyingMfa(true);
    setError(null);
    try {
      let factorId = mfaFactorId;
      if (!factorId) {
        const { data: factorsData } = await supabase.auth.mfa.listFactors();
        const verifiedTotp = (factorsData?.totp || []).find((f) => f.status === 'verified');
        factorId = verifiedTotp?.id || null;
        setMfaFactorId(factorId);
      }
      if (!factorId) {
        throw new Error('No verified authenticator app factor found for this account.');
      }
      const { error: mfaErr } = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code: cleanCode,
      });
      if (mfaErr) throw mfaErr;
      setMfaRequired(false);
      hasRedirectedRef.current = true;
      router.replace(redirectTarget);
    } catch (err) {
      setError({
        title: 'Invalid Verification Code',
        message: err?.message || 'That 6-digit code did not match. Please try the current code from your authenticator app.',
      });
    } finally {
      setIsVerifyingMfa(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (isGoogleLoading || isLoading) return;
    setIsGoogleLoading(true);
    setError(null);
    try {
      const { error: oauthErr } = await signInWithGoogle(redirectTarget);
      if (oauthErr) {
        setError(formatAuthError(oauthErr));
        setIsGoogleLoading(false);
      }
    } catch (err) {
      setError(formatAuthError(err) || 'Could not start Google sign-in.');
      setIsGoogleLoading(false);
    }
  };

  const formatAuthError = (err) => {
    if (!err) return null;
    const msg = typeof err === 'string' ? err : err.message || '';
    const lower = msg.toLowerCase();
    if (lower.includes('error sending confirmation email')) {
      return {
        title: 'Email Confirmation Temporarily Busy',
        message: 'We have hit a temporary email sending limit right now. Please wait a couple of minutes and try again, or contact hello@morecommunity.app for help.',
        isEmailRateLimit: true,
      };
    }
    if (lower.includes('error sending recovery email')) {
      return {
        title: 'Recovery Email Failed',
        message: 'Could not send the password reset email due to provider rate limits. Please try again shortly or contact support.',
        isEmailRateLimit: true,
      };
    }
    if (lower.includes('email not confirmed')) {
      return {
        title: 'Email Not Confirmed',
        message: 'Your email address has not been verified yet. Please check your inbox or spam folder for your confirmation link.',
        isUnconfirmed: true,
      };
    }
    if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
      return {
        title: 'Google Sign-In Not Yet Enabled',
        message: 'Google sign-in is not currently enabled in authentication settings. Please sign in with email and password for now, or enable Google OAuth in the Supabase dashboard.',
      };
    }
    if (lower.includes('invalid login credentials')) {
      return {
        title: 'Sign In Failed',
        message: 'Invalid email or password. Please verify your credentials and try again.',
      };
    }
    return {
      title: 'Authentication Error',
      message: msg,
    };
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password.trim() || (isSignUp && !name.trim())) return;
    setIsLoading(true);
    setError(null);
    setResendNotice('');
    
    if (isSignUp) {
      const pwCheck = await checkPasswordStrengthAndBreach(password);
      if (!pwCheck.ok) {
        setError({ title: pwCheck.title, message: pwCheck.message });
        setIsLoading(false);
        return;
      }

      const { data, error: authErr } = await signUpWithEmail(email, password, name);
      if (authErr) {
        setError(formatAuthError(authErr));
        setIsLoading(false);
        return;
      }
      if (data?.session) {
        if (!hasRedirectedRef.current) {
          hasRedirectedRef.current = true;
          router.replace(redirectTarget);
        }
      } else if (Array.isArray(data?.user?.identities) && data.user.identities.length === 0) {
        // Supabase returns empty identities when an account with this email already exists
        setIsSignUp(false);
        setError({
          title: 'Account Already Exists',
          message: 'An account with this email address already exists. Please sign in below, or use "Forgot Password?" if you need to reset it.',
        });
      } else {
        // Confirmation email required
        setSignUpEmailSent(true);
      }
    } else {
      const { error: authErr } = await signInWithEmail(email, password);
      if (authErr) {
        setError(formatAuthError(authErr));
        setIsLoading(false);
        return;
      }
      // Let the authUser useEffect check MFA (aal1 -> aal2) and handle navigation once cleanly
    }
    setIsLoading(false);
  };

  const handleResendConfirmation = async () => {
    if (!email.trim()) return;
    setIsLoading(true);
    setResendNotice('');
    try {
      const { error: resendErr } = await resendConfirmationEmail(email.trim());
      if (resendErr) {
        setError(formatAuthError(resendErr));
      } else {
        setResendNotice('Confirmation email re-sent! Please check your inbox.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setError({ title: 'Missing Email', message: 'Please enter your email address.' });
      return;
    }
    setIsLoading(true);
    setError(null);

    try {
      const { error: resetError } = await resetPassword(email.trim());
      if (resetError) {
        setError(formatAuthError(resetError));
      } else {
        setResetEmailSent(true);
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };



  if (!authLoading && authUser && mfaRequired && !allowSwitchAccount) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: 'var(--surface-canvas)',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '400px',
            padding: '28px 24px',
            borderRadius: '20px',
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border-strong)',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--brand-accent)' }}>
            Two-Factor Verification
          </div>
          <h1 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.45rem', color: 'var(--ink-primary)' }}>
            Enter your 6-digit code
          </h1>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
            Open your authenticator app for <strong>{authUser.email || 'your account'}</strong> and enter the 6-digit security code.
          </p>
          <form onSubmit={handleVerifyMfa} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              aria-label="6-digit authenticator code"
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              style={{
                width: '100%',
                padding: '14px 16px',
                borderRadius: '12px',
                border: '1px solid var(--hairline-border-strong)',
                background: 'var(--surface-elevated)',
                color: 'var(--ink-primary)',
                fontSize: '1.35rem',
                fontWeight: 700,
                letterSpacing: '0.28em',
                textAlign: 'center',
                boxSizing: 'border-box',
              }}
            />
            {error && (
              <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '10px', padding: '10px 12px', color: '#f87171', fontSize: '0.82rem', textAlign: 'left' }}>
                {typeof error === 'object' ? error.message : error}
              </div>
            )}
            <button
              type="submit"
              disabled={isVerifyingMfa || mfaCode.length !== 6}
              className="btn btn-primary interactive-press"
              style={{ width: '100%', minHeight: '46px', borderRadius: '12px', fontWeight: 800, opacity: isVerifyingMfa || mfaCode.length !== 6 ? 0.5 : 1 }}
            >
              {isVerifyingMfa ? 'Verifying…' : 'Verify & Continue →'}
            </button>
          </form>
          <button
            type="button"
            onClick={async () => {
              await signOut?.();
              setMfaRequired(false);
              setMfaCode('');
              router.replace('/login?switch=1');
            }}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--ink-muted)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              padding: '6px',
            }}
          >
            Sign out &amp; use a different account
          </button>
        </div>
      </div>
    );
  }

  if (!authLoading && authUser && !allowSwitchAccount) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: 'var(--surface-canvas)',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '400px',
            padding: '28px 24px',
            borderRadius: '20px',
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border-strong)',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#10b981' }}>
            Already Signed In
          </div>
          <h1 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.45rem', color: 'var(--ink-primary)' }}>
            Opening More Community…
          </h1>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
            You’re signed in as <strong>{authUser.email || 'your account'}</strong>. Taking you straight into the app now.
          </p>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') window.location.assign(redirectTarget);
              else router.replace(redirectTarget);
            }}
            className="btn btn-primary interactive-press"
            style={{ width: '100%', minHeight: '46px', borderRadius: '12px', fontWeight: 800 }}
          >
            Open App Now →
          </button>
          <button
            type="button"
            onClick={async () => {
              await signOut?.();
              router.replace('/login?switch=1');
            }}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--ink-muted)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              padding: '6px',
            }}
          >
            Sign out &amp; use a different account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--slate-950)',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Full-bleed hero background */}
      <div style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: '55%',
        background: `url(${FALLBACK_IMAGES.general})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center 30%',
      }}>
        <div
          className="login-hero-fade"
          style={{
            position: 'absolute',
            inset: 0,
          }}
        />
      </div>

      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        alignItems: 'center',
        padding: '40px 24px',
        position: 'relative',
        zIndex: 1,
        maxWidth: '420px',
        margin: '0 auto',
        width: '100%',
      }}>
        {/* Logo & tagline area */}
        <div style={{ marginBottom: '32px', textAlign: 'center', width: '100%' }}>
          <img src={`/images/logo.webp`} alt="More Community" className="theme-invert" style={{ height: '32px', marginBottom: '16px', opacity: 0.92 }} />
          <h1 style={{
            fontFamily: 'var(--font-heading)',
            fontSize: '2.4rem',
            fontWeight: 700,
            margin: '0 0 8px 0',
            background: 'linear-gradient(135deg, var(--white) 0%, var(--slate-300) 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            lineHeight: 1.1,
          }}>
            Find your people in {LAUNCH_CITY}
          </h1>
          <p style={{ margin: '0 0 12px 0', fontSize: '0.92rem', color: 'var(--ink-secondary)', fontWeight: 500 }}>
            Scrolling isn&apos;t working. Meet locally instead.
          </p>
          
          {/* Value proposition labels */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', flexWrap: 'wrap', marginTop: '16px', marginBottom: '8px' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: 'var(--slate-400)', letterSpacing: '0.02em' }}>
              <MoreIcon name="events" size={16} tone="accent" color="var(--brand-accent)" /> Discover Events
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: 'var(--slate-400)', letterSpacing: '0.02em' }}>
              <MoreIcon name="chat" size={16} tone="amber" color="var(--amber-400)" /> Chat Locally
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: 'var(--slate-400)', letterSpacing: '0.02em' }}>
              <MoreIcon name="users" size={16} tone="spruce" color="var(--brand-secondary)" /> Meet IRL
            </span>
          </div>
        </div>

        {/* Login / Reset form */}
        <div style={{ width: '100%' }}>
          {isJoinInvite && !isForgotPassword && !resetEmailSent && !signUpEmailSent && (
            <div style={{
              background: 'linear-gradient(135deg, rgba(235, 87, 56, 0.15) 0%, rgba(235, 87, 56, 0.03) 100%)',
              border: '1px solid rgba(235, 87, 56,0.3)',
              borderRadius: '16px',
              padding: '14px 16px',
              marginBottom: '16px',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--white)', marginBottom: '4px' }}>
                👋 Welcome to More Community!
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--slate-300)', lineHeight: 1.4 }}>
                {isSignUp 
                  ? 'Create your free account below to join your community in seconds.' 
                  : 'Sign in to access your community.'}
              </div>
            </div>
          )}
          {isForgotPassword ? (
            <div style={{ marginBottom: '20px' }}>
              {resetEmailSent ? (
                <div style={{
                  background: 'rgba(235, 87, 56,0.1)',
                  border: '1px solid rgba(235, 87, 56,0.3)',
                  borderRadius: '16px',
                  padding: '20px',
                  textAlign: 'center',
                  marginBottom: '16px',
                }}>
                  <CheckCircle2 size={32} color="#22c55e" style={{ margin: '0 auto 12px' }} />
                  <h3 style={{ color: 'var(--white)', fontSize: '1.1rem', margin: '0 0 6px 0', fontWeight: 700 }}>Reset link sent!</h3>
                  <p style={{ color: 'var(--slate-300)', fontSize: '0.85rem', margin: 0, lineHeight: 1.5 }}>
                    Check your inbox at <strong>{email}</strong> for instructions to reset your password.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleForgotPassword}>
                  <div style={{ marginBottom: '14px', textAlign: 'left' }}>
                    <p style={{ color: 'var(--slate-300)', fontSize: '0.9rem', marginBottom: '12px', lineHeight: 1.4 }}>
                      Enter your email address and we'll send you a link to reset your password.
                    </p>
                    <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '14px', padding: '14px 16px', display: 'flex', alignItems: 'center', backdropFilter: 'blur(8px)' }}>
                      <input id="reset-email" name="email" type="email" autoComplete="email" aria-label="Email address" className="login-bare-input" placeholder="Email address" value={email} onChange={e => setEmail(e.target.value)} style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--ink-primary)', fontSize: '1rem', outline: 'none' }} />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading || !email.trim()}
                    className="btn btn-primary"
                    style={{
                      width: '100%',
                      borderRadius: '14px',
                      padding: '16px',
                      fontSize: '1.05rem',
                      fontWeight: 600,
                      opacity: (!email.trim() || isLoading) ? 0.4 : 1,
                      display: 'flex',
                      justifyContent: 'center',
                      alignItems: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                    }}
                  >
                    {isLoading ? 'Sending...' : 'Send Reset Link'} <ArrowRight size={20} />
                  </button>
                </form>
              )}

              <div style={{ textAlign: 'center', marginTop: '16px' }}>
                <button
                  type="button"
                  onClick={() => { setIsForgotPassword(false); setResetEmailSent(false); setError(''); }}
                  style={{ background: 'none', border: 'none', color: 'var(--teal-400)', fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer' }}
                >
                  ← Back to Sign In
                </button>
              </div>
            </div>
          ) : signUpEmailSent ? (
            <div style={{ marginBottom: '20px' }}>
              <div style={{
                background: 'rgba(235, 87, 56,0.1)',
                border: '1px solid rgba(235, 87, 56,0.3)',
                borderRadius: '16px',
                padding: '24px 20px',
                textAlign: 'center',
                marginBottom: '16px',
              }}>
                <CheckCircle2 size={36} color="var(--teal-400)" style={{ margin: '0 auto 12px' }} />
                <h3 style={{ color: 'var(--white)', fontSize: '1.2rem', margin: '0 0 8px 0', fontWeight: 700 }}>Check your email</h3>
                <p style={{ color: 'var(--slate-300)', fontSize: '0.9rem', margin: '0 0 16px 0', lineHeight: 1.5 }}>
                  We've sent an activation link to <strong>{email}</strong>. Please check your inbox and click the link to confirm your account.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={handleResendConfirmation}
                    disabled={isLoading}
                    style={{
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)',
                      padding: '10px',
                      borderRadius: '10px',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {isLoading ? 'Sending...' : 'Resend confirmation link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSignUpEmailSent(false); setIsSignUp(false); setError(null); }}
                    className="btn btn-primary"
                    style={{
                      padding: '12px',
                      borderRadius: '12px',
                      fontSize: '0.95rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Proceed to Sign In
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAuth} style={{ marginBottom: '20px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '10px' }}>
                {isSignUp && (
                  <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '14px', padding: '14px 16px', display: 'flex', alignItems: 'center', backdropFilter: 'blur(8px)' }}>
                    <input id="auth-name" name="name" type="text" autoComplete="name" aria-label="Full Name" className="login-bare-input" placeholder="Full Name" value={name} onChange={e => setName(e.target.value)} style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--ink-primary)', fontSize: '1rem', outline: 'none' }} />
                  </div>
                )}
                <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '14px', padding: '14px 16px', display: 'flex', alignItems: 'center', backdropFilter: 'blur(8px)' }}>
                  <input id="auth-email" name="email" type="email" autoComplete="email" aria-label="Email address" className="login-bare-input" placeholder="Email address" value={email} onChange={e => setEmail(e.target.value)} style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--ink-primary)', fontSize: '1rem', outline: 'none' }} />
                </div>
                <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border-strong)', borderRadius: '14px', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '8px', backdropFilter: 'blur(8px)' }}>
                  <input id="auth-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={isSignUp ? 'new-password' : 'current-password'} aria-label="Password" className="login-bare-input" placeholder={isSignUp ? 'Password (min 8 chars)' : 'Password'} value={password} onChange={e => setPassword(e.target.value)} style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--ink-primary)', fontSize: '1rem', outline: 'none' }} />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    style={{ background: 'none', border: 'none', color: 'var(--slate-400)', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center' }}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {!isSignUp && (
                <div style={{ textAlign: 'right', marginBottom: '14px' }}>
                  <button
                    type="button"
                    onClick={() => { setIsForgotPassword(true); setError(null); }}
                    style={{ background: 'none', border: 'none', color: 'var(--slate-400)', fontSize: '0.82rem', cursor: 'pointer', padding: '2px 4px' }}
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading || !email.trim() || !password.trim() || (isSignUp && !name.trim())}
                className="btn btn-primary"
                style={{
                  width: '100%',
                  borderRadius: '14px',
                  padding: '16px',
                  fontSize: '1.05rem',
                  fontWeight: 600,
                  opacity: (!email.trim() || !password.trim() || (isSignUp && !name.trim()) || isLoading) ? 0.4 : 1,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                }}
              >
                {isSignUp ? 'Create Account' : 'Sign In'} <ArrowRight size={20} />
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '14px 0' }}>
                <div style={{ flex: 1, height: '1px', background: 'var(--hairline-border-strong)' }} />
                <span style={{ color: 'var(--ink-muted)', fontSize: '0.76rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>or</span>
                <div style={{ flex: 1, height: '1px', background: 'var(--hairline-border-strong)' }} />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isGoogleLoading || isLoading}
                className="interactive-press"
                style={{
                  width: '100%',
                  borderRadius: '14px',
                  padding: '14px 16px',
                  fontSize: '0.96rem',
                  fontWeight: 700,
                  background: '#FFFFFF',
                  color: '#1F2937',
                  border: '1px solid var(--hairline-border-strong)',
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '10px',
                  cursor: isGoogleLoading ? 'wait' : 'pointer',
                  opacity: isGoogleLoading ? 0.7 : 1,
                }}
              >
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                {isGoogleLoading ? 'Connecting to Google...' : 'Continue with Google'}
              </button>
            </form>
          )}

          {!isForgotPassword && !signUpEmailSent && (
            <>
              <div style={{ textAlign: 'center', marginBottom: '14px' }}>
                <span style={{ color: 'var(--slate-400)', fontSize: '0.9rem' }}>
                  {isSignUp ? 'Already have an account?' : "Don't have an account?"}
                </span>
                <button 
                  onClick={() => { setIsSignUp(!isSignUp); setError(null); setResendNotice(''); }}
                  style={{ background: 'none', border: 'none', color: 'var(--teal-400)', fontWeight: 600, fontSize: '0.9rem', marginLeft: '8px', cursor: 'pointer' }}
                >
                  {isSignUp ? 'Sign In' : 'Sign Up'}
                </button>
              </div>
              <div style={{ textAlign: 'center', marginBottom: '16px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <button
                  type="button"
                  onClick={() => router.push('/partner?mode=sponsors')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--slate-300)',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    textUnderlineOffset: '3px'
                  }}
                >
                  Local business or workshop instructor? Open Partner &amp; Sponsor Portal →
                </button>
              </div>
            </>
          )}

          {resendNotice && (
            <div style={{
              background: 'rgba(34,197,94,0.1)',
              border: '1px solid rgba(34,197,94,0.3)',
              borderRadius: '12px',
              padding: '12px 16px',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              color: '#4ade80',
              fontSize: '0.85rem',
            }}>
              <CheckCircle2 size={16} />
              <span>{resendNotice}</span>
            </div>
          )}

          {error && (
            <div style={{
              background: 'rgba(239,68,68,0.1)',
              border: '1px solid rgba(239,68,68,0.3)',
              borderRadius: '14px',
              padding: '14px 16px',
              marginBottom: '16px',
              textAlign: 'left'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#f87171', fontWeight: 600, fontSize: '0.9rem', marginBottom: '6px' }}>
                <AlertCircle size={16} />
                {typeof error === 'object' ? error.title : 'Authentication Notice'}
              </div>
              <p style={{ color: 'var(--slate-300)', fontSize: '0.82rem', margin: 0, lineHeight: 1.5 }}>
                {typeof error === 'object' ? error.message : error}
              </p>
              {typeof error === 'object' && error.isUnconfirmed && (
                <button
                  type="button"
                  onClick={handleResendConfirmation}
                  disabled={isLoading}
                  style={{
                    marginTop: '10px',
                    background: 'rgba(235, 87, 56,0.15)',
                    border: '1px solid rgba(235, 87, 56,0.3)',
                    color: 'var(--teal-300)',
                    padding: '6px 12px',
                    borderRadius: '8px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Resend Confirmation Link
                </button>
              )}
            </div>
          )}

          {/* Social proof */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px 0' }}>
            <div style={{ display: 'flex' }}>
              {[
                { initials: 'TW', bg: 'linear-gradient(135deg, #EB5738, #D94628)' },
                { initials: 'SJ', bg: 'linear-gradient(135deg, #3b82f6, #1d4ed8)' },
                { initials: 'AC', bg: 'linear-gradient(135deg, #8b5cf6, #6d28d9)' },
                { initials: 'MF', bg: 'linear-gradient(135deg, #ec4899, #be185d)' }
              ].map((item, i) => (
                <div
                  key={i}
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    border: '2px solid var(--slate-950)',
                    marginLeft: i > 0 ? '-8px' : 0,
                    background: item.bg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.65rem',
                    fontWeight: 700,
                    color: '#ffffff',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
                  }}
                >
                  {item.initials}
                </div>
              ))}
            </div>
            <span style={{ color: 'var(--slate-400)', fontSize: '0.8rem' }}>Discover local clubs &amp; meetups in {LAUNCH_CITY}</span>
          </div>

          <p style={{ textAlign: 'center', color: 'var(--slate-600)', fontSize: '0.7rem', marginTop: '12px', lineHeight: 1.5 }}>
            By signing in, you agree to our{' '}
            <Link href="/legal/terms" style={{ color: 'inherit', textDecoration: 'underline' }}>Terms of Service</Link>,{' '}
            <Link href="/legal/privacy" style={{ color: 'inherit', textDecoration: 'underline' }}>Privacy Policy</Link> and{' '}
            <Link href="/legal/cookies" style={{ color: 'inherit', textDecoration: 'underline' }}>Cookies Policy</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginScreen() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100dvh', background: 'var(--slate-950)' }} />}>
      <LoginScreenContent />
    </Suspense>
  );
}
