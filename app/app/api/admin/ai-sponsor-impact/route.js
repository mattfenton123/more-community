import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { buildSponsorImpactEmail } from '../../../../src/lib/sponsorReportTemplate';

export const dynamic = 'force-dynamic';

const ADMIN_EMAILS = [
  'msf199@hotmail.com',
  'mattfenton123@gmail.com',
  'matthewfenton123@gmail.com',
  'matt@inspiredventures.co.uk',
  'alex@maorecommunity.co.uk',
  'alex@morecommunity.co.uk',
  'matt@morecommunity.app',
  'alex@morecommunity.app',
];

function getServiceDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

async function requireAdmin(request) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return { ok: false, status: 401, error: 'Sign in required.' };

  const db = getServiceDb();
  const { data, error } = await db.auth.getUser(token);
  const user = data?.user;
  if (error || !user?.email) {
    return { ok: false, status: 401, error: 'Session expired.' };
  }
  if (!ADMIN_EMAILS.includes(user.email.toLowerCase())) {
    return { ok: false, status: 403, error: 'Admin access required.' };
  }
  return { ok: true, user, db };
}

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const [{ data: aiRows }, { data: sponsorRows }] = await Promise.all([
      auth.db
        .from('ai_discovery_events')
        .select('event_type, tool_name, event_id, community_id, town_query, source, created_at')
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: false })
        .limit(2000),
      auth.db
        .from('sponsor_analytics_events')
        .select('sponsor_id, event_type, community_id, created_at')
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: false })
        .limit(2000),
    ]);

    const aiList = Array.isArray(aiRows) ? aiRows : [];
    const spList = Array.isArray(sponsorRows) ? sponsorRows : [];

    const aiSummary = {
      totalEvents: aiList.length,
      searches: 0,
      eventDetails: 0,
      communityLookups: 0,
      rsvpsPrepared: 0,
      rsvpsConfirmed: 0,
      byTown: {},
      byCommunity: {},
      bySource: {},
    };

    for (const row of aiList) {
      if (row.event_type === 'mcp_search') aiSummary.searches += 1;
      else if (row.event_type === 'mcp_event_details') aiSummary.eventDetails += 1;
      else if (row.event_type === 'mcp_communities') aiSummary.communityLookups += 1;
      else if (row.event_type === 'ai_rsvp_prepared') aiSummary.rsvpsPrepared += 1;
      else if (row.event_type === 'ai_rsvp_confirmed') aiSummary.rsvpsConfirmed += 1;

      if (row.town_query) {
        const key = String(row.town_query).trim();
        aiSummary.byTown[key] = (aiSummary.byTown[key] || 0) + 1;
      }
      if (row.community_id) {
        aiSummary.byCommunity[row.community_id] = (aiSummary.byCommunity[row.community_id] || 0) + 1;
      }
      if (row.source) {
        aiSummary.bySource[row.source] = (aiSummary.bySource[row.source] || 0) + 1;
      }
    }

    const sponsorSummary = {
      totalViews: 0,
      totalClicks: 0,
      bySponsor: {},
    };

    for (const row of spList) {
      const sid = row.sponsor_id;
      if (!sponsorSummary.bySponsor[sid]) {
        sponsorSummary.bySponsor[sid] = { views: 0, clicks: 0 };
      }
      if (row.event_type === 'profile_view' || row.event_type === 'badge_impression') {
        sponsorSummary.totalViews += 1;
        sponsorSummary.bySponsor[sid].views += 1;
      } else if (row.event_type === 'website_click' || row.event_type === 'perk_click') {
        sponsorSummary.totalClicks += 1;
        sponsorSummary.bySponsor[sid].clicks += 1;
      }
    }

    return NextResponse.json({
      windowDays: 30,
      ai: aiSummary,
      sponsors: sponsorSummary,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[Admin AI/Sponsor Impact] GET error:', err?.message || err);
    return NextResponse.json({ error: 'Could not load impact analytics.' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json().catch(() => ({}));
    const recipient = String(body?.toEmail || auth.user.email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      return NextResponse.json({ error: 'Please enter a valid recipient email address.' }, { status: 400 });
    }

    const report = buildSponsorImpactEmail({
      sponsorName: String(body?.sponsorName || 'Local Partner').slice(0, 100),
      monthLabel: String(body?.monthLabel || '').slice(0, 40),
      communityNames: Array.isArray(body?.communityNames) ? body.communityNames.slice(0, 10) : [],
      totalMemberReach: Number(body?.totalMemberReach || 0),
      eventsHosted: Number(body?.eventsHosted || 0),
      profileViews: Number(body?.profileViews || 0),
      websiteClicks: Number(body?.websiteClicks || 0),
      aiRecommendations: Number(body?.aiRecommendations || 0),
      aiBookings: Number(body?.aiBookings || 0),
      founderNote: String(body?.founderNote || '').slice(0, 800),
    });

    const apiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL || 'More Community <noreply@morecommunity.app>';
    if (!apiKey) {
      return NextResponse.json({
        success: true,
        simulated: true,
        sentTo: recipient,
        subject: report.subject,
      });
    }

    const resend = new Resend(apiKey);
    const { error: sendErr } = await resend.emails.send({
      from: fromEmail,
      to: recipient,
      subject: body?.isTest ? `[Preview] ${report.subject}` : report.subject,
      html: report.html,
      text: report.text,
    });

    if (sendErr) {
      throw new Error(sendErr.message || 'Resend failed to deliver email.');
    }

    return NextResponse.json({
      success: true,
      simulated: false,
      sentTo: recipient,
      subject: report.subject,
    });
  } catch (err) {
    console.error('[Admin AI/Sponsor Impact] POST error:', err?.message || err);
    return NextResponse.json({ error: err?.message || 'Could not send sponsor report.' }, { status: 500 });
  }
}
