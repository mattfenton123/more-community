import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

if (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
  try {
    webpush.setVapidDetails(
      'mailto:admin@more-community.com',
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
      process.env.VAPID_PRIVATE_KEY
    );
  } catch (e) {
    console.error('Failed to initialize webpush:', e);
  }
}

function isValidServerKey(key, url) {
  if (!key) return false;
  if (key.startsWith('sb_secret_')) return true;
  try {
    const parts = key.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
    if (payload.ref) {
      const urlHost = new URL(url).hostname;
      if (!urlHost.includes(payload.ref)) return false;
    }
    return payload.role === 'service_role';
  } catch {
    return false;
  }
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';
const rawServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const serverKey = isValidServerKey(rawServiceKey, supabaseUrl) ? rawServiceKey : supabaseAnonKey;

const supabaseAdmin = createClient(supabaseUrl, serverKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export const DEFAULT_NOTIFICATION_PREFS = {
  reminders: true,
  announcements: true,
  messages: true,
  leader_alerts: true,
};

export function normalizePushRecord(row) {
  if (!row) {
    return { subscriptions: [], prefs: { ...DEFAULT_NOTIFICATION_PREFS } };
  }
  const subscriptions = Array.isArray(row.subscriptions)
    ? row.subscriptions.filter((s) => s?.endpoint)
    : [];
  const prefs = {
    ...DEFAULT_NOTIFICATION_PREFS,
    ...(row.prefs && typeof row.prefs === 'object' ? row.prefs : {}),
  };
  return { subscriptions, prefs };
}

export async function loadPushRecord(userId) {
  const { data } = await supabaseAdmin
    .from('user_push_subscriptions')
    .select('subscriptions, prefs')
    .eq('user_id', userId)
    .maybeSingle();
  return normalizePushRecord(data);
}

export async function savePushRecord(userId, record) {
  const { error } = await supabaseAdmin
    .from('user_push_subscriptions')
    .upsert(
      [
        {
          user_id: userId,
          subscriptions: Array.isArray(record.subscriptions) ? record.subscriptions : [],
          prefs: { ...DEFAULT_NOTIFICATION_PREFS, ...(record.prefs || {}) },
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'user_id' }
    );
  if (error) {
    console.error('Failed to save push record:', error.message);
  }
}

/**
 * Server-only push sender (NOT a "use server" Server Action, so it cannot be called directly over HTTP).
 */
export async function sendPushNotificationToUser(userId, payload, category = null) {
  if (!userId || !payload) return { sent: 0, total: 0 };
  const record = await loadPushRecord(userId);
  if (category && record.prefs[category] === false) {
    return { sent: 0, total: record.subscriptions.length, muted: true };
  }
  if (record.subscriptions.length === 0) return { sent: 0, total: 0 };

  const staleEndpoints = new Set();
  let sent = 0;

  await Promise.allSettled(
    record.subscriptions.map(async (subscription) => {
      try {
        await webpush.sendNotification(subscription, JSON.stringify(payload));
        sent += 1;
      } catch (e) {
        console.error('Push notification failed:', e?.statusCode || e?.message || e);
        if (e?.statusCode === 410 || e?.statusCode === 404) {
          staleEndpoints.add(subscription.endpoint);
        }
      }
    })
  );

  if (staleEndpoints.size > 0) {
    record.subscriptions = record.subscriptions.filter((s) => !staleEndpoints.has(s.endpoint));
    await savePushRecord(userId, record);
  }
  return { sent, total: record.subscriptions.length };
}
