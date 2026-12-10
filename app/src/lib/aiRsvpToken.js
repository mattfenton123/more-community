import crypto from 'crypto';

const DEFAULT_TTL_SECONDS = 24 * 60 * 60; // 24 hours

function getSigningSecret() {
  const secret =
    process.env.AI_RSVP_TOKEN_SECRET ||
    process.env.CRON_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    '';
  if (!secret) {
    // Deterministic server-only fallback for local dev/build without env secrets
    return 'more-community-ai-rsvp-dev-fallback-secret';
  }
  return secret;
}

function toBase64Url(input) {
  return Buffer.from(input).toString('base64url');
}

function signSegment(payloadB64) {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function createAiRsvpToken({
  eventId,
  name = '',
  email = '',
  plusOneName = '',
  source = 'ai_assistant',
  ttlSeconds = DEFAULT_TTL_SECONDS,
}) {
  if (!eventId) throw new Error('eventId is required');
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    eid: String(eventId),
    n: String(name || '').trim().slice(0, 80),
    e: String(email || '').trim().toLowerCase().slice(0, 120),
    p1: String(plusOneName || '').trim().slice(0, 80),
    src: String(source || 'ai_assistant').trim().slice(0, 40),
    iat: nowSec,
    exp: nowSec + Math.min(72 * 3600, Math.max(300, Number(ttlSeconds) || DEFAULT_TTL_SECONDS)),
  };
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const sig = signSegment(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifyAiRsvpToken(token, expectedEventId = null) {
  if (!token || typeof token !== 'string') {
    return { valid: false, error: 'Missing token' };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { valid: false, error: 'Malformed token' };
  }
  const [payloadB64, providedSig] = parts;
  const expectedSig = signSegment(payloadB64);

  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, error: 'Invalid token signature' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed?.eid || !parsed?.exp || nowSec > Number(parsed.exp)) {
      return { valid: false, error: 'This AI booking link has expired. You can still RSVP directly below.' };
    }
    if (expectedEventId && String(parsed.eid) !== String(expectedEventId)) {
      return { valid: false, error: 'This link was prepared for a different event.' };
    }
    return {
      valid: true,
      data: {
        eventId: String(parsed.eid),
        name: String(parsed.n || ''),
        email: String(parsed.e || ''),
        plusOneName: String(parsed.p1 || ''),
        source: String(parsed.src || 'ai_assistant'),
      },
    };
  } catch {
    return { valid: false, error: 'Corrupt token payload' };
  }
}
