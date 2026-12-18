import { createClient } from '@supabase/supabase-js';

const rateLimitMap = new Map();

let cachedAdminClient = null;
function getRateLimitAdminClient() {
  if (cachedAdminClient) return cachedAdminClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !serviceKey) return null;
  cachedAdminClient = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return cachedAdminClient;
}

/**
 * Fast in-memory rate limiter (synchronous fallback for low-risk routes).
 * @param {string} identifier - IP or user/session identifier
 * @param {number} limit - maximum allowed requests within window
 * @param {number} windowMs - window size in milliseconds (default 60000 = 1 minute)
 * @returns {{ success: boolean, remaining: number, reset: number }}
 */
export function checkRateLimit(identifier, limit = 20, windowMs = 60000) {
  const now = Date.now();
  const record = rateLimitMap.get(identifier) || { count: 0, reset: now + windowMs };

  if (now > record.reset) {
    record.count = 0;
    record.reset = now + windowMs;
  }

  record.count += 1;
  rateLimitMap.set(identifier, record);

  // Periodic pruning if memory map grows large
  if (rateLimitMap.size > 2000) {
    for (const [key, val] of rateLimitMap.entries()) {
      if (now > val.reset) rateLimitMap.delete(key);
    }
  }

  return {
    success: record.count <= limit,
    remaining: Math.max(0, limit - record.count),
    reset: record.reset,
  };
}

/**
 * Persistent cross-instance rate limiter backed by Postgres (public.check_api_rate_limit).
 * Survives Vercel serverless cold starts & multiple isolates; falls back safely to in-memory if DB is unavailable.
 * @param {string} identifier
 * @param {number} limit
 * @param {number} windowMs
 * @returns {Promise<{ success: boolean, remaining: number, reset: number }>}
 */
export async function checkPersistentRateLimit(identifier, limit = 20, windowMs = 60000) {
  const key = String(identifier || 'anon').slice(0, 180);
  const admin = getRateLimitAdminClient();
  if (!admin) {
    return checkRateLimit(key, limit, windowMs);
  }
  try {
    const { data, error } = await admin.rpc('check_api_rate_limit', {
      p_key: key,
      p_limit: Math.max(1, Number(limit) || 20),
      p_window_ms: Math.max(1000, Number(windowMs) || 60000),
    });
    if (error) {
      return checkRateLimit(key, limit, windowMs);
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row.allowed !== 'boolean') {
      return checkRateLimit(key, limit, windowMs);
    }
    return {
      success: row.allowed,
      remaining: Number(row.remaining ?? 0),
      reset: Number(row.reset_ms || Date.now() + windowMs),
    };
  } catch {
    return checkRateLimit(key, limit, windowMs);
  }
}
