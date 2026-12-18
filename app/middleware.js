import { NextResponse } from 'next/server';
import {
  STAGING_GATE_COOKIE,
  computeStagingGateToken,
  safeTokenEqual,
} from './src/lib/stagingAuth';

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

const STAGING_GATE_BYPASS_PATHS = [
  '/dev-login',
  '/api/dev-gate',
  '/api/health',
  '/api/stripe/webhook',
  '/api/whatsapp/webhook',
  '/robots.txt',
];

function isStagingGateBypassed(pathname) {
  return STAGING_GATE_BYPASS_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

const INTERNAL_DOCS_PATHS = [
  '/business-plan',
  '/business-plan.html',
  '/commercials',
  '/commercials.html',
  '/investor-deck',
  '/investor-deck.html',
];

function isInternalDocPath(pathname) {
  return INTERNAL_DOCS_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function middleware(request) {
  const pathname = request.nextUrl?.pathname || '';
  const isStagingEnv =
    process.env.NEXT_PUBLIC_APP_ENV === 'staging' ||
    process.env.VERCEL_ENV === 'preview';

  // 0. Optional access-key gate for internal strategy docs (always noindex)
  if (isInternalDocPath(pathname)) {
    const docsSecret = (process.env.INTERNAL_DOCS_PASSWORD || '').trim();
    if (docsSecret) {
      const providedKey = (request.nextUrl.searchParams.get('key') || '').trim();
      const cookieVal = request.cookies.get('more_internal_docs_access')?.value || '';
      const expectedToken = await computeStagingGateToken(docsSecret);
      const validCookie = Boolean(cookieVal && safeTokenEqual(cookieVal, expectedToken));
      const validKey = Boolean(providedKey && safeTokenEqual(providedKey, docsSecret));
      if (!validCookie && !validKey) {
        return new NextResponse('Internal document — access key required.', {
          status: 401,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'X-Robots-Tag': 'noindex, nofollow, noarchive',
          },
        });
      }
      if (validKey && !validCookie) {
        const res = NextResponse.next();
        res.cookies.set('more_internal_docs_access', expectedToken, {
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          path: '/',
          maxAge: 60 * 60 * 24 * 7,
        });
        res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
        return res;
      }
    }
  }

  // 1. Optional Team-Only Password Gate (active ONLY when STAGING_ACCESS_PASSWORD is set)
  const gatePassword = process.env.STAGING_ACCESS_PASSWORD;
  if (gatePassword && !isStagingGateBypassed(pathname)) {
    const cookieVal = request.cookies.get(STAGING_GATE_COOKIE)?.value || '';
    const expectedToken = await computeStagingGateToken(gatePassword);
    if (!cookieVal || !safeTokenEqual(cookieVal, expectedToken)) {
      if (pathname.startsWith('/api/')) {
        const res = new NextResponse(
          JSON.stringify({ error: 'Staging access required' }),
          {
            status: 401,
            headers: {
              'Content-Type': 'application/json',
              'X-Robots-Tag': 'noindex, nofollow, noarchive',
            },
          }
        );
        return res;
      }

      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/dev-login';
      const target = `${pathname}${request.nextUrl.search || ''}`;
      loginUrl.search = target && target !== '/' ? `?next=${encodeURIComponent(target)}` : '';
      const redirectRes = NextResponse.redirect(loginUrl);
      redirectRes.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      return redirectRes;
    }
  }

  // 2. Non-API page routes: pass straight through (adding noindex on staging/preview)
  if (!pathname.startsWith('/api/')) {
    const response = NextResponse.next();
    if (isStagingEnv) {
      response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    }
    return response;
  }

  // 3. API rate limiting (60 requests/min/IP, excluding webhooks/crons/OG)
  if (RATE_LIMIT_EXCLUDED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    const response = NextResponse.next();
    if (isStagingEnv) {
      response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    }
    return response;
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
  if (isStagingEnv) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|manifest\\.json|sw\\.js|.*\\.(?:png|jpg|jpeg|webp|gif|svg|ico|woff|woff2|ttf|css|js|map)$).*)',
  ],
};
