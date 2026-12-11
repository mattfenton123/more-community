import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { checkRateLimit } from '../../../../src/lib/rateLimit';

const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();
const isLiveKey = Boolean(stripeKey && (stripeKey.startsWith('sk_live_') || stripeKey.startsWith('rk_live_')));
const isTestKey = Boolean(stripeKey && (stripeKey.startsWith('sk_test_') || stripeKey.startsWith('rk_test_')));
const hasStripeConfigured = isLiveKey || isTestKey;

const stripe = hasStripeConfigured ? new Stripe(stripeKey) : null;
const hasPublishableKey = Boolean(
  (process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '').trim() &&
  !(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '').includes('placeholder')
);

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';
const supabase = createClient(supabaseUrl, supabaseKey);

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

const isPlatformAdminEmail = (email) => Boolean(email && ADMIN_EMAILS.includes(String(email).toLowerCase()));

function appendAccountIdParam(rawUrl, accountId) {
  const parsed = new URL(rawUrl);
  parsed.searchParams.set('account_id', accountId);
  return parsed.toString();
}

export async function POST(req) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'anon';
    const rateCheck = checkRateLimit(`connect_${ip}`, 30, 60000);
    if (!rateCheck.success) {
      return NextResponse.json({ error: 'Too many requests. Please wait a moment.' }, { status: 429 });
    }

    const authHeader = req.headers.get('authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

    let authUser = null;
    if (token) {
      try {
        const { data, error } = await supabase.auth.getUser(token);
        if (!error && data?.user) {
          authUser = data.user;
        }
      } catch {
        // Invalid or expired token
      }
    }

    if (!authUser) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { communityId, returnUrl: clientReturnUrl, embedded = true, mode = 'onboarding' } = await req.json();

    if (!communityId) {
      return NextResponse.json({ error: 'Missing communityId' }, { status: 400 });
    }

    // 1. Verify community exists
    const { data: comm, error: commErr } = await supabase
      .from('communities')
      .select('id, name, leader_id, stripe_account_id')
      .eq('id', communityId)
      .maybeSingle();

    if (commErr || !comm) {
      if (commErr) console.error('Stripe Connect community lookup error:', commErr);
      return NextResponse.json({ error: 'Community not found' }, { status: 404 });
    }

    // 1b. Verify caller is the community leader, co-leader, or verified platform admin
    let isAuthorized = Boolean(
      isPlatformAdminEmail(authUser.email) ||
      (comm.leader_id && comm.leader_id === authUser.id)
    );
    if (!isAuthorized) {
      const { data: membership } = await supabase
        .from('community_memberships')
        .select('role')
        .eq('community_id', comm.id)
        .eq('user_id', authUser.id)
        .maybeSingle();

      if (membership?.role === 'Leader' || membership?.role === 'Co-Leader') {
        isAuthorized = true;
      }
    }

    if (!isAuthorized) {
      return NextResponse.json(
        { error: 'Only community leaders or platform admins can connect a payout account.' },
        { status: 403 }
      );
    }

    const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
    const defaultReturnUrl = `${baseUrl}/dashboard?tab=monetisation&stripe_connect=success`;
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
    const refreshUrl = `${baseUrl}/dashboard?tab=monetisation&stripe_connect=refresh`;

    // 2. If running without a live Stripe key, or in sandbox test mode with unconfigured Connect
    const useSimulatedSandbox = !isLiveKey;

    if (useSimulatedSandbox) {
      // If a test key exists, attempt to generate real test Connect link if supported by dashboard
      if (stripe && isTestKey) {
        try {
          let testAccountId = comm.stripe_account_id && !comm.stripe_account_id.startsWith('acct_express_demo') ? comm.stripe_account_id : null;
          
          if (!testAccountId) {
            const account = await stripe.accounts.create({
              type: 'standard',
              country: 'GB',
              email: authUser?.email || 'leader@morecommunity.app',
              business_profile: {
                name: comm.name || 'More Community',
                url: `${baseUrl}/community/${comm.id}`,
              },
              metadata: {
                communityId: comm.id,
                communityName: comm.name || 'Community',
                platform: 'morecommunity.app'
              }
            });
            testAccountId = account.id;
            await supabase.from('communities').update({ stripe_account_id: testAccountId }).eq('id', comm.id);
          }

          const accountLink = await stripe.accountLinks.create({
            account: testAccountId,
            refresh_url: refreshUrl,
            return_url: appendAccountIdParam(returnUrl, testAccountId),
            type: 'account_onboarding',
          });

          return NextResponse.json({
            url: accountLink.url,
            accountId: testAccountId,
            simulated: false
          });
        } catch (testApiErr) {
          console.warn('Stripe Test Connect API returned error, activating seamless sandbox test account:', testApiErr.message);
        }
      }

      // Seamless Sandbox Fallback: instantly marks community connected for testing
      const simulatedAccountId = `acct_express_demo_${communityId}`;
      await supabase
        .from('communities')
        .update({ stripe_account_id: simulatedAccountId })
        .eq('id', comm.id);

      const simulatedUrl = appendAccountIdParam(returnUrl, simulatedAccountId);
      return NextResponse.json({
        url: simulatedUrl,
        accountId: simulatedAccountId,
        simulated: true,
        message: 'Stripe Test Sandbox connected successfully.'
      });
    }

    // 3. Production Live Stripe Connect (sk_live_...)
    let targetAccountId = null;

    if (comm.stripe_account_id && !comm.stripe_account_id.startsWith('acct_express_demo')) {
      try {
        const existing = await stripe.accounts.retrieve(comm.stripe_account_id);
        if (existing && !existing.deleted) {
          targetAccountId = existing.id;
        }
      } catch (retErr) {
        console.warn('Previously stored stripe_account_id not found in live Stripe:', comm.stripe_account_id);
      }
    }

    if (!targetAccountId) {
      let account;
      try {
        // Controller-configured Express account supports BOTH Direct Charges and in-app Connect Embedded Components
        account = await stripe.accounts.create({
          country: 'GB',
          email: authUser?.email || undefined,
          controller: {
            fees: { payer: 'account' },
            losses: { payments: 'stripe' },
            stripe_dashboard: { type: 'express' },
          },
          capabilities: {
            card_payments: { requested: true },
            transfers: { requested: true },
          },
          business_profile: {
            name: comm.name || 'More Community',
            url: `${baseUrl}/community/${comm.id}`,
          },
          metadata: {
            communityId: comm.id,
            leaderId: authUser?.id || comm.leader_id || 'leader',
            communityName: comm.name || 'Community',
            platform: 'morecommunity.app'
          },
        });
      } catch (controllerErr) {
        console.warn('Controller account creation fell back to standard account:', controllerErr?.message);
        account = await stripe.accounts.create({
          type: 'standard',
          country: 'GB',
          email: authUser?.email || undefined,
          business_profile: {
            name: comm.name || 'More Community',
            url: `${baseUrl}/community/${comm.id}`,
          },
          metadata: {
            communityId: comm.id,
            leaderId: authUser?.id || comm.leader_id || 'leader',
            communityName: comm.name || 'Community',
            platform: 'morecommunity.app'
          },
        });
      }
      targetAccountId = account.id;

      await supabase
        .from('communities')
        .update({ stripe_account_id: targetAccountId })
        .eq('id', comm.id);
    }

    // Prefer in-app Stripe Connect Embedded Components when requested & publishable key is configured
    if (embedded !== false && hasPublishableKey) {
      try {
        const accountSession = await stripe.accountSessions.create({
          account: targetAccountId,
          components: {
            account_onboarding: { enabled: true },
            payouts: { enabled: true },
            account_management: { enabled: true },
          },
        });

        return NextResponse.json({
          embedded: true,
          clientSecret: accountSession.client_secret,
          accountId: targetAccountId,
          mode,
          simulated: false,
        });
      } catch (embeddedErr) {
        console.warn('Stripe Connect embedded session unavailable for account, falling back to hosted link:', embeddedErr?.message);
      }
    }

    const accountLink = await stripe.accountLinks.create({
      account: targetAccountId,
      refresh_url: refreshUrl,
      return_url: appendAccountIdParam(returnUrl, targetAccountId),
      type: 'account_onboarding',
    });

    return NextResponse.json({
      embedded: false,
      url: accountLink.url,
      accountId: targetAccountId,
      simulated: false,
    });
  } catch (error) {
    console.error('Stripe Connect error:', error);
    if (isLiveKey) {
      return NextResponse.json({
        error: error.message || 'Stripe Connect onboarding failed'
      }, { status: 500 });
    }
    // Graceful fallback to sandbox in non-live test mode only
    const simulatedAccountId = `acct_express_demo_fallback`;
    const fallbackUrl = `https://www.morecommunity.app/dashboard?tab=monetisation&stripe_connect=success&account_id=${simulatedAccountId}`;
    return NextResponse.json({
      url: fallbackUrl,
      accountId: simulatedAccountId,
      simulated: true,
      warning: error.message
    });
  }
}

export async function GET(req) {
  try {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    const { data: authData, error: authErr } = await supabase.auth.getUser(token);
    const authUser = authData?.user;
    if (authErr || !authUser) {
      return NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get('accountId');

    if (!accountId) {
      return NextResponse.json({ error: 'Missing accountId' }, { status: 400 });
    }

    // Verify caller manages the community owning this Stripe account (or is platform admin)
    if (!isPlatformAdminEmail(authUser.email)) {
      const { data: comm } = await supabase
        .from('communities')
        .select('id, leader_id')
        .eq('stripe_account_id', accountId)
        .maybeSingle();
      if (!comm) {
        return NextResponse.json({ error: 'Account not found' }, { status: 404 });
      }
      let allowed = comm.leader_id === authUser.id;
      if (!allowed) {
        const { data: mem } = await supabase
          .from('community_memberships')
          .select('role')
          .eq('community_id', comm.id)
          .eq('user_id', authUser.id)
          .maybeSingle();
        allowed = mem?.role === 'Leader' || mem?.role === 'Co-Leader';
      }
      if (!allowed) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    if (accountId.startsWith('acct_express_demo')) {
      return NextResponse.json({
        connected: true,
        payouts_enabled: true,
        charges_enabled: true,
        country: 'GB',
        currency: 'gbp',
        simulated: true,
        details_submitted: true,
        status: 'active'
      });
    }

    if (!stripe) {
      return NextResponse.json({
        connected: false,
        error: 'Stripe is not configured in this environment'
      });
    }

    const account = await stripe.accounts.retrieve(accountId);
    return NextResponse.json({
      connected: account.details_submitted || Boolean(account.payouts_enabled),
      payouts_enabled: Boolean(account.payouts_enabled),
      charges_enabled: Boolean(account.charges_enabled),
      country: account.country || 'GB',
      currency: account.default_currency || 'gbp',
    });
  } catch (error) {
    console.error('Stripe Connect status error:', error);
    return NextResponse.json({ error: 'Could not retrieve Stripe account status' }, { status: 500 });
  }
}
