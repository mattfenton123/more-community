"use client";
import { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { LockSimple as Lock, ArrowRight, Eye, EyeSlash as EyeOff, ShieldWarning as ShieldAlert } from '@phosphor-icons/react';
import { sanitizeNextPath } from '../../src/lib/stagingAuth';

function DevLoginContent() {
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams?.get('next') || '/discover');

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password.trim() || isSubmitting) return;
    setError('');
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/dev-gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, next: nextPath }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Incorrect team password.');
        setIsSubmitting(false);
        return;
      }
      window.location.assign(data?.redirect || nextPath);
    } catch {
      setError('Could not reach the server. Please try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <main
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        background: 'var(--surface-canvas)',
        color: 'var(--ink-primary)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '410px',
          background: 'var(--surface-card)',
          border: '1px solid var(--hairline-border-strong)',
          borderRadius: '20px',
          padding: '32px 26px',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.25)',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          <img
            src="/images/logo.webp"
            alt="More Community"
            className="theme-invert"
            style={{ height: '30px', marginBottom: '14px' }}
          />
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '999px',
              background: 'rgba(245, 158, 11, 0.14)',
              border: '1px solid rgba(245, 158, 11, 0.38)',
              color: '#d97706',
              fontSize: '0.7rem',
              fontWeight: 800,
              letterSpacing: '0.07em',
              textTransform: 'uppercase',
              marginBottom: '12px',
            }}
          >
            <Lock size={12} /> Team Dev / Staging Server
          </div>
          <h1
            style={{
              fontFamily: 'var(--font-heading)',
              fontSize: '1.55rem',
              fontWeight: 700,
              margin: '0 0 8px 0',
              color: 'var(--ink-primary)',
            }}
          >
            Enter Team Password
          </h1>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
            Isolated sandbox connected to the Dev database &amp; Stripe Test Mode. Nothing tested here affects live production.
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div
            style={{
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '14px',
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '14px',
            }}
          >
            <input
              id="dev-gate-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              autoFocus
              aria-label="Team staging password"
              className="login-bare-input"
              placeholder="Team password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: 'var(--ink-primary)',
                fontSize: '0.98rem',
              }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--ink-muted)',
                cursor: 'pointer',
                padding: '2px',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#ef4444',
                fontSize: '0.82rem',
                fontWeight: 600,
                marginBottom: '14px',
              }}
            >
              <ShieldAlert size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || !password.trim()}
            className="btn btn-primary"
            style={{
              width: '100%',
              borderRadius: '14px',
              padding: '14px',
              fontSize: '0.98rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              opacity: isSubmitting || !password.trim() ? 0.5 : 1,
              cursor: isSubmitting ? 'wait' : 'pointer',
            }}
          >
            {isSubmitting ? 'Verifying...' : 'Unlock Dev Server'} <ArrowRight size={18} />
          </button>
        </form>

        <p style={{ margin: '18px 0 0', textAlign: 'center', fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
          Looking for the live site?{' '}
          <a href="https://www.morecommunity.app" style={{ color: 'var(--brand-accent)', textDecoration: 'underline' }}>
            Go to morecommunity.app
          </a>
        </p>
      </div>
    </main>
  );
}

export default function DevLoginPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100dvh', background: 'var(--surface-canvas)' }} />}>
      <DevLoginContent />
    </Suspense>
  );
}
