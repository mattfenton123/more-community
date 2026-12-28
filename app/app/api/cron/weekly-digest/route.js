import { timingSafeEqual, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { parseEventDateTime } from '../../../../src/lib/calendar';
import { sendWeeklyDigestEmail, sendCommunityRoundupEmail } from '../../../../src/lib/emailService';
import { getCommunityPrimarySponsor } from '../../../../src/lib/sponsorEmailLookup';
import { logServerError } from '../../../../src/lib/monitoring';
import {
  WEEKLY_DIGEST_STORE_KEY,
  normalizeWeeklyDigestConfig,
} from '../../../../src/lib/weeklyDigestTemplate';
import { normalizeCommunityEmailConfig } from '../../../../src/lib/communityEmailTemplate';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function isPrivateCommunity(c) {
  if (!c) return false;
  return Boolean(c.visibility === 'private' || c.visibility === 'invite-only' || c.is_private);
}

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
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const minIntervalMs = 5 * 24 * 60 * 60 * 1000; // Prevent double-sending within 5 days
    const todayIso = new Date(now).toISOString().slice(0, 10);
    const nextWeekIso = new Date(now + eightDaysMs()).toISOString().slice(0, 10);

    const [eventsRes, commsRes, membershipsRes, usersRes, prefsRes, configRes] = await Promise.all([
      supabase
        .from('events')
        .select('id, title, date, time, location, description, community_id, ticket_price, status')
        .neq('status', 'cancelled')
        .gte('date', todayIso)
        .lte('date', nextWeekIso),
      supabase
        .from('communities')
        .select('id, name, location_name, visibility, is_private'),
      supabase
        .from('community_memberships')
        .select('user_id, community_id, role'),
      supabase
        .from('users')
        .select('id, name, is_suspended'),
      supabase
        .from('user_email_preferences')
        .select('user_id, weekly_digest_opt_in, weekly_digest_last_sent_at, unsubscribe_token'),
      supabase
        .from('admin_kv_store')
        .select('value')
        .eq('key', WEEKLY_DIGEST_STORE_KEY)
        .maybeSingle(),
    ]);

    const digestConfig = normalizeWeeklyDigestConfig(configRes?.data?.value);
    if (!digestConfig.enabled) {
      return NextResponse.json({
        status: 'ok',
        skipped: 'disabled_by_admin',
        emailsSent: 0,
        timestamp: new Date().toISOString(),
      });
    }

    if (eventsRes.error) throw eventsRes.error;
    if (commsRes.error) throw commsRes.error;

    const commById = new Map((commsRes.data || []).map((c) => [c.id, c]));

    const upcomingThisWeek = (eventsRes.data || [])
      .filter((ev) => {
        const status = String(ev.status || '').toLowerCase();
        if (status === 'cancelled' || status === 'draft' || status === 'proposed') return false;
        const dt = parseEventDateTime(ev.date, ev.time);
        if (!dt) return false;
        const ts = dt.getTime();
        return ts > now && ts <= now + sevenDaysMs;
      })
      .map((ev) => {
        const comm = commById.get(ev.community_id);
        return {
          ...ev,
          communityName: comm?.name || 'More Community',
          isPrivateCommunity: isPrivateCommunity(comm),
          _sortTs: parseEventDateTime(ev.date, ev.time)?.getTime() || 0,
        };
      })
      .sort((a, b) => a._sortTs - b._sortTs);

    if (upcomingThisWeek.length === 0) {
      return NextResponse.json({
        status: 'ok',
        skipped: 'no_upcoming_events',
        emailsSent: 0,
        timestamp: new Date().toISOString(),
      });
    }

    const publicUpcoming = upcomingThisWeek.filter((ev) => !ev.isPrivateCommunity);
    const userById = new Map((usersRes.data || []).map((u) => [u.id, u]));
    const prefsByUserId = new Map((prefsRes.data || []).map((p) => [p.user_id, p]));

    const joinedCommIdsByUser = new Map();
    for (const m of membershipsRes.data || []) {
      if (!m.user_id || !m.community_id) continue;
      if (String(m.role || '').toLowerCase() === 'pending') continue;
      if (!joinedCommIdsByUser.has(m.user_id)) joinedCommIdsByUser.set(m.user_id, new Set());
      joinedCommIdsByUser.get(m.user_id).add(m.community_id);
    }

    // Collect verified real member emails from Supabase Auth
    const authUsers = [];
    let page = 1;
    while (page <= 10) {
      const { data: authPage, error: authErr } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
      if (authErr) throw authErr;
      const batch = authPage?.users || [];
      authUsers.push(...batch);
      if (batch.length < 200) break;
      page += 1;
    }

    const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
    let emailsSent = 0;
    let skippedOptOut = 0;
    let skippedRecent = 0;
    let failedCount = 0;

    for (const authUser of authUsers) {
      const uid = authUser?.id;
      const email = authUser?.email;
      if (!uid || !email || String(uid).startsWith('guest_')) continue;

      const profile = userById.get(uid);
      if (!profile || profile.is_suspended) continue;

      const pref = prefsByUserId.get(uid);
      if (pref && pref.weekly_digest_opt_in === false) {
        skippedOptOut += 1;
        continue;
      }
      if (pref?.weekly_digest_last_sent_at) {
        const lastTs = new Date(pref.weekly_digest_last_sent_at).getTime();
        if (!Number.isNaN(lastTs) && now - lastTs < minIntervalMs) {
          skippedRecent += 1;
          continue;
        }
      }

      const joinedIds = joinedCommIdsByUser.get(uid) || new Set();
      const joinedEvents = upcomingThisWeek.filter(
        (ev) => ev.community_id && joinedIds.has(ev.community_id)
      );
      const localPicks = publicUpcoming.filter(
        (ev) => !ev.community_id || !joinedIds.has(ev.community_id)
      );

      if (joinedEvents.length === 0 && localPicks.length === 0) continue;

      // Ensure user has an unsubscribe token stored privately before sending
      let unsubToken = pref?.unsubscribe_token;
      if (!unsubToken) {
        unsubToken = randomBytes(24).toString('hex');
        await supabase.from('user_email_preferences').upsert(
          {
            user_id: uid,
            weekly_digest_opt_in: true,
            unsubscribe_token: unsubToken,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
      }

      const unsubscribeUrl = `${baseUrl}/api/email/unsubscribe?token=${encodeURIComponent(unsubToken)}`;
      const sendRes = await sendWeeklyDigestEmail({
        to: email,
        name: profile.name || authUser.user_metadata?.full_name || 'friend',
        joinedEvents,
        localPicks,
        unsubscribeUrl,
        config: digestConfig,
      });

      if (sendRes?.success) {
        emailsSent += 1;
        await supabase
          .from('user_email_preferences')
          .update({
            weekly_digest_last_sent_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', uid);
      } else {
        failedCount += 1;
      }
    }

    // Also send any Leader-enabled per-community Weekly Roundups
    let communityRoundupsSent = 0;
    try {
      const { data: enabledCommunitySettings } = await supabase
        .from('community_email_settings')
        .select('community_id, weekly_enabled, config, last_weekly_sent_at')
        .eq('weekly_enabled', true);

      const authUserById = new Map(authUsers.filter((u) => u?.id && u?.email).map((u) => [u.id, u]));
      const memberIdsByComm = new Map();
      for (const m of membershipsRes.data || []) {
        if (!m.user_id || !m.community_id) continue;
        if (String(m.role || '').toLowerCase() === 'pending') continue;
        if (!memberIdsByComm.has(m.community_id)) memberIdsByComm.set(m.community_id, []);
        memberIdsByComm.get(m.community_id).push(m.user_id);
      }

      for (const row of enabledCommunitySettings || []) {
        if (row.last_weekly_sent_at) {
          const lastTs = new Date(row.last_weekly_sent_at).getTime();
          if (!Number.isNaN(lastTs) && now - lastTs < minIntervalMs) continue;
        }
        const comm = commById.get(row.community_id);
        if (!comm) continue;
        const commCfg = normalizeCommunityEmailConfig({ ...(row.config || {}), weeklyEnabled: true });
        const commEvents = upcomingThisWeek.filter((ev) => ev.community_id === row.community_id);
        if (commEvents.length === 0 && !commCfg.leaderNoteBody) continue;

        const memberIds = Array.from(new Set(memberIdsByComm.get(row.community_id) || []));
        const commSponsor = await getCommunityPrimarySponsor(supabase, row.community_id);
        let sentForComm = 0;
        for (const uid of memberIds) {
          if (String(uid).startsWith('guest_')) continue;
          const authUser = authUserById.get(uid);
          const profile = userById.get(uid);
          if (!authUser?.email || !profile || profile.is_suspended) continue;

          const pref = prefsByUserId.get(uid);
          if (pref && pref.weekly_digest_opt_in === false) continue;

          let unsubToken = pref?.unsubscribe_token;
          if (!unsubToken) {
            unsubToken = randomBytes(24).toString('hex');
            await supabase.from('user_email_preferences').upsert(
              {
                user_id: uid,
                weekly_digest_opt_in: true,
                unsubscribe_token: unsubToken,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'user_id' }
            );
            prefsByUserId.set(uid, { ...(pref || {}), unsubscribe_token: unsubToken, weekly_digest_opt_in: true });
          }

          const unsubscribeUrl = `${baseUrl}/api/email/unsubscribe?token=${encodeURIComponent(unsubToken)}`;
          const sendRes = await sendCommunityRoundupEmail({
            to: authUser.email,
            name: profile.name || authUser.user_metadata?.full_name || 'friend',
            community: comm,
            events: commEvents,
            unsubscribeUrl,
            config: commCfg,
            sponsor: commSponsor,
          });
          if (sendRes?.success) {
            sentForComm += 1;
            communityRoundupsSent += 1;
          }
        }

        if (sentForComm > 0) {
          await supabase
            .from('community_email_settings')
            .update({ last_weekly_sent_at: new Date().toISOString() })
            .eq('community_id', row.community_id);
        }
      }
    } catch (commErr) {
      console.error('Community weekly roundups error:', commErr);
    }

    return NextResponse.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      upcomingEventsCount: upcomingThisWeek.length,
      emailsSent,
      communityRoundupsSent,
      skippedOptOut,
      skippedRecent,
      failedCount,
    });
  } catch (err) {
    console.error('Weekly digest cron error:', err);
    await logServerError({
      source: 'cron',
      severity: 'error',
      route: '/api/cron/weekly-digest',
      message: err?.message || 'Weekly digest cron failed',
      stack: err?.stack || '',
    });
    return NextResponse.json({ error: err?.message || 'Weekly digest failed' }, { status: 500 });
  }
}

function eightDaysMs() {
  return 8 * 24 * 60 * 60 * 1000;
}
