import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { checkRateLimit } from '../../../../src/lib/rateLimit';

const stripeKey = process.env.STRIPE_SECRET_KEY;
const isLiveStripe = Boolean(
  stripeKey &&
  !stripeKey.includes('mock') &&
  !stripeKey.includes('placeholder')
);

const stripe = new Stripe(stripeKey || 'sk_test_mock', {
  apiVersion: '2023-10-16',
});

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';
const supabase = createClient(supabaseUrl, supabaseKey);

export async function POST(req) {
  try {
    // 1. Rate limiting guard
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'anon';
    const rateCheck = checkRateLimit(`portal_${ip}`, 15, 60000);
    if (!rateCheck.success) {
      return NextResponse.json({ error: 'Too many requests. Please wait a moment.' }, { status: 429 });
    }

    // 2. User authentication verification
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

    let authUser = null;
    if (token) {
      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data?.user) {
        authUser = data.user;
      }
    }

    if (!authUser) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { customerId: incomingCustomerId, returnUrl: clientReturnUrl, proposalId, communityId } = await req.json();
    const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
    const defaultReturnUrl = `${baseUrl}/dashboard?tab=monetisation`;
    let returnUrl = defaultReturnUrl;
    if (clientReturnUrl && typeof clientReturnUrl === 'string') {
      try {
        const parsed = new URL(clientReturnUrl);
        const allowedOrigins = [new URL(baseUrl).origin, 'https://www.morecommunity.app', 'https://morecommunity.app'];
        const isLocalDev = process.env.NODE_ENV !== 'production' && parsed.hostname === 'localhost';
        if (allowedOrigins.includes(parsed.origin) || isLocalDev) {
          returnUrl = parsed.toString();
        }
      } catch {
        // Ignore malformed URL and keep default
      }
    }

    if (!isLiveStripe) {
      return NextResponse.json({
        url: returnUrl,
        simulated: true,
        message: 'Customer portal simulated mode'
      });
    }

    // 3. Resolve customer ID securely server-side (supports both platform & connected Direct Charge accounts)
    let targetCustomerId = null;
    let targetStripeAccount = null;

    // Collect candidate connected Stripe accounts if caller manages a sponsorship or club membership billed via Direct Charges
    const candidateAccounts = [];
    if (proposalId) {
      const { data: prop } = await supabase
        .from('partner_proposals')
        .select('community_id, proposer_user_id, tier')
        .eq('id', proposalId)
        .maybeSingle();
      if (prop && prop.proposer_user_id === authUser.id && prop.tier !== 'town_supporter' && prop.community_id && prop.community_id !== 'regional') {
        const { data: cRow } = await supabase.from('communities').select('stripe_account_id').eq('id', prop.community_id).maybeSingle();
        if (cRow?.stripe_account_id && !cRow.stripe_account_id.startsWith('acct_express_demo')) {
          candidateAccounts.push(cRow.stripe_account_id);
        }
      }
    }
    if (communityId && communityId !== 'regional') {
      const { data: cRow } = await supabase.from('communities').select('stripe_account_id').eq('id', communityId).maybeSingle();
      if (cRow?.stripe_account_id && !cRow.stripe_account_id.startsWith('acct_express_demo') && !candidateAccounts.includes(cRow.stripe_account_id)) {
        candidateAccounts.push(cRow.stripe_account_id);
      }
    }

    // If a specific Direct Charge connected account was identified, check it first
    if (authUser?.email) {
      for (const acctId of candidateAccounts) {
        try {
          const cList = await stripe.customers.list({ email: authUser.email, limit: 1 }, { stripeAccount: acctId });
          if (cList.data?.length > 0) {
            targetCustomerId = cList.data[0].id;
            targetStripeAccount = acctId;
            break;
          }
        } catch {}
      }
    }

    // Next check platform Stripe account
    if (!targetCustomerId && authUser?.email) {
      const customers = await stripe.customers.list({
        email: authUser.email,
        limit: 1
      });
      if (customers.data && customers.data.length > 0) {
        targetCustomerId = customers.data[0].id;
      }
    }

    // Fallback: scan caller's active partner proposals' connected accounts (if caller didn't pass proposalId)
    if (!targetCustomerId && authUser?.email) {
      const { data: myProps } = await supabase
        .from('partner_proposals')
        .select('community_id')
        .eq('proposer_user_id', authUser.id)
        .in('status', ['active', 'approved_awaiting_payment'])
        .limit(10);
      const propCommIds = Array.from(new Set((myProps || []).map((p) => p.community_id).filter((id) => id && id !== 'regional')));
      if (propCommIds.length > 0) {
        const { data: comms } = await supabase
          .from('communities')
          .select('stripe_account_id')
          .in('id', propCommIds);
        const acctIds = Array.from(
          new Set((comms || []).map((c) => c.stripe_account_id).filter((a) => a && !a.startsWith('acct_express_demo') && !candidateAccounts.includes(a)))
        );
        for (const acctId of acctIds) {
          try {
            const cList = await stripe.customers.list({ email: authUser.email, limit: 1 }, { stripeAccount: acctId });
            if (cList.data?.length > 0) {
              targetCustomerId = cList.data[0].id;
              targetStripeAccount = acctId;
              break;
            }
          } catch {}
        }
      }
    }

    // Fallback only if caller has a verified email matching the Stripe customer's email
    if (!targetCustomerId && incomingCustomerId && authUser?.email) {
      try {
        const retrieved = await stripe.customers.retrieve(incomingCustomerId);
        if (
          retrieved &&
          !retrieved.deleted &&
          retrieved.email &&
          retrieved.email.toLowerCase() === authUser.email.toLowerCase()
        ) {
          targetCustomerId = retrieved.id;
        }
      } catch (e) {
        // Not a valid or accessible customer
      }
    }

    if (!targetCustomerId) {
      return NextResponse.json({ error: 'No active Stripe billing customer found for your account' }, { status: 404 });
    }

    const portalSession = targetStripeAccount
      ? await stripe.billingPortal.sessions.create(
          { customer: targetCustomerId, return_url: returnUrl },
          { stripeAccount: targetStripeAccount }
        )
      : await stripe.billingPortal.sessions.create({
          customer: targetCustomerId,
          return_url: returnUrl,
        });

    return NextResponse.json({ url: portalSession.url, simulated: false });
  } catch (error) {
    console.error('Customer Portal error:', error);
    return NextResponse.json({ error: error.message || 'Could not open billing portal' }, { status: 500 });
  }
}
