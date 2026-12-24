"use client";

const recentFingerprints = new Map();
const DEDUPE_WINDOW_MS = 60_000;

const IGNORED_PATTERNS = [
  /ResizeObserver loop/i,
  /Script error\.?$/i,
  /Non-Error promise rejection captured/i,
  /AbortError/i,
  /NetworkError when attempting to fetch resource/i,
  /Load failed/i,
  /chrome-extension:\/\//i,
  /moz-extension:\/\//i,
  /safari-extension:\/\//i,
  /safari-web-extension:\/\//i,
  /webkit-masked-url:\/\//i,
  /iabjs:\/\//i, // Meta/Facebook Android In-App Browser internal WebView logger
  /Error invoking postMessage:\s*Java object is gone/i, // Android WebView unload bridge teardown
];

function shouldIgnore(message, stack) {
  const combined = `${message || ''} ${stack || ''}`;
  if (!combined.trim()) return true;
  return IGNORED_PATTERNS.some((re) => re.test(combined));
}

export function reportClientError({
  source = 'window_error',
  severity = 'error',
  message = '',
  stack = '',
  route = '',
  meta = {},
} = {}) {
  if (typeof window === 'undefined') return;
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return;
  }

  const cleanMessage = String(message || 'Unknown client error').slice(0, 500);
  const cleanStack = String(stack || '').slice(0, 3000);
  if (shouldIgnore(cleanMessage, cleanStack)) return;

  const resolvedRoute = route || `${window.location.pathname}${window.location.search || ''}`;
  const fingerprint = `${source}|${resolvedRoute}|${cleanMessage.slice(0, 120)}`;
  const now = Date.now();
  const prevTs = recentFingerprints.get(fingerprint);
  if (prevTs && now - prevTs < DEDUPE_WINDOW_MS) return;
  recentFingerprints.set(fingerprint, now);

  if (recentFingerprints.size > 50) {
    for (const [k, ts] of recentFingerprints.entries()) {
      if (now - ts > DEDUPE_WINDOW_MS) recentFingerprints.delete(k);
    }
  }

  const payload = JSON.stringify({
    source,
    severity,
    route: resolvedRoute,
    message: cleanMessage,
    stack: cleanStack,
    meta,
  });

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      const sent = navigator.sendBeacon('/api/monitoring/error', blob);
      if (sent) return;
    }
  } catch {}

  try {
    fetch('/api/monitoring/error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {}
}
