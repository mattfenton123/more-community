"use client";
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LockSimple as Lock, ArrowRight, CheckCircle as CheckCircle2, Eye, EyeSlash as EyeOff, Warning as AlertTriangle, ArrowLeft } from '@phosphor-icons/react';
import { supabase } from '../../src/lib/supabaseClient';
import { useToast } from '../../src/components/Toast';
import { checkPasswordStrengthAndBreach } from '../../src/lib/passwordSecurity';

export default function UpdatePasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [error, setError] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  useEffect(() => {
    let active = true;
    const verifySession = async () => {
      try {
        const params =
          typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const urlErr = params?.get('error_description') || params?.get('error');
        if (urlErr) {
          if (active) {
            setError(urlErr);
            setHasSession(false);
            setCheckingSession(false);
          }
          return;
        }

        // First check if detectSessionInUrl already completed the PKCE exchange
        const { data: initial } = await supabase.auth.getSession();
        if (initial?.session) {
          if (active) {
            setHasSession(true);
            setCheckingSession(false);
          }
          return;
        }

        // Explicitly exchange PKCE ?code= if present
        const code = params?.get('code');
        if (code) {
          const { data: exData, error: exErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exData?.session) {
            if (active) {
              setHasSession(true);
              setCheckingSession(false);
            }
            return;
          }
          if (exErr) {
            // Re-check in case auto-exchange raced and succeeded
            const { data: retry } = await supabase.auth.getSession();
            if (active) {
              setHasSession(Boolean(retry?.session));
              if (!retry?.session) setError(exErr.message || 'Reset link is invalid or expired.');
              setCheckingSession(false);
            }
            return;
          }
        }

        if (active) {
          setHasSession(false);
          setCheckingSession(false);
        }
      } catch (err) {
        if (active) {
          setError(err?.message || '');
          setHasSession(false);
          setCheckingSession(false);
        }
      }
    };
    verifySession();
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session) {
        setHasSession(true);
        setError('');
        setCheckingSession(false);
      }
    });
    return () => {
      active = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!password.trim()) return;
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const pwCheck = await checkPasswordStrengthAndBreach(password);
      if (!pwCheck.ok) {
        setError(pwCheck.message);
        setIsLoading(false);
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: password
      });

      if (updateError) {
        setError(updateError.message);
      } else {
        setIsSuccess(true);
        toast.success('Password updated!', 'Your new password is set.');
        setTimeout(() => {
          router.push('/app');
        }, 1500);
      }
    } catch (err) {
      setError(err.message || 'Failed to update password');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      background: 'var(--surface-canvas)',
      color: 'var(--ink-primary)',
      padding: '24px',
    }}>
      <div style={{
        width: '100%',
        maxWidth: '410px',
        background: 'var(--surface-card)',
        border: '1px solid var(--hairline-border)',
        borderRadius: '24px',
        padding: '32px 24px',
        textAlign: 'center',
        boxShadow: '0 20px 40px rgba(0,0,0,0.16)',
      }}>
        <div style={{
          width: '56px',
          height: '56px',
          borderRadius: '16px',
          background: !checkingSession && !hasSession && !isSuccess ? 'rgba(245, 158, 11, 0.12)' : 'var(--brand-accent-soft)',
          border: '1px solid var(--hairline-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 20px',
          color: 'var(--brand-accent)',
        }}>
          {isSuccess ? (
            <CheckCircle2 size={28} color="#22c55e" />
          ) : !checkingSession && !hasSession ? (
            <AlertTriangle size={26} color="#f59e0b" />
          ) : (
            <Lock size={26} />
          )}
        </div>

        <h1 style={{
          fontFamily: 'var(--font-heading)',
          fontSize: '1.55rem',
          color: 'var(--ink-primary)',
          margin: '0 0 8px 0',
          fontWeight: 800,
        }}>
          {isSuccess
            ? 'Password Updated!'
            : !checkingSession && !hasSession
            ? 'Reset Link Expired'
            : 'Set New Password'}
        </h1>

        <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', margin: '0 0 24px 0', lineHeight: 1.5 }}>
          {checkingSession
            ? 'Verifying your reset link...'
            : isSuccess
            ? 'Redirecting you to the app...'
            : !hasSession
            ? 'This password reset link is invalid or has already been used. Request a fresh reset link from the sign-in screen.'
            : 'Enter your new password below.'}
        </p>

        {!checkingSession && !hasSession && !isSuccess && (
          <button
            type="button"
            onClick={() => router.push('/login')}
            className="btn btn-primary interactive-press"
            style={{ width: '100%', borderRadius: '14px', padding: '14px', fontSize: '0.96rem', fontWeight: 700, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
          >
            Request New Reset Link <ArrowRight size={17} />
          </button>
        )}

        {!checkingSession && hasSession && !isSuccess && (
          <form onSubmit={handleUpdate} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '14px',
              padding: '13px 15px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}>
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="New password (min 8 chars)"
                value={password}
                onChange={e => setPassword(e.target.value)}
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--ink-primary)',
                  fontSize: '0.95rem',
                  outline: 'none',
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{ background: 'none', border: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: '2px', display: 'flex' }}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            <div style={{
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '14px',
              padding: '13px 15px',
              display: 'flex',
              alignItems: 'center',
            }}>
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--ink-primary)',
                  fontSize: '0.95rem',
                  outline: 'none',
                }}
              />
            </div>

            {error && (
              <p style={{ color: '#DC2626', fontSize: '0.84rem', margin: '4px 0 0', fontWeight: 600 }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading || !password.trim() || !confirmPassword.trim()}
              className="btn btn-primary interactive-press"
              style={{
                width: '100%',
                borderRadius: '14px',
                padding: '15px',
                fontSize: '0.98rem',
                fontWeight: 700,
                marginTop: '6px',
                opacity: (!password.trim() || !confirmPassword.trim() || isLoading) ? 0.5 : 1,
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
              }}
            >
              {isLoading ? 'Updating...' : 'Save Password'} <ArrowRight size={18} />
            </button>
          </form>
        )}

        {!isSuccess && (
          <button
            type="button"
            onClick={() => router.push('/login')}
            style={{
              marginTop: '18px',
              background: 'none',
              border: 'none',
              color: 'var(--ink-muted)',
              fontSize: '0.84rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <ArrowLeft size={14} /> Back to Sign In
          </button>
        )}
      </div>
    </div>
  );
}
