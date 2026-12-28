import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const ALERT_RECIPIENT = (process.env.ALERT_EMAIL || 'mattfenton123@gmail.com').trim();
const SENDER_EMAIL = process.env.RESEND_FROM_EMAIL || 'More Community <onboarding@resend.dev>';
const SITE_ORIGIN = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');

const ADMIN_ALERT_USER_IDS = [
  'a31edbf0-db87-4a32-b108-c13d365adbf8', // Alex
];

// Per-instance alert cooldown so a sudden spike never spams inbox
const recentAlertFingerprints = new Map();
const ALERT_COOLDOWN_MS = 10 * 60 * 1000;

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

function normalizeRouteGroup(route = '') {
  const clean = String(route || '').split('?')[0].trim();
  if (!clean) return '';
  return clean
    .replace(/^\/events\/[^/]+/i, '/events/:slug')
    .replace(/^\/community\/[^/]+/i, '/community/:slug')
    .replace(/^\/profile\/[^/]+/i, '/profile/:id')
    .replace(/^\/chat\/dm\/[^/]+/i, '/chat/dm/:id')
    .replace(/^\/chat\/event\/[^/]+/i, '/chat/event/:id')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':uuid');
}

function normalizeMessageForFingerprint(message = '') {
  return String(message || '')
    .trim()
    .replace(/https?:\/\/[^\s)]+/g, '[url]')
    .replace(/\b\d{4,}\b/g, ':num')
    .slice(0, 180)
    .toLowerCase();
}

function buildErrorFingerprint(source, route, message) {
  return `${source}::${normalizeRouteGroup(route)}::${normalizeMessageForFingerprint(message)}`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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

async function sendAdminErrorAlertEmail({ source, severity, route, message, stack }) {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (!resendKey || !ALERT_RECIPIENT) return;

  const isStaging =
    process.env.NEXT_PUBLIC_APP_ENV === 'staging' ||
    process.env.VERCEL_ENV === 'preview' ||
    /dev\.morecommunity\.app|more-community-git-dev/i.test(SITE_ORIGIN);

  // Avoid noisy alert emails from preview/dev branches unless explicitly opted in
  if (isStaging && process.env.ALERT_ON_STAGING !== 'true') return;

  const envLabel = isStaging ? 'STAGING' : 'PRODUCTION';
  const subject = `[More ${envLabel} ${severity.toUpperCase()}] ${source}${route ? ` · ${route}` : ''}`;
  const adminUrl = `${SITE_ORIGIN}/admin?tab=config#error-monitor`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background: #141210; color: #F4F1EA; border-radius: 16px;">
      <div style="font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #EB5738; margin-bottom: 6px;">
        More Community · Automatic Error Alert (${escapeHtml(envLabel)})
      </div>
      <h2 style="margin: 0 0 12px; font-size: 18px; color: #FFFFFF;">
        New ${escapeHtml(severity.toUpperCase())} in ${escapeHtml(source)}
      </h2>
      <div style="padding: 12px 14px; border-radius: 10px; background: #1E1B18; border: 1px solid rgba(235,87,56,0.35); margin-bottom: 14px;">
        <div style="font-size: 12px; color: #B8AFA4; margin-bottom: 4px;">
          Route: <strong style="color: #F4F1EA;">${escapeHtml(route || 'N/A')}</strong>
        </div>
        <div style="font-size: 14px; font-weight: 700; color: #FFFFFF; word-break: break-word;">
          ${escapeHtml(message)}
        </div>
      </div>
      ${
        stack
          ? `<pre style="padding: 12px; border-radius: 10px; background: #0C0B0A; color: #D6CFC7; font-size: 11px; overflow-x: auto; white-space: pre-wrap; margin: 0 0 16px;">${escapeHtml(stack.slice(0, 1200))}</pre>`
          : ''
      }
      <a href="${escapeHtml(adminUrl)}" style="display: inline-block; padding: 10px 18px; border-radius: 10px; background: #EB5738; color: #FFFFFF; font-weight: 700; font-size: 13px; text-decoration: none;">
        Open /admin Error Monitor &rarr;
      </a>
      <p style="margin: 14px 0 0; font-size: 11px; color: #9C948B;">
        Duplicates of this same error are automatically grouped so you only receive one alert per new issue. From /admin on your phone you can tap <strong>Draft Fix PR</strong> to spin up an AI fix PR or tap <strong>Resolve</strong>.
      </p>
    </div>
  `;

  try {
    const resend = new Resend(resendKey);
    await resend.emails.send({
      from: SENDER_EMAIL,
      to: ALERT_RECIPIENT,
      subject,
      html,
    });
  } catch (mailErr) {
    console.warn('Error alert email skipped:', mailErr?.message || mailErr);
  }
}

/**
 * Persists a sanitized production error record to public.app_error_logs
 * with automatic deduplication (groups repeat occurrences of the same
 * unresolved issue) and instant admin alerts on genuinely new errors.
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
    let safeMeta = {};
    if (meta && typeof meta === 'object' && !Array.isArray(meta)) {
      const scrubbed = scrubSecrets(JSON.stringify(meta));
      if (scrubbed.length <= 1800) {
        try {
          safeMeta = JSON.parse(scrubbed);
        } catch {
          safeMeta = { raw: scrubbed.slice(0, 1600) };
        }
      } else {
        // Safely truncate large metadata objects without breaking JSON parsing
        safeMeta = { truncated: true, preview: scrubbed.slice(0, 1600) };
      }
      // Never allow untrusted callers to spoof or overwrite server-managed auto_fix metadata
      if (safeMeta && typeof safeMeta === 'object' && 'auto_fix' in safeMeta) {
        delete safeMeta.auto_fix;
      }
    }

    const nowIso = new Date().toISOString();
    const fingerprint = buildErrorFingerprint(safeSource, safeRoute, safeMessage);
    let isBrandNewIssue = true;

    const admin = getAdminClient();
    if (admin) {
      // Check for an existing unresolved error matching the same fingerprint (or exact source + message)
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const { data: openRecent } = await admin
        .from('app_error_logs')
        .select('id, source, route, message, meta, created_at')
        .eq('resolved', false)
        .eq('source', safeSource)
        .gte('created_at', sevenDaysAgo)
        .order('created_at', { ascending: false })
        .limit(35);

      const existing = (openRecent || []).find((row) => {
        if (row?.meta?.fingerprint && row.meta.fingerprint === fingerprint) return true;
        return buildErrorFingerprint(row.source, row.route, row.message) === fingerprint;
      });

      if (existing?.id) {
        isBrandNewIssue = false;
        const prevMeta = existing.meta && typeof existing.meta === 'object' ? existing.meta : {};
        const nextCount = Number(prevMeta.count || 1) + 1;
        await admin
          .from('app_error_logs')
          .update({
            created_at: nowIso,
            route: safeRoute || existing.route,
            stack: safeStack || undefined,
            meta: {
              ...prevMeta,
              ...safeMeta,
              fingerprint,
              count: nextCount,
              first_seen_at: prevMeta.first_seen_at || existing.created_at || nowIso,
              last_seen_at: nowIso,
              last_route: safeRoute || prevMeta.last_route || existing.route,
            },
          })
          .eq('id', existing.id);
      } else {
        await admin.from('app_error_logs').insert({
          source: safeSource,
          severity: safeSeverity,
          route: safeRoute,
          message: safeMessage,
          stack: safeStack,
          user_id: userId ? String(userId).slice(0, 128) : null,
          user_agent: safeUA,
          meta: {
            ...safeMeta,
            fingerprint,
            count: 1,
            first_seen_at: nowIso,
            last_seen_at: nowIso,
            last_route: safeRoute,
          },
        });
      }

      // Send an in-app notification to admins for genuinely new high-severity issues
      if (isBrandNewIssue && (safeSeverity === 'error' || safeSeverity === 'fatal')) {
        try {
          const { data: adminUsers } = await admin
            .from('users')
            .select('id')
            .or(`role.eq.Admin,id.in.(${ADMIN_ALERT_USER_IDS.join(',')})`)
            .limit(10);
          const recipientIds = [...new Set((adminUsers || []).map((u) => u.id).filter(Boolean))];
          if (recipientIds.length > 0) {
            await admin.from('notifications').insert(
              recipientIds.map((uid) => ({
                user_id: uid,
                type: 'alert',
                title: `⚠️ New ${safeSeverity.toUpperCase()} logged (${safeSource})`,
                message: `${safeRoute ? `${safeRoute}: ` : ''}${safeMessage.slice(0, 140)}`,
                link: '/admin?tab=config#error-monitor',
                is_read: false,
              }))
            );
          }
        } catch {}
      }
    }

    // Only fire external email/webhook alerts for brand-new unresolved errors (respecting cooldown)
    if (isBrandNewIssue && (safeSeverity === 'error' || safeSeverity === 'fatal')) {
      const lastAlertAt = recentAlertFingerprints.get(fingerprint) || 0;
      if (Date.now() - lastAlertAt > ALERT_COOLDOWN_MS) {
        recentAlertFingerprints.set(fingerprint, Date.now());
        if (recentAlertFingerprints.size > 200) {
          const oldestKey = recentAlertFingerprints.keys().next().value;
          if (oldestKey) recentAlertFingerprints.delete(oldestKey);
        }

        await sendAdminErrorAlertEmail({
          source: safeSource,
          severity: safeSeverity,
          route: safeRoute,
          message: safeMessage,
          stack: safeStack,
        });

        const webhookUrl = (process.env.ALERT_WEBHOOK_URL || '').trim();
        if (webhookUrl && /^https:\/\//i.test(webhookUrl)) {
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
                timestamp: nowIso,
              }),
            });
          } catch {} finally {
            clearTimeout(timer);
          }
        }
      }
    }
  } catch (err) {
    console.error('logServerError internal failure:', err?.message || err);
  }
}
