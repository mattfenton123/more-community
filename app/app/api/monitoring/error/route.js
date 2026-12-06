import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { checkRateLimit } from '../../../../src/lib/rateLimit';
import { logServerError } from '../../../../src/lib/monitoring';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export async function POST(req) {
  try {
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'unknown';

    const rl = checkRateLimit(`errlog:${ip}`, 15, 60_000);
    if (!rl.success) {
      return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object' || !body.message) {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    // Optionally resolve caller user ID if an auth header was attached
    let userId = null;
    const authHeader = req.headers.get('authorization') || '';
    if (authHeader.startsWith('Bearer ') && supabaseAnonKey) {
      try {
        const token = authHeader.slice(7).trim();
        const client = createClient(supabaseUrl, supabaseAnonKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        const { data } = await client.auth.getUser(token);
        userId = data?.user?.id || null;
      } catch {}
    }

    const allowedClientSources = new Set([
      'client_boundary',
      'global_boundary',
      'window_error',
      'unhandled_rejection',
    ]);
    const source = allowedClientSources.has(body.source) ? body.source : 'window_error';
    const severity = body.severity === 'fatal' || body.severity === 'warn' ? body.severity : 'error';

    await logServerError({
      source,
      severity,
      route: typeof body.route === 'string' ? body.route : '',
      message: String(body.message),
      stack: typeof body.stack === 'string' ? body.stack : '',
      userId,
      userAgent: req.headers.get('user-agent') || '',
      meta: body.meta && typeof body.meta === 'object' ? body.meta : {},
    });

    return NextResponse.json({ ok: true }, { status: 202 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
