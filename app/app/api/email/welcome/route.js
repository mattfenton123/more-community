import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendMemberWelcomeEmail } from '../../../../src/lib/emailService';
import { parseEventDateTime } from '../../../../src/lib/calendar';
import { cleanLocationName } from '../../../../src/lib/location';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const fallbackKey =
  process.env.NODE_ENV === 'production'
    ? ''
    : (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

const supabaseAdmin =
  serviceRoleKey || fallbackKey
    ? createClient(supabaseUrl, serviceRoleKey || fallbackKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;

/**
 * Idempotent Day-0 Member Welcome Email endpoint.
 * Guarded by `user_email_preferences.welcome_email_sent_at` so each member receives it at most once.
 */
export async function POST(req) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server storage misconfigured' }, { status: 500 });
    }

    const { data: userRes, error: authErr } = await supabaseAdmin.auth.getUser(token);
    const authUser = !authErr ? userRes?.user : null;
    if (!authUser?.id || !authUser.email) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const [{ data: prefRow }, { data: profileRow }] = await Promise.all([
      supabaseAdmin
        .from('user_email_preferences')
        .select('user_id, weekly_digest_opt_in, unsubscribe_token, welcome_email_sent_at')
        .eq('user_id', authUser.id)
        .maybeSingle(),
      supabaseAdmin
        .from('users')
        .select('name, location, is_suspended')
        .eq('id', authUser.id)
        .maybeSingle(),
    ]);

    if (profileRow?.is_suspended) {
      return NextResponse.json({ skipped: 'suspended' });
    }
    if (prefRow?.welcome_email_sent_at) {
      return NextResponse.json({ skipped: 'already_sent' });
    }
    if (prefRow && prefRow.weekly_digest_opt_in === false) {
      return NextResponse.json({ skipped: 'opted_out' });
    }

    // Fetch up to 3 upcoming public events (prioritizing user's town if provided)
    const todayIso = new Date().toISOString().slice(0, 10);
    const next21Iso = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const [{ data: rawEvents }, { data: comms }] = await Promise.all([
      supabaseAdmin
        .from('events')
        .select('id, title, date, time, location, community_id, ticket_price, status')
        .eq('status', 'published')
        .gte('date', todayIso)
        .lte('date', next21Iso)
        .limit(40),
      supabaseAdmin
        .from('communities')
        .select('id, name, location_name, visibility, is_private'),
    ]);

    const commById = new Map((comms || []).map((c) => [c.id, c]));
    const nowTs = Date.now();
    const userTownLower = cleanLocationName(profileRow?.location || '').toLowerCase();

    const upcomingPublic = (rawEvents || [])
      .map((ev) => {
        const comm = commById.get(ev.community_id);
        if (!comm || comm.is_private || comm.visibility === 'private' || comm.visibility === 'invite-only' || comm.id === 'more-leaders-network') {
          return null;
        }
        const dt = parseEventDateTime(ev.date, ev.time);
        if (!dt || dt.getTime() <= nowTs) return null;
        const locHaystack = `${ev.location || ''} ${comm.location_name || ''}`.toLowerCase();
        const townBoost = userTownLower && locHaystack.includes(userTownLower) ? 0 : 1;
        return {
          ...ev,
          communityName: comm.name,
          _townBoost: townBoost,
          _ts: dt.getTime(),
        };
      })
      .filter(Boolean)
      .sort((a, b) => a._townBoost - b._townBoost || a._ts - b._ts)
      .slice(0, 3);

    const unsubToken = prefRow?.unsubscribe_token || randomBytes(24).toString('hex');
    const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
    const unsubscribeUrl = `${baseUrl}/api/email/unsubscribe?token=${encodeURIComponent(unsubToken)}`;

    const sendRes = await sendMemberWelcomeEmail({
      to: authUser.email,
      name: profileRow?.name || authUser.user_metadata?.full_name || 'friend',
      town: profileRow?.location || '',
      upcomingEvents: upcomingPublic,
      unsubscribeUrl,
    });

    if (sendRes?.success) {
      await supabaseAdmin.from('user_email_preferences').upsert(
        {
          user_id: authUser.id,
          weekly_digest_opt_in: prefRow?.weekly_digest_opt_in ?? true,
          unsubscribe_token: unsubToken,
          welcome_email_sent_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
    }

    return NextResponse.json({
      sent: Boolean(sendRes?.success),
      simulated: Boolean(sendRes?.simulated),
      eventsIncluded: upcomingPublic.length,
    });
  } catch (err) {
    console.error('[POST /api/email/welcome] Error:', err);
    return NextResponse.json({ error: err?.message || 'Welcome email failed' }, { status: 500 });
  }
}
