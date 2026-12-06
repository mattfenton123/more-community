import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function getAdminClient() {
  if (!serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function scrubSecrets(text) {
  if (!text) return '';
  return String(text)
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/(sk_(?:live|test)_[A-Za-z0-9]+)/g, '[STRIPE_KEY_REDACTED]')
    .replace(/(AIza[0-9A-Za-z\-_]{20,})/g, '[API_KEY_REDACTED]')
    .replace(/(eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,})/g, '[JWT_REDACTED]');
}

function truncate(val, maxLen) {
  const clean = scrubSecrets(val).trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
}

const ALLOWED_SOURCES = new Set([
  'client_boundary',
  'global_boundary',
  'window_error',
  'unhandled_rejection',
  'api_route',
  'cron',
  'stripe_webhook',
  'ai_route',
  'unknown',
]);

const ALLOWED_SEVERITIES = new Set(['warn', 'error', 'fatal']);

/**
 * Persists a sanitized production error record to public.app_error_logs
 * and optionally forwards critical alerts to ALERT_WEBHOOK_URL.
 * Never throws so caller responses are never disrupted.
 */
export async function logServerError({
  source = 'api_route',
  severity = 'error',
  route = '',
  message = 'Unknown error',
  stack = '',
  userId = null,
  userAgent = '',
  meta = {},
} = {}) {
  try {
    const safeSource = ALLOWED_SOURCES.has(source) ? source : 'unknown';
    const safeSeverity = ALLOWED_SEVERITIES.has(severity) ? severity : 'error';
    const safeMessage = truncate(message || 'Unknown error', 500);
    const safeStack = stack ? truncate(stack, 3000) : null;
    const safeRoute = route ? truncate(route, 250) : null;
    const safeUA = userAgent ? truncate(userAgent, 250) : null;
    const safeMeta =
      meta && typeof meta === 'object' && !Array.isArray(meta)
        ? JSON.parse(scrubSecrets(JSON.stringify(meta)).slice(0, 2000) || '{}')
        : {};

    const admin = getAdminClient();
    if (admin) {
      await admin.from('app_error_logs').insert({
        source: safeSource,
        severity: safeSeverity,
        route: safeRoute,
        message: safeMessage,
        stack: safeStack,
        user_id: userId ? String(userId).slice(0, 128) : null,
        user_agent: safeUA,
        meta: safeMeta,
      });
    }

    const webhookUrl = (process.env.ALERT_WEBHOOK_URL || '').trim();
    if (webhookUrl && /^https:\/\//i.test(webhookUrl) && (safeSeverity === 'error' || safeSeverity === 'fatal')) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            text: `[More Community ${safeSeverity.toUpperCase()}] (${safeSource}${safeRoute ? ` · ${safeRoute}` : ''}) ${safeMessage}`,
            source: safeSource,
            severity: safeSeverity,
            route: safeRoute,
            message: safeMessage,
            timestamp: new Date().toISOString(),
          }),
        });
      } catch {} finally {
        clearTimeout(timer);
      }
    }
  } catch (err) {
    console.error('logServerError internal failure:', err?.message || err);
  }
}
