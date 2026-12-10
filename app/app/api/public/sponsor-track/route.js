import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { checkRateLimit } from '../../../../src/lib/rateLimit';

export const dynamic = 'force-dynamic';

const ALLOWED_EVENT_TYPES = new Set([
  'profile_view',
  'website_click',
  'perk_click',
  'badge_impression',
]);

export async function POST(request) {
  try {
    const ip =
      request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      'anon';
    const rate = checkRateLimit(`sponsor_track_${ip}`, 60, 60000);
    if (!rate.success) {
      return NextResponse.json({ ok: false }, { status: 429 });
    }

    const body = await request.json().catch(() => ({}));
    const sponsorId = String(body?.sponsorId || '').trim().slice(0, 128);
    const eventType = String(body?.eventType || '').trim();
    const communityId = body?.communityId ? String(body.communityId).trim().slice(0, 128) : null;
    const sourcePath = body?.sourcePath ? String(body.sourcePath).trim().slice(0, 160) : null;

    if (!sponsorId || !ALLOWED_EVENT_TYPES.has(eventType)) {
      return NextResponse.json({ ok: false, error: 'Invalid tracking payload.' }, { status: 400 });
    }

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (serviceKey) {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
      const db = createClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      await db.from('sponsor_analytics_events').insert({
        sponsor_id: sponsorId,
        event_type: eventType,
        community_id: communityId,
        source_path: sourcePath,
      });
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    return NextResponse.json({ ok: true }, { status: 200 });
  }
}
