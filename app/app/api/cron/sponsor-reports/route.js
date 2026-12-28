import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { buildSponsorImpactEmail } from '../../../../src/lib/sponsorReportTemplate';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceKey) {
      return NextResponse.json({ skipped: true, reason: 'Missing SUPABASE_SERVICE_ROLE_KEY' });
    }

    const db = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const sinceIso = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();
    const prevMonth = new Date();
    prevMonth.setDate(0); // Last day of previous month
    const monthLabel = prevMonth.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

    const [
      { data: sponsors },
      { data: assignments },
      { data: communities },
      { data: memberships },
      { data: recentEvents },
      { data: aiEvents },
      { data: sponsorEvents },
    ] = await Promise.all([
      db.from('sponsors').select('*'),
      db.from('sponsorship_assignments').select('*'),
      db.from('communities').select('id, name'),
      db.from('community_memberships').select('community_id, role'),
      db.from('events').select('id, community_id, date, status').eq('status', 'published').gte('date', sinceIso.slice(0, 10)),
      db.from('ai_discovery_events').select('event_type, community_id').gte('created_at', sinceIso),
      db.from('sponsor_analytics_events').select('sponsor_id, event_type').gte('created_at', sinceIso),
    ]);

    const commById = new Map((communities || []).map((c) => [c.id, c.name]));
    const membersByComm = {};
    for (const m of memberships || []) {
      if (m.community_id && String(m.role || '').toLowerCase() !== 'pending') {
        membersByComm[m.community_id] = (membersByComm[m.community_id] || 0) + 1;
      }
    }
    const eventsByComm = {};
    for (const ev of recentEvents || []) {
      if (ev.community_id) eventsByComm[ev.community_id] = (eventsByComm[ev.community_id] || 0) + 1;
    }

    const totalAiRecs = (aiEvents || []).filter((e) => ['mcp_search', 'mcp_event_details', 'mcp_communities'].includes(e.event_type)).length;
    const totalAiBookings = (aiEvents || []).filter((e) => ['ai_rsvp_prepared', 'ai_rsvp_confirmed'].includes(e.event_type)).length;

    const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
    const fromEmail = process.env.RESEND_FROM_EMAIL || 'More Community <noreply@morecommunity.app>';

    let sent = 0;
    let skippedNoEmail = 0;
    let skippedInactive = 0;

    for (const sp of sponsors || []) {
      const spStatus = String(sp.status || 'active').toLowerCase();
      if (spStatus === 'cancelled' || spStatus === 'inactive' || spStatus === 'archived' || spStatus === 'declined') {
        skippedInactive += 1;
        continue;
      }
      const contactEmail = String(sp.contact_email || sp.email || '').trim().toLowerCase();
      if (!contactEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
        skippedNoEmail += 1;
        continue;
      }

      const spAssigns = (assignments || []).filter((a) => a.sponsor_id === sp.id);
      const isGlobal = spAssigns.some((a) => a.target_type === 'global' || a.target_type === 'region');
      const targetCommIds = isGlobal
        ? (communities || []).map((c) => c.id)
        : spAssigns.map((a) => a.target_id).filter(Boolean);
      const targetCommSet = new Set(targetCommIds);

      const communityNames = isGlobal
        ? ['All Tunbridge Wells & Kent Communities']
        : targetCommIds.map((cid) => commById.get(cid)).filter(Boolean);

      const totalMemberReach = targetCommIds.reduce((s, cid) => s + (membersByComm[cid] || 0), 0);
      const eventsHosted = targetCommIds.reduce((s, cid) => s + (eventsByComm[cid] || 0), 0);

      const spTrack = (sponsorEvents || []).filter((e) => e.sponsor_id === sp.id);
      const profileViews = spTrack.filter((e) => e.event_type === 'profile_view' || e.event_type === 'badge_impression').length;
      const websiteClicks = spTrack.filter((e) => e.event_type === 'website_click' || e.event_type === 'perk_click').length;

      const scopedAiRecs = isGlobal
        ? totalAiRecs
        : (aiEvents || []).filter(
            (e) => targetCommSet.has(e.community_id) && ['mcp_search', 'mcp_event_details', 'mcp_communities'].includes(e.event_type)
          ).length;
      const scopedAiBookings = isGlobal
        ? totalAiBookings
        : (aiEvents || []).filter(
            (e) => targetCommSet.has(e.community_id) && ['ai_rsvp_prepared', 'ai_rsvp_confirmed'].includes(e.event_type)
          ).length;

      const report = buildSponsorImpactEmail({
        sponsorName: sp.name || 'Local Partner',
        monthLabel,
        communityNames,
        totalMemberReach,
        eventsHosted,
        profileViews,
        websiteClicks,
        aiRecommendations: scopedAiRecs,
        aiBookings: scopedAiBookings,
      });

      if (resend) {
        await resend.emails.send({
          from: fromEmail,
          to: contactEmail,
          subject: report.subject,
          html: report.html,
          text: report.text,
        });
      }
      sent += 1;
    }

    return NextResponse.json({
      success: true,
      monthLabel,
      sent,
      skippedNoEmail,
      skippedInactive,
      totalAiRecs,
      totalAiBookings,
    });
  } catch (err) {
    console.error('[Cron Sponsor Reports] Error:', err?.message || err);
    return NextResponse.json({ error: err?.message || 'Cron failed' }, { status: 500 });
  }
}
