export const STAGING_GATE_COOKIE = 'more_dev_gate';
export const STAGING_GATE_MAX_AGE = 60 * 60 * 24 * 14; // 14 days

const GATE_NAMESPACE = 'more-community-staging-gate-v1';

/**
 * Derives a deterministic HMAC-SHA256 hex token from the configured staging password.
 * Uses Web Crypto API so it works identically in Edge Middleware and Node.js route handlers.
 */
export async function computeStagingGateToken(secret) {
  if (!secret || typeof secret !== 'string') return '';
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(GATE_NAMESPACE));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Constant-time string comparison safe for Edge and Node runtimes.
 */
export function safeTokenEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Ensures post-unlock redirect stays on-origin (prevents open redirects).
 */
export function sanitizeNextPath(raw) {
  if (!raw || typeof raw !== 'string') return '/discover';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/discover';
  }
  if (trimmed === '/dev-login' || trimmed.startsWith('/dev-login?')) {
    return '/discover';
  }
  return trimmed;
}
