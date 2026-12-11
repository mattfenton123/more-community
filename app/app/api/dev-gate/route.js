import { NextResponse } from 'next/server';
import { checkRateLimit } from '../../../src/lib/rateLimit';
import {
  STAGING_GATE_COOKIE,
  STAGING_GATE_MAX_AGE,
  computeStagingGateToken,
  safeTokenEqual,
  sanitizeNextPath,
} from '../../../src/lib/stagingAuth';

export async function POST(request) {
  const configuredPassword = process.env.STAGING_ACCESS_PASSWORD;
  if (!configuredPassword) {
    return NextResponse.json(
      { error: 'Staging access gate is not enabled on this environment.' },
      { status: 404 }
    );
  }

  const ip =
    request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'anon';

  const rate = checkRateLimit(`dev_gate_${ip}`, 15, 15 * 60 * 1000);
  if (!rate.success) {
    return NextResponse.json(
      { error: 'Too many password attempts. Please wait a few minutes and try again.' },
      { status: 429 }
    );
  }

  let submittedPassword = '';
  let nextRaw = '/discover';

  try {
    const contentType = request.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const body = await request.json();
      submittedPassword = String(body?.password || '');
      nextRaw = String(body?.next || '/discover');
    } else {
      const form = await request.formData();
      submittedPassword = String(form.get('password') || '');
      nextRaw = String(form.get('next') || '/discover');
    }
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const [expectedToken, submittedToken] = await Promise.all([
    computeStagingGateToken(configuredPassword),
    computeStagingGateToken(submittedPassword),
  ]);

  if (!submittedPassword || !safeTokenEqual(expectedToken, submittedToken)) {
    return NextResponse.json({ error: 'Incorrect team password.' }, { status: 401 });
  }

  const redirectTo = sanitizeNextPath(nextRaw);
  const response = NextResponse.json({ ok: true, redirect: redirectTo });
  response.cookies.set({
    name: STAGING_GATE_COOKIE,
    value: expectedToken,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: STAGING_GATE_MAX_AGE,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: STAGING_GATE_COOKIE,
    value: '',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}
