"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Warning as AlertTriangle, ArrowsClockwise as RefreshCw, Compass } from '@phosphor-icons/react';
import { reportClientError } from '../src/lib/clientMonitoring';

function isStaleChunkError(err) {
  const txt = `${err?.name || ''} ${err?.message || ''} ${err?.stack || ''}`;
  return /ChunkLoadError|Loading chunk \d+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i.test(txt);
}

export default function AppErrorBoundary({ error, reset }) {
  const [isAutoReloading, setIsAutoReloading] = useState(false);

  useEffect(() => {
    console.error('More Community route error:', error);

    // Gracefully recover from Next.js post-deploy stale chunk mismatches with a single guarded reload
    if (isStaleChunkError(error) && typeof window !== 'undefined') {
      try {
        const lastReload = Number(sessionStorage.getItem('more_chunk_reload_at') || 0);
        if (!lastReload || Date.now() - lastReload > 30_000) {
          sessionStorage.setItem('more_chunk_reload_at', String(Date.now()));
          setIsAutoReloading(true);
          window.location.reload();
          return;
        }
      } catch {}
    }

    reportClientError({
      source: 'client_boundary',
      severity: isStaleChunkError(error) ? 'warn' : 'error',
      message: error?.message || String(error || 'Route error'),
      stack: error?.stack || '',
      meta: error?.digest ? { digest: error.digest } : {},
    });
  }, [error]);

  if (isAutoReloading) {
    return (
      <div
        role="status"
        style={{
          minHeight: '100dvh',
          background: 'var(--surface-canvas)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '32px 20px',
          textAlign: 'center',
          color: 'var(--ink-primary)',
        }}
      >
        <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
          Updating to the latest version…
        </div>
        <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: '6px' }}>
          Refreshing this page automatically.
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      style={{
        minHeight: '100dvh',
        background: 'var(--surface-canvas)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 20px',
        textAlign: 'center',
        color: 'var(--ink-primary)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '460px',
          background: 'var(--surface-card)',
          border: '1px solid var(--hairline-border-strong)',
          borderRadius: '24px',
          padding: '32px 24px',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.22)',
        }}
      >
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'var(--brand-accent-soft)',
            border: '1px solid rgba(235, 87, 56, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 18px',
            color: 'var(--brand-accent)',
          }}
        >
          <AlertTriangle size={30} />
        </div>

        <div
          style={{
            fontSize: '0.75rem',
            fontWeight: 800,
            color: 'var(--brand-accent)',
            textTransform: 'uppercase',
            letterSpacing: '0.1em',
            marginBottom: '8px',
          }}
        >
          Something Went Wrong
        </div>

        <h1
          style={{
            fontFamily: 'var(--font-heading)',
            fontSize: '1.65rem',
            fontWeight: 800,
            margin: '0 0 10px 0',
            letterSpacing: '-0.02em',
            color: 'var(--ink-primary)',
          }}
        >
          We hit a small snag
        </h1>

        <p
          style={{
            color: 'var(--ink-secondary)',
            fontSize: '0.92rem',
            lineHeight: 1.6,
            margin: '0 0 24px 0',
          }}
        >
          This page ran into an unexpected hiccup. Try refreshing the view, or head back to Discover while we keep everything else running smoothly.
        </p>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            onClick={() => (typeof reset === 'function' ? reset() : window.location.reload())}
            className="btn btn-primary interactive-press"
            style={{
              padding: '11px 20px',
              borderRadius: '999px',
              fontSize: '0.9rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              color: '#FFFFFF',
            }}
          >
            <RefreshCw size={16} /> Try Again
          </button>

          <Link
            href="/discover"
            className="interactive-press"
            style={{
              padding: '11px 20px',
              borderRadius: '999px',
              fontSize: '0.9rem',
              fontWeight: 600,
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              textDecoration: 'none',
            }}
          >
            <Compass size={16} /> Discover
          </Link>
        </div>
      </div>
    </div>
  );
}
