import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { checkPersistentRateLimit } from '../../../../src/lib/rateLimit';
import { isPlatformAdminEmail } from '../../../../src/lib/adminAuth';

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

function extractChapterRoyaltyConfig(commRow) {
  if (!commRow) return { parentId: null, royaltyPct: 0 };
  const rawTags = Array.isArray(commRow.tags) ? commRow.tags : [];
  const rawLinks = Array.isArray(commRow.external_links) ? commRow.external_links : [];
  const linkObj = rawLinks.find((item) => item && item.__type === 'community_settings') || {};
  const cfgTag = rawTags.find((t) => typeof t === 'string' && t.startsWith('__cfg:'));
  const tagObj = {};
  if (cfgTag) {
    cfgTag.replace('__cfg:', '').split(',').forEach((pair) => {
      const [k, v] = pair.split('=');
      if (k === 'parent') tagObj.parent_community_id = v || null;
      if (k === 'royalty') tagObj.chapter_royalty = Number(v);
    });
  }
  const merged = { ...linkObj, ...tagObj };
  const parentId = merged.parent_community_id || null;
  const rawRoyalty = merged.chapter_royalty !== undefined ? Number(merged.chapter_royalty) : 0;
  const royaltyPct = parentId && Number.isFinite(rawRoyalty) ? Math.min(25, Math.max(0, Math.round(rawRoyalty))) : 0;
  return { parentId, royaltyPct };
}

export async function POST(req) {
  try {
    // 1. Rate limiting guard
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'anon';
    const rateCheck = await checkPersistentRateLimit(`checkout_${ip}`, 25, 60000);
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
      donationAmount: incomingDonationAmount = 0,
      tipAmount: incomingTipAmount = 0,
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
      ((type === 'subscription' || type === 'leader_pro' || type === 'club_donation') && !incomingCommunityId) ||
      (type === 'sponsor_subscription' && !proposalId)
    ) {
      return NextResponse.json({ error: 'Missing required parameters' }, { status: 400 });
    }

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app';
    let verifiedPrice = 0;
    let verifiedTipPence = 0;
    let verifiedTitle = '';
    let communityId = incomingCommunityId || '';
    let leaderStripeAccountId = null;
    let parentStripeAccountId = null;
    let parentRoyaltyPct = 0;
    let isSubscription = false;
    let recurringInterval = 'month';
    let feePercent = 5; // Default 5% standard platform fee

    // 2. Fetch and strictly verify price from database
    if (type === 'leader_pro') {
      return NextResponse.json(
        {
          error:
            'Club safety packs and independent PLI tracking are now 100% free inside your Club Safety & Insurance Vault. More Community is not FCA-regulated and does not sell insurance.',
        },
        { status: 410 }
      );
    } else if (type === 'subscription') {
      const { data: commData, error: commErr } = await supabase
        .from('communities')
        .select('id, name, subscription_price, stripe_account_id, is_banned, is_private, visibility, require_approval, leader_id')
        .eq('id', communityId)
        .maybeSingle();

      if (commErr || !commData) {
        return NextResponse.json({ error: 'Community not found' }, { status: 404 });
      }
      if (commData.is_banned) {
        return NextResponse.json({ error: 'This community is currently unavailable' }, { status: 403 });
      }

      const isRestrictedClub = Boolean(
        commData.is_private ||
          commData.visibility === 'private' ||
          commData.visibility === 'invite-only' ||
          commData.require_approval
      );
      if (isRestrictedClub && commData.leader_id !== userId && !isPlatformAdminEmail(authUser.email)) {
        const { data: existingMem } = await supabase
          .from('community_memberships')
          .select('role')
          .eq('community_id', communityId)
          .eq('user_id', userId)
          .maybeSingle();
        if (!existingMem || String(existingMem.role || '').toLowerCase() === 'pending') {
          return NextResponse.json(
            { error: 'Please request and receive leader approval to join this community before starting a paid membership.' },
            { status: 403 }
          );
        }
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

      // Flat 5% platform fee on paid memberships (£0 added for members)
      feePercent = 5;
    } else if (type === 'club_donation') {
      // Stage 1 Native Club Donation: 0% platform fee taken from the club's donation + optional donor tip to More
      const { data: commData, error: commErr } = await supabase
        .from('communities')
        .select('id, name, stripe_account_id')
        .eq('id', communityId)
        .maybeSingle();

      if (commErr || !commData) {
        return NextResponse.json({ error: 'Community not found' }, { status: 404 });
      }
      if (!commData.stripe_account_id || commData.stripe_account_id.startsWith('acct_express_demo')) {
        return NextResponse.json(
          { error: 'This club has not connected a Stripe payout account yet.' },
          { status: 400 }
        );
      }

      const rawDonation = Number(incomingDonationAmount || 0);
      if (!Number.isFinite(rawDonation) || rawDonation < 2 || rawDonation > 500) {
        return NextResponse.json({ error: 'Please enter a donation between £2 and £500.' }, { status: 400 });
      }
      const rawTip = Number(incomingTipAmount || 0);
      const safeTip = Number.isFinite(rawTip) && rawTip > 0 ? Math.min(100, Math.round(rawTip * 100) / 100) : 0;

      verifiedPrice = Math.round(rawDonation * 100) / 100;
      verifiedTipPence = Math.round(safeTip * 100);
      verifiedTitle = `Support ${commData.name}`;
      leaderStripeAccountId = commData.stripe_account_id;
      isSubscription = false;
      feePercent = 0; // 0% platform fee on club donations — ONLY the donor's optional tip routes to More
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
      const isNetworkTier = propRow.tier === 'network_sponsor';
      const isClubHeadlineTier = propRow.tier === 'club_headline';
      verifiedPrice = isNetworkTier
        ? 99.00
        : isTownTier || isClubHeadlineTier
          ? 49.00
          : 15.00;
      verifiedTitle = isTownTier
        ? `Town Spotlight Placement — ${propRow.title}`
        : isNetworkTier
          ? `Multi-Chapter Network Sponsorship — ${propRow.title}`
          : isClubHeadlineTier
            ? `Club Headline Sponsorship — ${propRow.title}`
            : `Local Club Sponsorship — ${propRow.title}`;
      communityId = propRow.community_id || '';
      isSubscription = true;
      recurringInterval = 'month';
      feePercent = isTownTier ? 0 : 20; // Club & Network tiers: 80% straight to club/network fund, 20% More platform fee; Town Spotlight: 100% More platform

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
        .select('id, title, ticket_price, community_id, status, max_capacity, cohost_community_ids, description, require_emergency_contact')
        .eq('id', eventId)
        .maybeSingle();

      if (eventErr || !eventData) {
        return NextResponse.json({ error: 'Event not found' }, { status: 404 });
      }
      if (eventData.status && eventData.status !== 'published') {
        return NextResponse.json({ error: 'Ticket sales are closed for this event' }, { status: 400 });
      }

      if (eventData.description && eventData.description.includes('[Host Approval Required]') && !isPlatformAdminEmail(authUser.email)) {
        const { data: existingRsvp } = await supabase
          .from('event_rsvps')
          .select('status')
          .eq('event_id', eventId)
          .eq('user_id', userId)
          .maybeSingle();
        if (!existingRsvp || (existingRsvp.status !== 'going' && existingRsvp.status !== 'checked_in' && existingRsvp.status !== 'approved')) {
          return NextResponse.json(
            { error: 'This event requires host approval before purchasing a ticket.' },
            { status: 403 }
          );
        }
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

      // Look up community leader's Stripe Connect account, chapter royalty & visibility from database
      if (communityId) {
        const { data: commData } = await supabase
          .from('communities')
          .select('stripe_account_id, is_insured, insurance_tier, visibility, is_private, is_banned, tags, external_links')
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
          // Check if this is a child chapter with an active Founding Network Royalty (0-25%)
          const { parentId, royaltyPct } = extractChapterRoyaltyConfig(commData);
          if (parentId && royaltyPct > 0) {
            const { data: parentComm } = await supabase
              .from('communities')
              .select('stripe_account_id')
              .eq('id', parentId)
              .maybeSingle();
            if (
              parentComm?.stripe_account_id &&
              !parentComm.stripe_account_id.startsWith('acct_express_demo') &&
              parentComm.stripe_account_id !== leaderStripeAccountId
            ) {
              parentStripeAccountId = parentComm.stripe_account_id;
              parentRoyaltyPct = royaltyPct;
            }
          }
          // Flat 5% More platform fee on paid event tickets (£0 added for buyers)
          feePercent = 5;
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
    if (leaderStripeAccountId && (type === 'event' || type === 'subscription' || type === 'sponsor_subscription' || type === 'club_donation')) {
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
      if (type === 'club_donation') {
        return `${baseUrl}/community/${communityId}?donation=success&session_id={CHECKOUT_SESSION_ID}`;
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
      if (type === 'subscription' || type === 'club_donation') {
        return `${baseUrl}/community/${communityId}?checkout=cancelled`;
      }
      return `${baseUrl}/events/${eventId}?checkout=cancelled`;
    };

    // Verify Parent Chapter Connect account when 3-way chapter royalty split applies (> 0%)
    let useThreeWaySplit = false;
    let transferGroup = '';
    if (hasConnectedLeader && type === 'event' && parentStripeAccountId && parentRoyaltyPct > 0) {
      try {
        const pAcct = await stripe.accounts.retrieve(parentStripeAccountId);
        if (pAcct && !pAcct.deleted && pAcct.charges_enabled) {
          useThreeWaySplit = true;
          transferGroup = `mc_split_${eventId}_${Date.now()}`;
        }
      } catch (parentAcctErr) {
        console.warn('Parent Connect account lookup failed; falling back to direct child payout:', parentAcctErr?.message);
      }
    }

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
      ...(useThreeWaySplit
        ? {
            splitMode: 'separate_charges_transfers',
            transferGroup,
            childStripeAccountId: leaderStripeAccountId,
            parentStripeAccountId,
            parentRoyaltyPct: String(parentRoyaltyPct),
            childSharePct: String(95 - parentRoyaltyPct),
          }
        : {}),
    };

    const useEmbedded = Boolean(embedded !== false && hasPublishableKey);
    const successUrlTemplate = getSuccessUrl();

    const sessionConfig = {
      line_items: type === 'club_donation'
        ? [
            {
              price_data: {
                currency: 'gbp',
                product_data: {
                  name: verifiedTitle,
                  description: 'Direct community contribution (0% More platform fee)',
                },
                unit_amount: unitAmountPence,
              },
              quantity: 1,
            },
            ...(verifiedTipPence > 0
              ? [
                  {
                    price_data: {
                      currency: 'gbp',
                      product_data: {
                        name: 'Optional Tip to Keep More Community Free',
                        description: 'Supports platform hosting & tools for grassroots clubs',
                      },
                      unit_amount: verifiedTipPence,
                    },
                    quantity: 1,
                  },
                ]
              : []),
          ]
        : [
            {
              price_data: {
                currency: 'gbp',
                product_data: {
                  name: isSubscription ? verifiedTitle : `Ticket: ${verifiedTitle}`,
                  description: type === 'sponsor_subscription'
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
    } else if (useThreeWaySplit) {
      // 3-way chapter split via Stripe Separate Charges & Transfers (Child + Founding Parent + More 5%)
      sessionConfig.payment_intent_data = {
        transfer_group: transferGroup,
        metadata: sessionMetadata,
      };
    } else if (type === 'club_donation' && hasConnectedLeader && verifiedTipPence > 0) {
      sessionConfig.payment_intent_data = {
        application_fee_amount: verifiedTipPence,
        metadata: sessionMetadata,
      };
    } else if (hasConnectedLeader && feePercent > 0) {
      sessionConfig.payment_intent_data = {
        application_fee_amount: Math.round(unitAmountPence * ticketQuantity * (feePercent / 100)),
      };
    }

    const session = hasConnectedLeader && !useThreeWaySplit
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
      stripeAccount: hasConnectedLeader && !useThreeWaySplit ? leaderStripeAccountId : null,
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
