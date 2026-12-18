"use client";
import { useEffect } from 'react';
import { reportClientError } from '../src/lib/clientMonitoring';

function isStaleChunkError(err) {
  const txt = `${err?.name || ''} ${err?.message || ''} ${err?.stack || ''}`;
  return /ChunkLoadError|Loading chunk \d+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i.test(txt);
}

export default function GlobalError({ error, reset }) {
  useEffect(() => {
    console.error('More Community global error:', error);
    if (isStaleChunkError(error) && typeof window !== 'undefined') {
      try {
        const lastReload = Number(sessionStorage.getItem('more_chunk_reload_at') || 0);
        if (!lastReload || Date.now() - lastReload > 30_000) {
          sessionStorage.setItem('more_chunk_reload_at', String(Date.now()));
          window.location.reload();
          return;
        }
      } catch {}
    }
    reportClientError({
      source: 'global_boundary',
      severity: isStaleChunkError(error) ? 'warn' : 'fatal',
      message: error?.message || String(error || 'Global layout error'),
      stack: error?.stack || '',
      meta: error?.digest ? { digest: error.digest } : {},
    });
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          background: '#121212',
          color: '#F4F1EA',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '440px',
            background: '#1B1B1B',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            borderRadius: '24px',
            padding: '32px 24px',
          }}
        >
          <div
            style={{
              fontSize: '0.75rem',
              fontWeight: 800,
              color: '#EB5738',
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
              marginBottom: '8px',
            }}
          >
            More Community
          </div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: '0 0 10px 0' }}>
            Something unexpected happened
          </h1>
          <p style={{ color: '#A8A29E', fontSize: '0.92rem', lineHeight: 1.6, margin: '0 0 24px 0' }}>
            Please reload the app to pick up where you left off.
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={() => (typeof reset === 'function' ? reset() : window.location.reload())}
              style={{
                padding: '11px 22px',
                borderRadius: '999px',
                border: 'none',
                background: '#EB5738',
                color: '#FFFFFF',
                fontSize: '0.9rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Try Again
            </button>
            <a
              href="/"
              style={{
                padding: '11px 22px',
                borderRadius: '999px',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                background: 'rgba(255, 255, 255, 0.06)',
                color: '#F4F1EA',
                fontSize: '0.9rem',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Return Home
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
