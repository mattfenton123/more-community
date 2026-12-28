import { timingSafeEqual, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { parseEventDateTime } from '../../../../src/lib/calendar';
import { getCommunitySlug } from '../../../../src/lib/communityLinks';
import { sendLeaderWeeklyPulseEmail } from '../../../../src/lib/emailService';
import { logServerError } from '../../../../src/lib/monitoring';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export async function GET(req) {
  try {
    const authHeader = (req.headers.get('authorization') || '').trim();
    const cronSecret = (process.env.CRON_SECRET || '').trim();

    let isAuthorized = false;
    if (cronSecret && authHeader.startsWith('Bearer ')) {
      const provided = authHeader.slice(7);
      const bufA = Buffer.from(provided);
      const bufB = Buffer.from(cronSecret);
      isAuthorized = bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
    }

    if (process.env.NODE_ENV === 'production' || cronSecret) {
      if (!isAuthorized) {
        return NextResponse.json({ error: 'Unauthorized: Valid CRON_SECRET required' }, { status: 401 });
      }
    }

    if (!serviceRoleKey) {
      return NextResponse.json({ error: 'SUPABASE_SERVICE_ROLE_KEY not configured' }, { status: 503 });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const now = Date.now();
    const sevenDaysAgoMs = now - 7 * 24 * 60 * 60 * 1000;
    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
    const minIntervalMs = 5 * 24 * 60 * 60 * 1000;
    const sevenDaysAgoIso = new Date(sevenDaysAgoMs).toISOString().slice(0, 10);

    const [commsRes, memsRes, eventsRes, allEventsRes, rsvpsRes, usersRes, prefsRes] = await Promise.all([
      supabase.from('communities').select('id, name, leader_id, members, is_banned, tags, external_links'),
      supabase.from('community_memberships').select('community_id, user_id, role, joined_at'),
      supabase.from('events').select('id, title, date, time, location, community_id, status').neq('status', 'cancelled').gte('date', sevenDaysAgoIso),
      supabase.from('events').select('id, community_id, status').neq('status', 'cancelled'),
      supabase.from('event_rsvps').select('event_id, user_id, status, created_at').in('status', ['going', 'checked_in']),
      supabase.from('users').select('id, name, is_suspended'),
      supabase.from('user_email_preferences').select('user_id, weekly_digest_opt_in, leader_pulse_last_sent_at, unsubscribe_token'),
    ]);

    if (commsRes.error) throw commsRes.error;
    if (memsRes.error) throw memsRes.error;

    // Exclude system network, banned, and non-hosted (draft / directory) listings from weekly leader pulse
    const communities = (commsRes.data || []).filter((c) => {
      if (!c.id || c.id === 'more-leaders-network' || c.is_banned) return false;
      const tags = Array.isArray(c.tags) ? c.tags : [];
      const cfg = tags.find((t) => typeof t === 'string' && t.startsWith('__cfg:')) || '';
      if (cfg.includes('mode=draft') || cfg.includes('mode=directory')) return false;
      return true;
    });
    const memberships = (memsRes.data || []).filter(
      (m) => String(m.role || '').toLowerCase() !== 'pending'
    );
    const events = (eventsRes.data || []).filter((e) => {
      const st = String(e.status || '').toLowerCase();
      return st !== 'cancelled' && st !== 'draft' && st !== 'proposed';
    });
    const rsvps = rsvpsRes.data || [];
    const userById = new Map((usersRes.data || []).map((u) => [u.id, u]));
    const prefsByUserId = new Map((prefsRes.data || []).map((p) => [p.user_id, p]));

    const rsvpCountByEvent = new Map();
    const rsvpsByEvent = new Map();
    const earliestRsvpByCommUser = new Map();
    const eventCommMap = new Map(
      (allEventsRes.data || [])
        .filter((e) => {
          const st = String(e.status || '').toLowerCase();
          return st !== 'cancelled' && st !== 'draft' && st !== 'proposed';
        })
        .map((e) => [e.id, e.community_id])
    );

    for (const r of rsvps) {
      rsvpCountByEvent.set(r.event_id, (rsvpCountByEvent.get(r.event_id) || 0) + 1);
      if (!rsvpsByEvent.has(r.event_id)) rsvpsByEvent.set(r.event_id, []);
      rsvpsByEvent.get(r.event_id).push(r);

      const cid = eventCommMap.get(r.event_id);
      if (cid && r.user_id) {
        const key = `${cid}::${r.user_id}`;
        const ts = r.created_at ? new Date(r.created_at).getTime() : 0;
        if (ts > 0 && (!earliestRsvpByCommUser.has(key) || ts < earliestRsvpByCommUser.get(key))) {
          earliestRsvpByCommUser.set(key, ts);
        }
      }
    }

    const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');

    // Build per-community stats and leader -> communities map
    const leaderCommIds = new Map();
    const commStatsById = new Map();

    for (const c of communities) {
      const cMems = memberships.filter((m) => m.community_id === c.id);
      const totalMembers = Math.max(cMems.length, Number(c.members || 0), 1);
      const newMembers7d = cMems.filter((m) => {
        const ts = m.joined_at ? new Date(m.joined_at).getTime() : 0;
        return ts >= sevenDaysAgoMs;
      }).length;

      const commEventsWithDt = events
        .filter((e) => e.community_id === c.id)
        .map((e) => ({ e, dt: parseEventDateTime(e.date, e.time) }))
        .filter((x) => x.dt);

      const past7d = commEventsWithDt.filter(
        (x) => x.dt.getTime() >= sevenDaysAgoMs && x.dt.getTime() <= now
      );
      const attendedLast7d = past7d.reduce(
        (sum, x) => sum + (rsvpCountByEvent.get(x.e.id) || 0),
        0
      );
      const firstTimerSet = new Set();
      for (const x of past7d) {
        for (const r of rsvpsByEvent.get(x.e.id) || []) {
          if (!r.user_id) continue;
          const firstTs = earliestRsvpByCommUser.get(`${c.id}::${r.user_id}`) || 0;
          if (firstTs >= sevenDaysAgoMs) firstTimerSet.add(r.user_id);
        }
      }
      const firstTimersLast7d = firstTimerSet.size;

      const upcoming14d = commEventsWithDt
        .filter((x) => x.dt.getTime() > now && x.dt.getTime() <= now + fourteenDaysMs)
        .sort((a, b) => a.dt.getTime() - b.dt.getTime());

      const upcomingRsvpsCount = upcoming14d.reduce(
        (sum, x) => sum + (rsvpCountByEvent.get(x.e.id) || 0),
        0
      );

      const nextEv = upcoming14d[0]?.e || null;
      const commSlug = getCommunitySlug(c, communities);
      const nextEventUrl = nextEv ? `${baseUrl}/events/${encodeURIComponent(nextEv.id)}` : '';
      const nextEventWhatsappText = nextEv
        ? `Join us for ${nextEv.title} (${nextEv.date}${nextEv.time ? ` at ${nextEv.time}` : ''}) with ${c.name}! RSVP free here: ${nextEventUrl}`
        : '';
      const nextEventWhatsappUrl = nextEventWhatsappText
        ? `https://wa.me/?text=${encodeURIComponent(nextEventWhatsappText)}`
        : '';
      const nextEventFlyerUrl = nextEv
        ? `${baseUrl}/dashboard?community=${encodeURIComponent(commSlug || c.id)}&open_flyer=${encodeURIComponent(nextEv.id)}`
        : '';

      commStatsById.set(c.id, {
        id: c.id,
        slug: commSlug,
        name: c.name,
        totalMembers,
        newMembers7d,
        attendedLast7d,
        firstTimersLast7d,
        upcoming14dCount: upcoming14d.length,
        upcomingRsvpsCount,
        nextEventId: nextEv?.id || '',
        nextEventTitle: nextEv?.title || '',
        nextEventDate: nextEv?.date || '',
        nextEventWhatsappUrl,
        nextEventFlyerUrl,
      });

      const leaders = new Set();
      if (c.leader_id) leaders.add(c.leader_id);
      for (const m of cMems) {
        if (m.role === 'Leader' || m.role === 'Co-Leader') {
          leaders.add(m.user_id);
        }
      }
      for (const lid of leaders) {
        if (!lid || String(lid).startsWith('guest_')) continue;
        if (!leaderCommIds.has(lid)) leaderCommIds.set(lid, new Set());
        leaderCommIds.get(lid).add(c.id);
      }
    }

    // Resolve emails via Supabase Auth Admin
    const emailByUid = new Map();
    let page = 1;
    while (page <= 10) {
      const { data: authPage, error: authErr } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
      if (authErr) throw authErr;
      const batch = authPage?.users || [];
      for (const u of batch) {
        if (u?.id && u?.email) emailByUid.set(u.id, u.email);
      }
      if (batch.length < 200) break;
      page += 1;
    }

    let emailsSent = 0;
    let skipped = 0;

    for (const [leaderId, commIdSet] of leaderCommIds.entries()) {
      const email = emailByUid.get(leaderId);
      const profile = userById.get(leaderId);
      if (!email || !profile || profile.is_suspended) {
        skipped += 1;
        continue;
      }

      const pref = prefsByUserId.get(leaderId);
      if (pref && pref.weekly_digest_opt_in === false) {
        skipped += 1;
        continue;
      }
      if (pref?.leader_pulse_last_sent_at) {
        const lastTs = new Date(pref.leader_pulse_last_sent_at).getTime();
        if (!Number.isNaN(lastTs) && now - lastTs < minIntervalMs) {
          skipped += 1;
          continue;
        }
      }

      const communitiesSummary = [...commIdSet]
        .map((cid) => commStatsById.get(cid))
        .filter(Boolean);
      if (communitiesSummary.length === 0) continue;

      let unsubToken = pref?.unsubscribe_token;
      if (!unsubToken) {
        unsubToken = randomBytes(24).toString('hex');
        await supabase.from('user_email_preferences').upsert(
          {
            user_id: leaderId,
            weekly_digest_opt_in: true,
            unsubscribe_token: unsubToken,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
      }

      const unsubscribeUrl = `${baseUrl}/api/email/unsubscribe?token=${encodeURIComponent(unsubToken)}`;
      const sendRes = await sendLeaderWeeklyPulseEmail({
        to: email,
        leaderName: profile.name || 'Leader',
        communitiesSummary,
        unsubscribeUrl,
      });

      if (sendRes?.success) {
        emailsSent += 1;
        await supabase
          .from('user_email_preferences')
          .update({
            leader_pulse_last_sent_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', leaderId);
      }
    }

    return NextResponse.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      leadersEvaluated: leaderCommIds.size,
      emailsSent,
      skipped,
    });
  } catch (err) {
    console.error('Leader weekly pulse cron error:', err);
    await logServerError({
      source: 'cron',
      severity: 'error',
      route: '/api/cron/leader-pulse',
      message: err?.message || 'Leader weekly pulse cron failed',
      stack: err?.stack || '',
    });
    return NextResponse.json({ error: err?.message || 'Leader pulse failed' }, { status: 500 });
  }
}
