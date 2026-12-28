import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { activateSponsorProposal } from '../../../../src/lib/sponsorActivation';

export const dynamic = 'force-dynamic';

const stripeKey = process.env.STRIPE_SECRET_KEY;
const isLiveStripe = Boolean(
  stripeKey && !stripeKey.includes('mock') && !stripeKey.includes('placeholder')
);
const stripe = new Stripe(stripeKey || 'sk_test_mock');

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
 * Verifies a completed Stripe Embedded Checkout session directly with Stripe
 * and activates the sponsor immediately (so the UI updates in <1s without waiting
 * for webhook delivery, while remaining 100% server-verified & idempotent).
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
    if (!authUser?.id) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { proposalId, sessionId, stripeAccount } = await req.json();
    if (!proposalId) {
      return NextResponse.json({ error: 'Missing proposalId' }, { status: 400 });
    }

    const { data: proposal } = await supabaseAdmin
      .from('partner_proposals')
      .select('*')
      .eq('id', proposalId)
      .maybeSingle();

    if (!proposal) {
      return NextResponse.json({ error: 'Proposal not found' }, { status: 404 });
    }
    if (proposal.proposer_user_id !== authUser.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (proposal.status === 'active' && proposal.sponsor_id) {
      return NextResponse.json({ activated: true, sponsorId: proposal.sponsor_id });
    }

    const resolvedSessionId = sessionId || proposal.stripe_checkout_session_id;
    if (!isLiveStripe) {
      // Development simulated mode only (when live Stripe key is absent)
      if (process.env.NODE_ENV === 'production') {
        return NextResponse.json({ error: 'Stripe is not configured' }, { status: 503 });
      }
      const result = await activateSponsorProposal({
        supabaseAdmin,
        proposalId,
        stripeSessionId: resolvedSessionId || `sim_${Date.now()}`,
        stripeSubscriptionId: `sub_sim_${Date.now()}`,
      });
      return NextResponse.json({ activated: true, sponsorId: result.sponsorId, simulated: true });
    }

    if (!resolvedSessionId) {
      return NextResponse.json({ error: 'Missing Stripe session ID' }, { status: 400 });
    }

    // Retrieve directly from Stripe (auto-resolve connected account from community record for Direct Charge club sponsorships)
    let verifiedStripeAccount = null;
    if (proposal.tier !== 'town_supporter' && proposal.community_id && proposal.community_id !== 'regional') {
      const { data: commRow } = await supabaseAdmin
        .from('communities')
        .select('stripe_account_id')
        .eq('id', proposal.community_id)
        .maybeSingle();
      const dbAcct = commRow?.stripe_account_id && !commRow.stripe_account_id.startsWith('acct_express_demo')
        ? commRow.stripe_account_id
        : null;
      if (dbAcct && (!stripeAccount || stripeAccount === dbAcct)) {
        verifiedStripeAccount = dbAcct;
      }
    }

    let session = null;
    if (verifiedStripeAccount) {
      try {
        session = await stripe.checkout.sessions.retrieve(resolvedSessionId, { stripeAccount: verifiedStripeAccount });
      } catch {
        // Fallback to platform account if session was created on platform
        session = await stripe.checkout.sessions.retrieve(resolvedSessionId);
      }
    } else {
      session = await stripe.checkout.sessions.retrieve(resolvedSessionId);
    }

    if (!session || session.payment_status !== 'paid') {
      return NextResponse.json({ error: 'Payment has not settled yet' }, { status: 402 });
    }
    if (session.metadata?.type !== 'sponsor_subscription' || session.metadata?.proposalId !== proposalId) {
      return NextResponse.json({ error: 'Checkout session does not match this proposal' }, { status: 400 });
    }

    const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id || null;
    const result = await activateSponsorProposal({
      supabaseAdmin,
      proposalId,
      stripeSessionId: session.id,
      stripeSubscriptionId: subId,
    });

    return NextResponse.json({
      activated: true,
      sponsorId: result.sponsorId,
    });
  } catch (err) {
    console.error('[POST /api/partner-proposals/activate] Error:', err);
    return NextResponse.json({ error: err?.message || 'Activation check failed' }, { status: 500 });
  }
}
