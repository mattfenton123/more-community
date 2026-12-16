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

const stripe = new Stripe(stripeKey || 'sk_test_mock');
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

export async function POST(req) {
  try {
    // 1. Rate limiting guard
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'anon';
    const rateCheck = checkRateLimit(`checkout_${ip}`, 25, 60000);
    if (!rateCheck.success) {
      return NextResponse.json({ error: 'Too many checkout requests. Please wait a moment.' }, { status: 429 });
    }

    const authHeader = req.headers.get('authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

    let authUser = null;
    if (token) {
      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data?.user) {
        authUser = data.user;
      }
    }

    const {
      type = 'event',
      eventId,
      proposalId,
      userId: incomingUserId,
      communityId: incomingCommunityId,
      interval = 'annual',
      referredBy,
      quantity: incomingQuantity = 1,
      guestName = '',
      guestEmail = '',
      embedded = true,
    } = await req.json();

    const ticketQuantity = type === 'event' ? Math.min(2, Math.max(1, parseInt(incomingQuantity, 10) || 1)) : 1;

    // Strict authentication required — never trust unauthenticated client userId
    if (!authUser?.id) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    const userId = authUser.id;
    const safeReferredBy = referredBy && referredBy !== userId ? String(referredBy).slice(0, 80) : '';

    if (
      (type === 'event' && !eventId) ||
      ((type === 'subscription' || type === 'leader_pro') && !incomingCommunityId) ||
      (type === 'sponsor_subscription' && !proposalId)
    ) {
      return NextResponse.json({ error: 'Missing required parameters' }, { status: 400 });
    }

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app';
    let verifiedPrice = 0;
    let verifiedTitle = '';
    let communityId = incomingCommunityId || '';
    let leaderStripeAccountId = null;
    let isSubscription = false;
    let recurringInterval = 'month';
    let feePercent = 5; // Default 5% standard platform fee

    // 2. Fetch and strictly verify price from database
    if (type === 'leader_pro') {
      const { data: commData, error: commErr } = await supabase
        .from('communities')
        .select('id, name, leader_id')
        .eq('id', communityId)
        .maybeSingle();

      if (commErr || !commData) {
        if (commErr) console.error('Stripe checkout community lookup error:', commErr);
        return NextResponse.json({ error: 'Community not found' }, { status: 404 });
      }

      // Strictly verify community leader, co-leader, or verified platform admin
      let canUpgradePro = Boolean(isPlatformAdminEmail(authUser.email) || (commData.leader_id && authUser.id === commData.leader_id));
      if (!canUpgradePro) {
        const { data: memRow } = await supabase
          .from('community_memberships')
          .select('role')
          .eq('community_id', communityId)
          .eq('user_id', authUser.id)
          .maybeSingle();
        if (memRow?.role === 'Leader' || memRow?.role === 'Co-Leader') {
          canUpgradePro = true;
        }
      }
      if (!canUpgradePro) {
        return NextResponse.json({ error: 'Only community leaders can activate Leader Pro' }, { status: 403 });
      }

      const isAnnual = interval === 'annual';
      verifiedPrice = isAnnual ? 165.00 : 16.50;
      verifiedTitle = `MORE Leader Pro (${isAnnual ? 'Annual' : 'Monthly'})`;
      recurringInterval = isAnnual ? 'year' : 'month';
      isSubscription = true;
      leaderStripeAccountId = null; // Direct to platform
      feePercent = 0;
    } else if (type === 'subscription') {
      const { data: commData, error: commErr } = await supabase
        .from('communities')
        .select('id, name, subscription_price, stripe_account_id, is_insured, insurance_tier')
        .eq('id', communityId)
        .maybeSingle();

      if (commErr || !commData) {
        return NextResponse.json({ error: 'Community not found' }, { status: 404 });
      }

      verifiedPrice = Number(commData.subscription_price || 0);
      if (verifiedPrice <= 0) {
        return NextResponse.json({ error: 'Community does not offer a paid membership tier' }, { status: 400 });
      }

      verifiedTitle = `${commData.name} Membership`;
      isSubscription = true;
      recurringInterval = 'month';

      // Look up leader connected account strictly from database
      if (commData.stripe_account_id && !commData.stripe_account_id.startsWith('acct_express_demo')) {
        leaderStripeAccountId = commData.stripe_account_id;
      }

      // Pro leaders get 2% reduced platform fee (60% discount), standard leaders pay 5%
      const isProLeader = Boolean(commData.is_insured || commData.insurance_tier === 'pro');
      feePercent = isProLeader ? 2 : 5;
    } else if (type === 'sponsor_subscription') {
      const { data: propRow, error: propErr } = await supabase
        .from('partner_proposals')
        .select('*')
        .eq('id', proposalId)
        .maybeSingle();

      if (propErr || !propRow) {
        return NextResponse.json({ error: 'Sponsorship proposal not found' }, { status: 404 });
      }
      if (propRow.type !== 'business_sponsor') {
        return NextResponse.json({ error: 'This proposal does not require a sponsor subscription' }, { status: 400 });
      }
      if (propRow.proposer_user_id !== userId && !isPlatformAdminEmail(authUser.email)) {
        return NextResponse.json({ error: 'Forbidden: You can only activate your own sponsorship proposal' }, { status: 403 });
      }
      if (propRow.status === 'active') {
        return NextResponse.json({ error: 'This sponsorship is already active and live' }, { status: 409 });
      }
      if (propRow.status !== 'approved_awaiting_payment') {
        return NextResponse.json({ error: 'This sponsorship must be approved by the community leader before payment' }, { status: 400 });
      }

      const isTownTier = propRow.tier === 'town_supporter';
      const isClubHeadlineTier = propRow.tier === 'club_headline';
      verifiedPrice = isTownTier || isClubHeadlineTier ? 49.00 : 15.00;
      verifiedTitle = isTownTier
        ? `Town Spotlight Placement — ${propRow.title}`
        : isClubHeadlineTier
          ? `Club Headline Sponsorship — ${propRow.title}`
          : `Local Club Sponsorship — ${propRow.title}`;
      communityId = propRow.community_id || '';
      isSubscription = true;
      recurringInterval = 'month';
      feePercent = isTownTier ? 0 : 20; // Club tiers: 80% straight to club fund, 20% More platform fee; Town Spotlight: 100% More platform

      if (!isTownTier && communityId && communityId !== 'regional') {
        const { data: commData } = await supabase
          .from('communities')
          .select('stripe_account_id')
          .eq('id', communityId)
          .maybeSingle();
        if (commData?.stripe_account_id && !commData.stripe_account_id.startsWith('acct_express_demo')) {
          leaderStripeAccountId = commData.stripe_account_id;
        }
      }
    } else {
      // Event Ticket
      const { data: eventData, error: eventErr } = await supabase
        .from('events')
        .select('id, title, ticket_price, community_id, status, max_capacity, cohost_community_ids')
        .eq('id', eventId)
        .maybeSingle();

      if (eventErr || !eventData) {
        return NextResponse.json({ error: 'Event not found' }, { status: 404 });
      }
      if (eventData.status && eventData.status !== 'published') {
        return NextResponse.json({ error: 'Ticket sales are closed for this event' }, { status: 400 });
      }

      verifiedPrice = Number(eventData.ticket_price || 0);
      if (verifiedPrice <= 0) {
        return NextResponse.json({ error: 'Event does not require paid tickets' }, { status: 400 });
      }

      if (eventData.max_capacity && Number(eventData.max_capacity) > 0) {
        const { data: goingRows } = await supabase
          .from('event_rsvps')
          .select('user_id, guest_name')
          .eq('event_id', eventId)
          .in('status', ['going', 'checked_in'])
          .neq('user_id', userId);
        const usedSeats = (goingRows || []).reduce(
          (sum, r) => sum + (r.guest_name && String(r.guest_name).trim() ? 2 : 1),
          0
        );
        if (usedSeats + ticketQuantity > Number(eventData.max_capacity)) {
          return NextResponse.json({ error: 'Not enough spots remaining for this event' }, { status: 409 });
        }
      }

      verifiedTitle = eventData.title;
      communityId = eventData.community_id;
      isSubscription = false;

      // Look up community leader's Stripe Connect account, visibility & Pro status from database
      if (communityId) {
        const { data: commData } = await supabase
          .from('communities')
          .select('stripe_account_id, is_insured, insurance_tier, visibility, is_private, is_banned')
          .eq('id', communityId)
          .maybeSingle();

        if (commData?.is_banned) {
          return NextResponse.json({ error: 'This community is currently unavailable' }, { status: 403 });
        }

        if (commData && (commData.visibility === 'private' || commData.visibility === 'invite-only' || commData.is_private) && !isPlatformAdminEmail(authUser.email)) {
          const checkIds = [communityId, ...(Array.isArray(eventData.cohost_community_ids) ? eventData.cohost_community_ids : [])].filter(Boolean);
          const { data: mems } = await supabase
            .from('community_memberships')
            .select('role')
            .eq('user_id', userId)
            .in('community_id', checkIds);
          const hasAccess = (mems || []).some((m) => m.role && m.role !== 'Pending');
          if (!hasAccess) {
            return NextResponse.json({ error: 'Join this private community before purchasing a ticket' }, { status: 403 });
          }
        }

        if (commData) {
          if (commData.stripe_account_id && !commData.stripe_account_id.startsWith('acct_express_demo')) {
            leaderStripeAccountId = commData.stripe_account_id;
          }
          const isProLeader = Boolean(commData.is_insured || commData.insurance_tier === 'pro');
          feePercent = isProLeader ? 2 : 5;
        }
      }
    }

    if (!isLiveStripe) {
      return NextResponse.json({
        simulated: true,
        sessionId: `sim_${Date.now()}`,
        url: null,
        verifiedPrice,
        verifiedTitle
      });
    }

    const unitAmountPence = Math.round(verifiedPrice * 100);
    let hasConnectedLeader = false;

    // For Direct Charges, verify the leader's connected account has charges_enabled before creating Checkout
    if (leaderStripeAccountId && (type === 'event' || type === 'subscription' || type === 'sponsor_subscription')) {
      try {
        const acct = await stripe.accounts.retrieve(leaderStripeAccountId);
        if (acct && !acct.deleted && acct.charges_enabled) {
          hasConnectedLeader = true;
        } else if (type === 'sponsor_subscription') {
          // Graceful fallback for sponsor subscriptions: collect via platform so sponsors can go live even before leader finishes Connect onboarding
          hasConnectedLeader = false;
          leaderStripeAccountId = null;
        } else {
          return NextResponse.json(
            {
              error:
                'This community’s bank payout account is still completing Stripe verification. The leader must finish onboarding in Dashboard → Finance before accepting online card payments.',
            },
            { status: 400 }
          );
        }
      } catch (acctErr) {
        console.error('Connected account lookup failed:', acctErr);
        if (type === 'sponsor_subscription') {
          hasConnectedLeader = false;
          leaderStripeAccountId = null;
        } else {
          return NextResponse.json(
            {
              error:
                'Could not verify this community’s payout account. Please reconnect in Dashboard → Finance.',
            },
            { status: 400 }
          );
        }
      }
    }

    const getSuccessUrl = () => {
      if (type === 'leader_pro') {
        return `${baseUrl}/dashboard?community=${communityId}&tab=overview&shield=success&session_id={CHECKOUT_SESSION_ID}`;
      }
      if (type === 'sponsor_subscription') {
        return `${baseUrl}/partner?mode=tracking&sponsor_checkout=success&proposal=${encodeURIComponent(proposalId || '')}&session_id={CHECKOUT_SESSION_ID}`;
      }
      if (type === 'subscription') {
        return `${baseUrl}/community/${communityId}?checkout=success&session_id={CHECKOUT_SESSION_ID}`;
      }
      return `${baseUrl}/events/${eventId}?checkout=success&session_id={CHECKOUT_SESSION_ID}`;
    };

    const getCancelUrl = () => {
      if (type === 'leader_pro') {
        return `${baseUrl}/dashboard?community=${communityId}&tab=overview&shield=cancelled`;
      }
      if (type === 'sponsor_subscription') {
        return `${baseUrl}/partner?mode=tracking&sponsor_checkout=cancelled`;
      }
      if (type === 'subscription') {
        return `${baseUrl}/community/${communityId}?checkout=cancelled`;
      }
      return `${baseUrl}/events/${eventId}?checkout=cancelled`;
    };

    const sessionMetadata = {
      type,
      eventId: eventId || '',
      proposalId: proposalId || '',
      userId,
      communityId: communityId || '',
      referredBy: safeReferredBy,
      quantity: String(ticketQuantity),
      guestName: String(guestName || '').slice(0, 100),
      guestEmail: String(guestEmail || '').slice(0, 120),
    };

    const useEmbedded = Boolean(embedded !== false && hasPublishableKey);
    const successUrlTemplate = getSuccessUrl();

    const sessionConfig = {
      line_items: [
        {
          price_data: {
            currency: 'gbp',
            product_data: {
              name: isSubscription ? verifiedTitle : `Ticket: ${verifiedTitle}`,
              description: type === 'leader_pro'
                ? '£5M Organiser Legal Protection, Council Safety Packs, Digital Waivers, Verified Trust Shield & 2% Reduced Ticket Fees'
                : type === 'sponsor_subscription'
                  ? (feePercent === 0
                      ? 'Commercial town-wide platform placement on More Community (cancel anytime)'
                      : 'Commercial local club sponsorship & brand placement — 80% to club, 20% platform service fee (cancel anytime)')
                  : (isSubscription ? 'Monthly community membership' : (ticketQuantity === 2 ? 'Community event ticket (You + 1 Guest)' : 'Community event ticket')),
            },
            unit_amount: unitAmountPence,
            ...(isSubscription ? { recurring: { interval: recurringInterval } } : {}),
          },
          quantity: ticketQuantity,
        },
      ],
      mode: isSubscription ? 'subscription' : 'payment',
      ...(process.env.STRIPE_AUTOMATIC_TAX === 'true' ? {
        automatic_tax: { enabled: true },
        tax_id_collection: { enabled: true },
      } : {}),
      ...(!isSubscription ? { invoice_creation: { enabled: true } } : {}),
      ...(useEmbedded
        ? {
            ui_mode: 'embedded',
            return_url: successUrlTemplate,
            redirect_on_completion: 'if_required',
          }
        : {
            success_url: successUrlTemplate,
            cancel_url: getCancelUrl(),
          }),
      client_reference_id: `${userId}_${communityId || eventId}`,
      metadata: sessionMetadata,
    };

    if (isSubscription) {
      sessionConfig.subscription_data = {
        metadata: sessionMetadata,
        ...(hasConnectedLeader && feePercent > 0 ? {
          application_fee_percent: feePercent,
        } : {})
      };
    } else if (hasConnectedLeader && feePercent > 0) {
      sessionConfig.payment_intent_data = {
        application_fee_amount: Math.round(unitAmountPence * ticketQuantity * (feePercent / 100)),
      };
    }

    const session = hasConnectedLeader
      ? await stripe.checkout.sessions.create(sessionConfig, { stripeAccount: leaderStripeAccountId })
      : await stripe.checkout.sessions.create(sessionConfig);

    if (type === 'sponsor_subscription' && proposalId && session?.id) {
      await supabase
        .from('partner_proposals')
        .update({
          stripe_checkout_session_id: session.id,
          updated_at: new Date().toISOString(),
        })
        .eq('id', proposalId);
    }

    const resolvedReturnUrl = successUrlTemplate.replace('{CHECKOUT_SESSION_ID}', encodeURIComponent(session.id));
    return NextResponse.json({
      sessionId: session.id,
      clientSecret: session.client_secret || null,
      stripeAccount: hasConnectedLeader ? leaderStripeAccountId : null,
      returnUrl: resolvedReturnUrl,
      url: session.url || null,
      embedded: Boolean(useEmbedded && session.client_secret),
      simulated: false,
    });
  } catch (error) {
    console.error('Stripe checkout error:', error);
    return NextResponse.json({ error: error.message || 'Payment initiation failed' }, { status: 500 });
  }
}
