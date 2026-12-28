import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { checkRateLimit } from '../../../src/lib/rateLimit';
import { sendPushNotificationToUser } from '../../../src/lib/pushServer';
import {
  sendPartnerProposalLeaderEmail,
  sendSponsorApprovedPaymentEmail,
  sendWorkshopApprovedEmail,
} from '../../../src/lib/emailService';
import { isPlatformAdminEmail } from '../../../src/lib/adminAuth';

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

function sanitizeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^(javascript|data|vbscript):/i.test(s)) return '';
  if (/^https?:\/\//i.test(s)) return s.slice(0, 500);
  if (/^@[a-z0-9._-]+$/i.test(s)) {
    return `https://instagram.com/${s.slice(1)}`;
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(s)) {
    return `https://${s}`.slice(0, 500);
  }
  return '';
}

function sanitizeImageUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s.slice(0, 800);
  return '';
}

function normalizeProposal(row) {
  if (!row) return null;
  const sd = row.session_details && typeof row.session_details === 'object' ? row.session_details : {};
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    proposerUserId: row.proposer_user_id,
    userId: row.proposer_user_id,
    proposerName: row.proposer_name || '',
    authorName: row.proposer_name || '',
    contactEmail: row.contact_email || '',
    communityId: row.community_id,
    targetCommunityIds: Array.isArray(row.target_community_ids) ? row.target_community_ids : [],
    title: row.title,
    tagline: row.tagline || '',
    category: row.category || '',
    description: row.description || '',
    perk: row.perk || '',
    tier: row.tier || '',
    monthlyAmount: Number(row.monthly_amount || 0),
    leaderCut: Number(row.leader_cut || 0),
    isPremium: row.type === 'business_sponsor' && Number(row.monthly_amount || 0) > 0,
    website: row.website || '',
    ctaText: row.cta_text || '',
    ctaUrl: row.cta_url || '',
    bannerUrl: row.banner_url || '',
    sessionDetails: sd,
    ticketPrice: Number(sd.ticketPrice || 0),
    clubCut: Number(sd.clubCut || 0),
    minCapacity: Number(sd.minCapacity || 4),
    maxCapacity: Number(sd.maxCapacity || 14),
    duration: sd.duration || '',
    discipline: sd.discipline || row.category || '',
    hostName: sd.hostName || row.proposer_name || '',
    qualifications: sd.qualifications || '',
    hasInsurance: Boolean(sd.hasInsurance),
    scheduledEventId: sd.scheduledEventId || null,
    sponsorId: row.sponsor_id || null,
    stripeCheckoutSessionId: row.stripe_checkout_session_id || null,
    stripeSubscriptionId: row.stripe_subscription_id || null,
    leaderNote: row.leader_note || '',
    reviewedBy: row.reviewed_by || null,
    reviewedAt: row.reviewed_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getAuthUser(req) {
  if (!supabaseAdmin) return null;
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

async function getLedCommunityIds(authUser) {
  if (!authUser?.id || !supabaseAdmin) return [];
  const [{ data: ownedComms }, { data: leaderMems }] = await Promise.all([
    supabaseAdmin.from('communities').select('id').eq('leader_id', authUser.id),
    supabaseAdmin
      .from('community_memberships')
      .select('community_id')
      .eq('user_id', authUser.id)
      .in('role', ['Leader', 'Co-Leader']),
  ]);
  const ids = new Set();
  (ownedComms || []).forEach((c) => c?.id && ids.add(c.id));
  (leaderMems || []).forEach((m) => m?.community_id && ids.add(m.community_id));
  return Array.from(ids);
}

async function canManageCommunity(authUser, communityId) {
  if (!authUser?.id || !communityId) return false;
  if (isPlatformAdminEmail(authUser.email)) return true;
  if (communityId === 'regional') return false;
  const [{ data: comm }, { data: mem }] = await Promise.all([
    supabaseAdmin.from('communities').select('leader_id').eq('id', communityId).maybeSingle(),
    supabaseAdmin
      .from('community_memberships')
      .select('role')
      .eq('community_id', communityId)
      .eq('user_id', authUser.id)
      .maybeSingle(),
  ]);
  if (comm?.leader_id && comm.leader_id === authUser.id) return true;
  if (mem?.role === 'Leader' || mem?.role === 'Co-Leader') return true;
  return false;
}

async function getCommunityLeaderUserIds(communityId) {
  if (!communityId || communityId === 'regional') return [];
  const [{ data: comm }, { data: mems }] = await Promise.all([
    supabaseAdmin.from('communities').select('leader_id').eq('id', communityId).maybeSingle(),
    supabaseAdmin
      .from('community_memberships')
      .select('user_id')
      .eq('community_id', communityId)
      .in('role', ['Leader', 'Co-Leader']),
  ]);
  const set = new Set();
  if (comm?.leader_id) set.add(comm.leader_id);
  (mems || []).forEach((m) => m?.user_id && set.add(m.user_id));
  return Array.from(set);
}

export async function GET(req) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ') || !authHeader.slice(7).trim()) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server storage misconfigured' }, { status: 500 });
    }
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const scope = (searchParams.get('scope') || '').trim();
    const communityId = (searchParams.get('communityId') || '').trim();

    if (communityId) {
      const allowed = await canManageCommunity(authUser, communityId);
      if (!allowed) {
        return NextResponse.json({ error: 'Forbidden: Only community leaders can view this inbox' }, { status: 403 });
      }
      const { data, error } = await supabaseAdmin
        .from('partner_proposals')
        .select('*')
        .eq('community_id', communityId)
        .neq('status', 'archived')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return NextResponse.json({ proposals: (data || []).map(normalizeProposal) });
    }

    if (scope === 'leader_all') {
      if (isPlatformAdminEmail(authUser.email)) {
        const { data, error } = await supabaseAdmin
          .from('partner_proposals')
          .select('*')
          .neq('status', 'archived')
          .order('created_at', { ascending: false })
          .limit(200);
        if (error) throw error;
        return NextResponse.json({ proposals: (data || []).map(normalizeProposal) });
      }
      const ledIds = await getLedCommunityIds(authUser);
      if (ledIds.length === 0) {
        return NextResponse.json({ proposals: [] });
      }
      const { data, error } = await supabaseAdmin
        .from('partner_proposals')
        .select('*')
        .in('community_id', ledIds)
        .neq('status', 'archived')
        .order('created_at', { ascending: false })
        .limit(150);
      if (error) throw error;
      return NextResponse.json({ proposals: (data || []).map(normalizeProposal) });
    }

    // Default: scope=mine — returns caller's own submissions
    const { data, error } = await supabaseAdmin
      .from('partner_proposals')
      .select('*')
      .eq('proposer_user_id', authUser.id)
      .neq('status', 'archived')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    return NextResponse.json({ proposals: (data || []).map(normalizeProposal) });
  } catch (err) {
    console.error('[GET /api/partner-proposals] Error:', err);
    return NextResponse.json({ error: err?.message || 'Failed to load proposals' }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ') || !authHeader.slice(7).trim()) {
      return NextResponse.json({ error: 'Sign in required to submit a proposal' }, { status: 401 });
    }
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server storage misconfigured' }, { status: 500 });
    }
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'anon';
    const rl = checkRateLimit(`partner_proposals_${ip}`, 15, 60000);
    if (!rl.success) {
      return NextResponse.json({ error: 'Too many submissions. Please wait a moment.' }, { status: 429 });
    }

    const authUser = await getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Sign in required to submit a proposal' }, { status: 401 });
    }

    const body = await req.json();
    const type = body?.type === 'business_sponsor' ? 'business_sponsor' : body?.type === 'guest_session' ? 'guest_session' : '';
    if (!type) {
      return NextResponse.json({ error: 'Invalid proposal type' }, { status: 400 });
    }

    const title = String(body?.title || '').trim().slice(0, 120);
    if (title.length < 2) {
      return NextResponse.json({ error: type === 'business_sponsor' ? 'Please enter your business name' : 'Please enter a workshop title' }, { status: 400 });
    }

    const rawCommunityIds = Array.isArray(body?.communityIds)
      ? body.communityIds.map((id) => String(id || '').trim()).filter(Boolean)
      : [];
    const singleCommunityId = String(body?.communityId || '').trim();
    const targetIds = Array.from(
      new Set(rawCommunityIds.length > 0 ? rawCommunityIds : singleCommunityId ? [singleCommunityId] : [])
    ).slice(0, 20);

    if (targetIds.length === 0) {
      return NextResponse.json({ error: 'Please select at least one community' }, { status: 400 });
    }

    // Fetch proposer profile name & target communities
    const [{ data: proposerRow }, { data: targetComms }] = await Promise.all([
      supabaseAdmin.from('users').select('name').eq('id', authUser.id).maybeSingle(),
      supabaseAdmin.from('communities').select('id, name, leader_id, location_name, tags, external_links').in('id', targetIds),
    ]);

    const validComms = targetComms || [];
    if (validComms.length === 0 && !(type === 'business_sponsor' && body?.tier === 'town_supporter')) {
      return NextResponse.json({ error: 'Target community not found' }, { status: 404 });
    }

    const proposerName = String(
      body?.proposerName || body?.hostName || proposerRow?.name || authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'Local Partner'
    )
      .trim()
      .slice(0, 100);
    const contactEmail = String(body?.contactEmail || authUser.email || '').trim().slice(0, 160);
    const safeWebsite = sanitizeUrl(body?.website);
    const safeCtaUrl = sanitizeUrl(body?.ctaUrl) || safeWebsite;
    const safeBannerUrl = sanitizeImageUrl(body?.bannerUrl);
    const tagline = String(body?.tagline || '').trim().slice(0, 140);
    const category = String(body?.category || '').trim().slice(0, 80);
    const description = String(body?.description || '').trim().slice(0, 1200);
    const perk = String(body?.perk || '').trim().slice(0, 220);
    const ctaText = String(body?.ctaText || (type === 'business_sponsor' ? 'Claim Offer' : 'Book Spot')).trim().slice(0, 60);

    const rowsToInsert = [];

    if (type === 'business_sponsor') {
      const tier =
        body?.tier === 'town_supporter'
          ? 'town_supporter'
          : body?.tier === 'network_sponsor'
            ? 'network_sponsor'
            : body?.tier === 'club_headline'
              ? 'club_headline'
              : 'club_partner';
      if (tier === 'town_supporter') {
        // Town Spotlight (£49/mo Founding Rate — 100% supports the More Community platform)
        const primaryCommId = validComms[0]?.id || 'regional';
        rowsToInsert.push({
          type: 'business_sponsor',
          status: 'pending',
          proposer_user_id: authUser.id,
          proposer_name: proposerName,
          contact_email: contactEmail,
          community_id: primaryCommId,
          target_community_ids: validComms.map((c) => c.id),
          title,
          tagline,
          category: category || 'Local Business',
          description,
          perk,
          tier: 'town_supporter',
          monthly_amount: 49,
          leader_cut: 0,
          website: safeWebsite,
          cta_text: ctaText,
          cta_url: safeCtaUrl,
          banner_url: safeBannerUrl,
          session_details: {},
        });
      } else if (tier === 'network_sponsor') {
        // Multi-Chapter Network Sponsor (£99/mo Founding Rate — 80% (£79.20) to Founding Network Fund, 20% More)
        // Resolve the true Founding HQ root community (no parent= tag / parent_community_id) rather than arbitrary IN() return order
        const getParentId = (comm) => {
          const tags = Array.isArray(comm?.tags) ? comm.tags : [];
          const cfgTag = tags.find((t) => typeof t === 'string' && t.startsWith('__cfg:')) || '';
          const match = cfgTag.match(/(?:^|[,:])parent=([^,]+)/);
          if (match?.[1]) return match[1].trim();
          const links = Array.isArray(comm?.external_links) ? comm.external_links : [];
          const settings = links.find((i) => i && i.__type === 'community_settings');
          return settings?.parent_community_id || null;
        };
        const hqComm =
          validComms.find((c) => !getParentId(c)) ||
          validComms.find((c) => c.id === singleCommunityId) ||
          validComms[0];
        const primaryCommId = hqComm?.id || singleCommunityId;
        rowsToInsert.push({
          type: 'business_sponsor',
          status: 'pending',
          proposer_user_id: authUser.id,
          proposer_name: proposerName,
          contact_email: contactEmail,
          community_id: primaryCommId,
          target_community_ids: validComms.map((c) => c.id),
          title,
          tagline,
          category: category || 'National / Outdoor Brand',
          description,
          perk,
          tier: 'network_sponsor',
          monthly_amount: 99,
          leader_cut: 79.2,
          website: safeWebsite,
          cta_text: ctaText,
          cta_url: safeCtaUrl,
          banner_url: safeBannerUrl,
          session_details: { chapterCount: validComms.length },
        });
      } else {
        // Club Supporter (£15/mo, £12/mo to club) or Club Headline Partner (£49/mo, £39.20/mo to club)
        // 1 proposal per club so each leader keeps independent veto
        const isHeadline = tier === 'club_headline';
        const monthlyAmt = isHeadline ? 49 : 15;
        const clubShare = isHeadline ? 39.2 : 12;
        for (const comm of validComms) {
          rowsToInsert.push({
            type: 'business_sponsor',
            status: 'pending',
            proposer_user_id: authUser.id,
            proposer_name: proposerName,
            contact_email: contactEmail,
            community_id: comm.id,
            target_community_ids: [comm.id],
            title,
            tagline,
            category: category || 'Local Business',
            description,
            perk,
            tier,
            monthly_amount: monthlyAmt,
            leader_cut: clubShare,
            website: safeWebsite,
            cta_text: ctaText,
            cta_url: safeCtaUrl,
            banner_url: safeBannerUrl,
            session_details: {},
          });
        }
      }
    } else {
      // Guest Workshop Pitch (£0 upfront, per-ticket split)
      const sd = body?.sessionDetails && typeof body.sessionDetails === 'object' ? body.sessionDetails : {};
      const ticketPrice = Math.max(0, Math.min(500, Number(sd.ticketPrice ?? body?.ticketPrice ?? 0) || 0));
      const clubCut = Math.max(0, Math.min(ticketPrice, Number(sd.clubCut ?? body?.clubCut ?? 0) || 0));
      const minCapacity = Math.max(1, Math.min(200, parseInt(sd.minCapacity ?? body?.minCapacity ?? 4, 10) || 4));
      const maxCapacity = Math.max(minCapacity, Math.min(500, parseInt(sd.maxCapacity ?? body?.maxCapacity ?? 14, 10) || 14));

      const primaryComm = validComms[0];
      rowsToInsert.push({
        type: 'guest_session',
        status: 'pending',
        proposer_user_id: authUser.id,
        proposer_name: proposerName,
        contact_email: contactEmail,
        community_id: primaryComm.id,
        target_community_ids: [primaryComm.id],
        title,
        tagline,
        category: String(sd.discipline || category || 'Workshop').trim().slice(0, 80),
        description,
        perk: '',
        tier: 'guest_workshop',
        monthly_amount: 0,
        leader_cut: 0,
        website: safeWebsite,
        cta_text: 'Book Workshop',
        cta_url: safeCtaUrl,
        banner_url: safeBannerUrl,
        session_details: {
          discipline: String(sd.discipline || category || 'Workshop').trim().slice(0, 80),
          duration: String(sd.duration || '90 mins').trim().slice(0, 40),
          minCapacity,
          maxCapacity,
          ticketPrice,
          clubCut,
          hostName: String(sd.hostName || proposerName).trim().slice(0, 100),
          qualifications: String(sd.qualifications || '').trim().slice(0, 260),
          hasInsurance: Boolean(sd.hasInsurance),
        },
      });
    }

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from('partner_proposals')
      .insert(rowsToInsert)
      .select('*');

    if (insertErr) throw insertErr;

    // Notify community leaders (in-app + push + Resend email)
    const commById = new Map(validComms.map((c) => [c.id, c]));
    for (const prop of inserted || []) {
      const targetComm = commById.get(prop.community_id);
      const leaderIds = await getCommunityLeaderUserIds(prop.community_id);
      const isSponsor = prop.type === 'business_sponsor';
      const notifTitle = isSponsor
        ? `🏪 New Sponsor Offer: ${prop.title}`
        : `🎓 New Workshop Pitch: ${prop.title}`;
      const sponsorTierSummary =
        prop.tier === 'town_supporter'
          ? '£49/mo Town Spotlight'
          : prop.tier === 'network_sponsor'
            ? '£99/mo · £79.20/mo to network fund'
            : prop.tier === 'club_headline'
              ? '£49/mo · £39.20/mo to club fund'
              : `£${Number(prop.monthly_amount || 15)}/mo · £${Number(prop.leader_cut || 12)}/mo to club fund`;
      const notifMsg = isSponsor
        ? `${prop.title} wants to sponsor ${targetComm?.name || 'your club'} (${sponsorTierSummary}). Tap to review & approve.`
        : `${prop.proposer_name} pitched "${prop.title}" to ${targetComm?.name || 'your club'} (£${prop.session_details?.ticketPrice || 0} ticket · £${prop.session_details?.clubCut || 0}/ticket to club fund).`;
      const notifLink = `/dashboard?community=${encodeURIComponent(prop.community_id)}&open=pitches`;

      for (const leaderId of leaderIds) {
        if (leaderId === authUser.id) continue;
        try {
          await supabaseAdmin.from('notifications').insert({
            user_id: leaderId,
            type: 'community',
            title: notifTitle,
            message: notifMsg,
            link: notifLink,
            is_read: false,
          });
          await sendPushNotificationToUser(
            leaderId,
            {
              title: notifTitle,
              body: notifMsg,
              url: notifLink,
              tag: `partner-proposal-${prop.id}`,
            },
            'leader_alerts'
          ).catch(() => {});

          const authRes = await supabaseAdmin.auth.admin.getUserById(leaderId);
          const leaderEmail = authRes?.data?.user?.email;
          if (leaderEmail) {
            await sendPartnerProposalLeaderEmail({
              to: leaderEmail,
              leaderName: authRes?.data?.user?.user_metadata?.full_name || 'Leader',
              communityName: targetComm?.name || 'your community',
              communityId: prop.community_id,
              proposal: normalizeProposal(prop),
            }).catch((e) => console.warn('Leader proposal email failed:', e?.message));
          }
        } catch (notifyErr) {
          console.warn('Leader notification error:', notifyErr?.message);
        }
      }
    }

    return NextResponse.json(
      { proposals: (inserted || []).map(normalizeProposal) },
      { status: 201 }
    );
  } catch (err) {
    console.error('[POST /api/partner-proposals] Error:', err);
    return NextResponse.json({ error: err?.message || 'Failed to submit proposal' }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ') || !authHeader.slice(7).trim()) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Server storage misconfigured' }, { status: 500 });
    }
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = await req.json();
    const proposalId = String(body?.proposalId || '').trim();
    const action = String(body?.action || '').trim();
    const leaderNote = String(body?.leaderNote || '').trim().slice(0, 500);

    if (!proposalId || !['approve', 'decline', 'archive'].includes(action)) {
      return NextResponse.json({ error: 'Missing proposalId or invalid action' }, { status: 400 });
    }

    const { data: proposal, error: fetchErr } = await supabaseAdmin
      .from('partner_proposals')
      .select('*')
      .eq('id', proposalId)
      .maybeSingle();

    if (fetchErr || !proposal) {
      return NextResponse.json({ error: 'Proposal not found' }, { status: 404 });
    }

    const isOwner = proposal.proposer_user_id === authUser.id;
    const isManager = await canManageCommunity(authUser, proposal.community_id);

    if (action === 'archive') {
      if (!isOwner && !isManager) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const { data: updated, error: updErr } = await supabaseAdmin
        .from('partner_proposals')
        .update({ status: 'archived', updated_at: new Date().toISOString() })
        .eq('id', proposalId)
        .select('*')
        .single();
      if (updErr) throw updErr;
      return NextResponse.json({ proposal: normalizeProposal(updated) });
    }

    // Approve / Decline strictly require leader, co-leader, or platform admin
    if (!isManager) {
      return NextResponse.json({ error: 'Only community leaders can review proposals' }, { status: 403 });
    }

    const { data: commRow } = await supabaseAdmin
      .from('communities')
      .select('id, name, location_name')
      .eq('id', proposal.community_id)
      .maybeSingle();

    if (action === 'decline') {
      const { data: updated, error: updErr } = await supabaseAdmin
        .from('partner_proposals')
        .update({
          status: 'declined',
          leader_note: leaderNote || proposal.leader_note,
          reviewed_by: authUser.id,
          reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', proposalId)
        .select('*')
        .single();
      if (updErr) throw updErr;
      return NextResponse.json({ proposal: normalizeProposal(updated) });
    }

    // action === 'approve'
    if (proposal.type === 'business_sponsor') {
      const nextStatus = proposal.status === 'active' ? 'active' : 'approved_awaiting_payment';
      const { data: updated, error: updErr } = await supabaseAdmin
        .from('partner_proposals')
        .update({
          status: nextStatus,
          leader_note: leaderNote || proposal.leader_note,
          reviewed_by: authUser.id,
          reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', proposalId)
        .select('*')
        .single();
      if (updErr) throw updErr;

      // Notify proposer + email 1-tap in-app Stripe activation link
      const payLink = `/partner?mode=tracking&payProposal=${encodeURIComponent(updated.id)}`;
      const commName = commRow?.name || 'the community';
      try {
        await supabaseAdmin.from('notifications').insert({
          user_id: updated.proposer_user_id,
          type: 'community',
          title: `🎉 ${commName} approved your sponsorship!`,
          message: `Tap to complete your £${Number(updated.monthly_amount || 15)}/mo sponsorship inside More Community and go live immediately.`,
          link: payLink,
          is_read: false,
        });
        await sendPushNotificationToUser(
          updated.proposer_user_id,
          {
            title: `🎉 ${commName} approved your sponsorship!`,
            body: `Complete payment in-app to go live on ${commName}'s page & feed.`,
            url: payLink,
            tag: `sponsor-approved-${updated.id}`,
          },
          'announcements'
        ).catch(() => {});

        let recipientEmail = updated.contact_email;
        if (!recipientEmail) {
          const authRes = await supabaseAdmin.auth.admin.getUserById(updated.proposer_user_id);
          recipientEmail = authRes?.data?.user?.email || '';
        }
        if (recipientEmail) {
          await sendSponsorApprovedPaymentEmail({
            to: recipientEmail,
            businessName: updated.title,
            communityName: commName,
            monthlyAmount: Number(updated.monthly_amount || 15),
            proposalId: updated.id,
            leaderNote,
          }).catch((e) => console.warn('Sponsor approval email failed:', e?.message));
        }
      } catch (notifyErr) {
        console.warn('Sponsor approval notify error:', notifyErr?.message);
      }

      return NextResponse.json({ proposal: normalizeProposal(updated) });
    }

    // Guest Workshop approval — optionally schedule & publish directly as a live club event!
    const sd = proposal.session_details && typeof proposal.session_details === 'object' ? { ...proposal.session_details } : {};
    const scheduleDate = String(body?.scheduleDate || '').trim();
    const scheduleTime = String(body?.scheduleTime || '10:00').trim();
    const scheduleLocation = String(body?.scheduleLocation || commRow?.location_name || 'Local Meeting Point').trim();

    let createdEvent = null;
    if (scheduleDate) {
      const eventId = randomUUID();
      const hostLabel = sd.hostName || proposal.proposer_name || 'Guest Instructor';
      const extraLines = [
        proposal.description || '',
        `Hosted in partnership with ${hostLabel}${sd.qualifications ? ` (${sd.qualifications})` : ''}.`,
        sd.duration ? `Duration: ${sd.duration}.` : '',
        sd.hasInsurance ? 'Public Liability Insurance confirmed by guest instructor.' : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const { data: evRow, error: evErr } = await supabaseAdmin
        .from('events')
        .insert({
          id: eventId,
          community_id: proposal.community_id,
          title: proposal.title,
          date: scheduleDate,
          time: scheduleTime,
          location: scheduleLocation,
          image: proposal.banner_url || null,
          attendees: 0,
          description: extraLines,
          status: 'published',
          max_capacity: sd.maxCapacity ? parseInt(sd.maxCapacity, 10) : null,
          ticket_price: sd.ticketPrice != null ? Math.max(0, Number(sd.ticketPrice)) : 0,
          cohost_community_ids: [],
          pending_cohost_community_ids: [],
        })
        .select('*')
        .single();

      if (evErr) throw new Error(`Approved workshop, but event scheduling failed: ${evErr.message}`);
      createdEvent = evRow;
      sd.scheduledEventId = evRow.id;
      sd.scheduledDate = scheduleDate;
      sd.scheduledTime = scheduleTime;
      sd.scheduledLocation = scheduleLocation;
    }

    const { data: updated, error: updErr } = await supabaseAdmin
      .from('partner_proposals')
      .update({
        status: 'active',
        session_details: sd,
        leader_note: leaderNote || proposal.leader_note,
        reviewed_by: authUser.id,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', proposalId)
      .select('*')
      .single();
    if (updErr) throw updErr;

    const commName = commRow?.name || 'the community';
    const targetLink = createdEvent
      ? `/events/${encodeURIComponent(createdEvent.id)}`
      : `/partner?mode=tracking`;

    try {
      await supabaseAdmin.from('notifications').insert({
        user_id: updated.proposer_user_id,
        type: 'community',
        title: `🎉 Workshop Approved: ${updated.title}`,
        message: createdEvent
          ? `${commName} scheduled your workshop for ${scheduleDate} at ${scheduleTime}. Members can book now!`
          : `${commName} accepted your guest workshop pitch! Check your Partner Portal for details.`,
        link: targetLink,
        is_read: false,
      });
      let recipientEmail = updated.contact_email;
      if (!recipientEmail) {
        const authRes = await supabaseAdmin.auth.admin.getUserById(updated.proposer_user_id);
        recipientEmail = authRes?.data?.user?.email || '';
      }
      if (recipientEmail) {
        await sendWorkshopApprovedEmail({
          to: recipientEmail,
          hostName: sd.hostName || updated.proposer_name || 'Partner',
          workshopTitle: updated.title,
          communityName: commName,
          eventId: createdEvent?.id || null,
          scheduleDate,
          scheduleTime,
          scheduleLocation,
          leaderNote,
        }).catch((e) => console.warn('Workshop approval email failed:', e?.message));
      }
    } catch (notifyErr) {
      console.warn('Workshop approval notify error:', notifyErr?.message);
    }

    return NextResponse.json({
      proposal: normalizeProposal(updated),
      event: createdEvent,
    });
  } catch (err) {
    console.error('[PATCH /api/partner-proposals] Error:', err);
    return NextResponse.json({ error: err?.message || 'Failed to update proposal' }, { status: 500 });
  }
}
