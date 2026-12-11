import { NextResponse } from 'next/server';

// Basic in-memory rate limiter for Edge Runtime with bounded memory eviction.
// Webhooks and cron routes are excluded so Stripe/Meta bursts are never dropped.
const rateLimitMap = new Map();
const MAX_TRACKED_IPS = 2000;

const RATE_LIMIT_EXCLUDED_PREFIXES = [
  '/api/stripe/webhook',
  '/api/whatsapp/webhook',
  '/api/cron/',
  '/api/og',
];

export function middleware(request) {
  const pathname = request.nextUrl?.pathname || '';
  if (RATE_LIMIT_EXCLUDED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  const forwarded =
    request.headers.get('x-vercel-forwarded-for') ||
    request.headers.get('x-real-ip') ||
    request.headers.get('x-forwarded-for') ||
    '127.0.0.1';
  const ip = forwarded.split(',')[0].trim().slice(0, 64) || '127.0.0.1';

  const limit = 60; // 60 requests per minute per IP
  const windowMs = 60 * 1000;
  const now = Date.now();

  // Prevent unbounded memory growth across long-lived isolates
  if (rateLimitMap.size >= MAX_TRACKED_IPS) {
    for (const [k, v] of rateLimitMap.entries()) {
      if (now - v.lastReset > windowMs) rateLimitMap.delete(k);
    }
    if (rateLimitMap.size >= MAX_TRACKED_IPS) {
      const oldestKey = rateLimitMap.keys().next().value;
      if (oldestKey) rateLimitMap.delete(oldestKey);
    }
  }

  let data = rateLimitMap.get(ip);
  if (!data || now - data.lastReset > windowMs) {
    data = { count: 1, lastReset: now };
  } else {
    data.count += 1;
    if (data.count > limit) {
      return new NextResponse(
        JSON.stringify({
          status: 'error',
          message: 'Too Many Requests - Rate limit exceeded',
        }),
        {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            'X-RateLimit-Limit': limit.toString(),
            'X-RateLimit-Remaining': '0',
            'Retry-After': Math.ceil((windowMs - (now - data.lastReset)) / 1000).toString(),
          },
        }
      );
    }
  }

  rateLimitMap.set(ip, data);

  const response = NextResponse.next();
  response.headers.set('X-RateLimit-Limit', limit.toString());
  response.headers.set('X-RateLimit-Remaining', Math.max(0, limit - data.count).toString());
  return response;
}

export const config = {
  matcher: '/api/:path*',
};
