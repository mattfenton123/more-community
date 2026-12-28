import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { logServerError } from '../../../../src/lib/monitoring';
import { sendTicketConfirmationEmail } from '../../../../src/lib/emailService';
import { getCommunityPrimarySponsor } from '../../../../src/lib/sponsorEmailLookup';
import {
  activateSponsorProposal,
  deactivateSponsorSubscription,
} from '../../../../src/lib/sponsorActivation';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_mock', {
  apiVersion: '2023-10-16',
});

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const fallbackKey = process.env.NODE_ENV === 'production'
  ? ''
  : (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '');

const supabaseAdmin = serviceRoleKey || fallbackKey
  ? createClient(supabaseUrl, serviceRoleKey || fallbackKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  : null;

export async function POST(req) {
  let claimedEventId = null;
  try {
    if (!supabaseAdmin) {
      console.error('Stripe webhook misconfigured: SUPABASE_SERVICE_ROLE_KEY is missing in production');
      return NextResponse.json({ error: 'Server storage misconfigured' }, { status: 500 });
    }

    const body = await req.text();
    const sig = req.headers.get('stripe-signature');
    const platformSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
    const connectSecret = (process.env.STRIPE_CONNECT_WEBHOOK_SECRET || '').trim();

    let event = null;
    let verifiedSource = null; // 'platform' | 'connect' | 'dev_unsigned'

    try {
      if ((platformSecret || connectSecret) && sig) {
        if (platformSecret) {
          try {
            event = stripe.webhooks.constructEvent(body, sig, platformSecret);
            verifiedSource = 'platform';
          } catch {
            // Try Connect secret next
          }
        }
        if (!event && connectSecret) {
          event = stripe.webhooks.constructEvent(body, sig, connectSecret);
          verifiedSource = 'connect';
        }
        if (!event) {
          throw new Error('Signature verification failed for configured Stripe webhook secrets');
        }
      } else if (process.env.NODE_ENV === 'production') {
        if (!platformSecret && !connectSecret) {
          return NextResponse.json({ error: 'Missing STRIPE_WEBHOOK_SECRET in production' }, { status: 500 });
        }
        return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 });
      } else {
        event = JSON.parse(body);
        verifiedSource = event?.account ? 'connect' : 'platform';
      }
    } catch (err) {
      console.error(`Webhook Signature Error: ${err.message}`);
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
    }

    const isConnectEvent = Boolean(event?.account) || verifiedSource === 'connect';

    // Ensure event.account matches verified secret source
    if (verifiedSource === 'platform' && event?.account) {
      return NextResponse.json({ error: 'Connect event received on platform endpoint' }, { status: 400 });
    }
    if (verifiedSource === 'connect' && !event?.account) {
      return NextResponse.json({ error: 'Platform event received on connect endpoint' }, { status: 400 });
    }

    // Idempotency guard: claim event.id before processing so retries don't double-apply
    if (event?.id) {
      const { error: idempErr } = await supabaseAdmin
        .from('stripe_webhook_events')
        .insert({
          event_id: event.id,
          event_type: event.type || null,
          account_id: event.account || null,
        });
      if (idempErr) {
        if (idempErr.code === '23505') {
          return NextResponse.json({ received: true, duplicate: true });
        }
        console.warn('Webhook idempotency table check warning:', idempErr.message);
      } else {
        claimedEventId = event.id;
      }
    }

    // Helper: verify a Connect webhook's account owns the target community
    const verifyConnectOwnsCommunity = async (communityId) => {
      if (!isConnectEvent) return true;
      if (!communityId || !event.account) return false;
      const { data: comm } = await supabaseAdmin
        .from('communities')
        .select('stripe_account_id')
        .eq('id', communityId)
        .maybeSingle();
      return Boolean(comm?.stripe_account_id && comm.stripe_account_id === event.account);
    };

    // 1. Checkout Session Completed (and delayed async payment settled)
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object;

      // Security check: Only fulfill if payment has actually settled as 'paid'
      if (session.payment_status !== 'paid') {
        return NextResponse.json({ received: true });
      }

      const { type, eventId, proposalId, userId, communityId, referredBy, guestName, guestEmail } = session.metadata || {};

      if (type === 'sponsor_subscription' && proposalId) {
        if (isConnectEvent && communityId) {
          const ownsComm = await verifyConnectOwnsCommunity(communityId);
          if (!ownsComm) {
            console.warn(`Blocked Connect account ${event.account} mismatch for sponsor proposal ${proposalId}`);
            return NextResponse.json({ error: 'Account/community mismatch' }, { status: 403 });
          }
        }
        const subscriptionId = typeof session.subscription === 'string'
          ? session.subscription
          : session.subscription?.id || null;
        await activateSponsorProposal({
          supabaseAdmin,
          proposalId,
          stripeSessionId: session.id,
          stripeSubscriptionId: subscriptionId,
        });
      } else if (type === 'leader_pro' && communityId) {
        // Leader Pro upgrades MUST come from the platform Stripe account, never a Connect account
        if (isConnectEvent) {
          console.warn(`Blocked Connect account ${event.account} attempting leader_pro upgrade for ${communityId}`);
          return NextResponse.json({ error: 'Forbidden event origin' }, { status: 403 });
        }
        const policyNo = `MC-SAFE-2026-${communityId.slice(0, 6).toUpperCase()}`;
        const { error } = await supabaseAdmin.from('communities').update({
          is_insured: true,
          insurance_tier: 'pro',
          insurance_policy_number: policyNo,
          insurance_expires_at: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        }).eq('id', communityId);

        if (error) throw new Error(`Failed to activate Leader Pro: ${error.message}`);
      } else if (type === 'subscription' && communityId && userId) {
        const ownsComm = await verifyConnectOwnsCommunity(communityId);
        if (!ownsComm) {
          console.warn(`Blocked Connect account ${event.account} mismatch for subscription on ${communityId}`);
          return NextResponse.json({ error: 'Account/community mismatch' }, { status: 403 });
        }
        // Preserve Leader / Co-Leader / Admin roles so leaders subscribing to their own club are never demoted
        const { data: existingMem } = await supabaseAdmin
          .from('community_memberships')
          .select('role')
          .eq('community_id', communityId)
          .eq('user_id', userId)
          .maybeSingle();
        const preservedRole =
          existingMem?.role && ['Leader', 'Co-Leader', 'Admin', 'co-founder'].includes(existingMem.role)
            ? existingMem.role
            : 'Member';
        const { error } = await supabaseAdmin.from('community_memberships').upsert([{
          community_id: communityId,
          user_id: userId,
          role: preservedRole,
        }], { onConflict: 'community_id,user_id' });

        if (error) throw new Error(`Failed to activate membership subscription: ${error.message}`);
      } else if (eventId && userId) {
        const { data: evRow } = await supabaseAdmin
          .from('events')
          .select('id, title, date, time, location, community_id, ticket_price, communities(id, name, image)')
          .eq('id', eventId)
          .maybeSingle();

        if (!evRow) {
          return NextResponse.json({ received: true, skipped: 'event_not_found' });
        }

        const ownsEventComm = await verifyConnectOwnsCommunity(evRow.community_id);
        if (!ownsEventComm) {
          console.warn(`Blocked Connect account ${event.account} mismatch for event ${eventId}`);
          return NextResponse.json({ error: 'Account/event mismatch' }, { status: 403 });
        }

        const rsvpPayload = {
          event_id: eventId,
          user_id: userId,
          status: 'going',
          ticket_type: 'paid',
          payment_status: 'paid',
          stripe_session_id: session.id,
        };
        if (referredBy && referredBy !== userId) rsvpPayload.referred_by = referredBy;
        if (guestName) rsvpPayload.guest_name = guestName;

        const { error } = await supabaseAdmin.from('event_rsvps').upsert([rsvpPayload], { onConflict: 'event_id,user_id' });
        if (error) throw new Error(`Failed to save paid event RSVP: ${error.message}`);

        // Send paid ticket confirmation email (buyer + optional +1 guest)
        try {
          const [{ data: buyerRow }, { data: rpcEmail }] = await Promise.all([
            supabaseAdmin.from('users').select('name').eq('id', userId).maybeSingle(),
            supabaseAdmin.rpc('get_user_email_by_id', { p_user_id: userId }),
          ]);
          const buyerEmail = (
            (typeof rpcEmail === 'string' ? rpcEmail : '') ||
            session.customer_details?.email ||
            ''
          ).trim();
          const primarySponsor = evRow.community_id
            ? await getCommunityPrimarySponsor(supabaseAdmin, evRow.community_id).catch(() => null)
            : null;
          const plusOneObj = guestName || guestEmail ? { name: guestName || 'Guest', email: guestEmail || '' } : null;
          if (buyerEmail && buyerEmail.includes('@')) {
            await sendTicketConfirmationEmail({
              to: buyerEmail,
              name: buyerRow?.name || session.customer_details?.name || 'Member',
              event: evRow,
              community: evRow.communities || null,
              isGuest: false,
              plusOne: plusOneObj,
              sponsor: primarySponsor,
            });
          }
          if (guestEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail) && guestEmail.toLowerCase() !== buyerEmail.toLowerCase()) {
            await sendTicketConfirmationEmail({
              to: guestEmail.trim(),
              name: guestName || 'Guest',
              event: evRow,
              community: evRow.communities || null,
              isGuest: true,
              sponsor: primarySponsor,
            });
          }
        } catch (emailErr) {
          console.warn('Paid ticket confirmation email warning:', emailErr?.message || emailErr);
        }

        // Execute automated 3-way chapter split payouts (Child Chapter + Founding Parent Royalty) via Stripe Transfers
        const meta = session.metadata || {};
        if (
          !isConnectEvent &&
          meta.splitMode === 'separate_charges_transfers' &&
          meta.childStripeAccountId &&
          meta.parentStripeAccountId &&
          session.payment_intent
        ) {
          try {
            const piId = typeof session.payment_intent === 'string'
              ? session.payment_intent
              : session.payment_intent.id;
            const pi = await stripe.paymentIntents.retrieve(piId, { expand: ['latest_charge'] });
            const chargeId = typeof pi.latest_charge === 'string' ? pi.latest_charge : pi.latest_charge?.id;
            const grossPence = Number(pi.amount_received || session.amount_total || 0);
            const parentPct = Math.min(25, Math.max(0, Number(meta.parentRoyaltyPct || 0)));
            const childPct = Math.max(0, Math.min(95, Number(meta.childSharePct || (95 - parentPct))));

            if (chargeId && grossPence > 0) {
              const parentPence = Math.round(grossPence * (parentPct / 100));
              const childPence = Math.round(grossPence * (childPct / 100));
              const group = meta.transferGroup || `mc_split_${session.id}`;

              if (childPence > 0) {
                await stripe.transfers.create(
                  {
                    amount: childPence,
                    currency: 'gbp',
                    destination: meta.childStripeAccountId,
                    source_transaction: chargeId,
                    transfer_group: group,
                    metadata: { eventId, communityId: evRow.community_id, role: 'child_chapter' },
                  },
                  { idempotencyKey: `split_child_${session.id}` }
                );
              }
              if (parentPence > 0) {
                await stripe.transfers.create(
                  {
                    amount: parentPence,
                    currency: 'gbp',
                    destination: meta.parentStripeAccountId,
                    source_transaction: chargeId,
                    transfer_group: group,
                    metadata: { eventId, communityId: evRow.community_id, role: 'founding_parent_royalty', royaltyPct: String(parentPct) },
                  },
                  { idempotencyKey: `split_parent_${session.id}` }
                );
              }
            }
          } catch (splitErr) {
            console.error('Chapter 3-way Stripe split transfer error:', splitErr);
            await logServerError({
              source: 'api',
              route: '/api/stripe/webhook',
              message: splitErr?.message || 'Chapter 3-way split transfer failed',
              meta: { step: 'chapter_split_transfer', sessionId: session.id, eventId },
            });
          }
        }
      }
    }

    // 2. Subscription Cancelled / Ended
    if (event.type === 'customer.subscription.deleted') {
      const subscription = event.data.object;
      const { type, proposalId, communityId, userId } = subscription.metadata || {};

      if (type === 'sponsor_subscription' && (proposalId || subscription.id)) {
        if (isConnectEvent && communityId) {
          const ownsComm = await verifyConnectOwnsCommunity(communityId);
          if (!ownsComm) {
            return NextResponse.json({ error: 'Account/community mismatch' }, { status: 403 });
          }
        }
        await deactivateSponsorSubscription({
          supabaseAdmin,
          proposalId: proposalId || null,
          stripeSubscriptionId: subscription.id || null,
        });
      } else if (type === 'leader_pro' && communityId) {
        if (isConnectEvent) {
          return NextResponse.json({ error: 'Forbidden event origin' }, { status: 403 });
        }
        const { error } = await supabaseAdmin.from('communities').update({
          is_insured: false,
          insurance_tier: 'free',
        }).eq('id', communityId);
        if (error) throw new Error(`Failed to deactivate Leader Pro: ${error.message}`);
      } else if (type === 'subscription' && communityId && userId) {
        const ownsComm = await verifyConnectOwnsCommunity(communityId);
        if (!ownsComm) {
          return NextResponse.json({ error: 'Account/community mismatch' }, { status: 403 });
        }
        // Only remove standard Member rows — never strip a Leader or Co-Leader on subscription cancel
        const { error } = await supabaseAdmin
          .from('community_memberships')
          .delete()
          .match({ community_id: communityId, user_id: userId })
          .eq('role', 'Member');
        if (error) throw new Error(`Failed to remove cancelled subscription membership: ${error.message}`);
      }
    }

    // 3. Connect Account Updated
    if (event.type === 'account.updated') {
      const account = event.data.object;
      const communityId = account.metadata?.communityId;
      if (isConnectEvent && communityId && account.id === event.account && account.details_submitted && account.charges_enabled) {
        const { data: commRow } = await supabaseAdmin
          .from('communities')
          .select('stripe_account_id')
          .eq('id', communityId)
          .maybeSingle();
        if (commRow && (!commRow.stripe_account_id || commRow.stripe_account_id === account.id || commRow.stripe_account_id.startsWith('acct_express_demo'))) {
          const { error } = await supabaseAdmin.from('communities').update({
            stripe_account_id: account.id,
          }).eq('id', communityId);
          if (error) throw new Error(`Failed to update Connect account: ${error.message}`);
        }
      }
    }

    // 4. Charge Refunded (syncs refunds issued from Stripe Dashboard back to event_rsvps)
    if (event.type === 'charge.refunded') {
      const charge = event.data.object;
      const paymentIntentId = typeof charge?.payment_intent === 'string'
        ? charge.payment_intent
        : charge?.payment_intent?.id;
      if (paymentIntentId) {
        try {
          const listOpts = isConnectEvent && event.account ? { stripeAccount: event.account } : undefined;
          const sessions = await stripe.checkout.sessions.list({ payment_intent: paymentIntentId, limit: 3 }, listOpts);
          for (const sess of sessions?.data || []) {
            if (!sess?.id) continue;
            const { data: rsvpRow } = await supabaseAdmin
              .from('event_rsvps')
              .select('event_id, user_id')
              .eq('stripe_session_id', sess.id)
              .maybeSingle();
            if (!rsvpRow) continue;
            if (isConnectEvent) {
              const { data: evRow } = await supabaseAdmin
                .from('events')
                .select('community_id')
                .eq('id', rsvpRow.event_id)
                .maybeSingle();
              const ownsEventComm = await verifyConnectOwnsCommunity(evRow?.community_id);
              if (!ownsEventComm) continue;
            }
            const isFullRefund = Number(charge.amount_refunded || 0) >= Number(charge.amount || 0);
            const { error: refundUpdateErr } = await supabaseAdmin
              .from('event_rsvps')
              .update({
                payment_status: 'refunded',
                ...(isFullRefund ? { status: 'declined' } : {}),
              })
              .eq('stripe_session_id', sess.id);
            if (refundUpdateErr) {
              throw new Error(`Failed to sync refunded RSVP: ${refundUpdateErr.message}`);
            }
          }
        } catch (refundSyncErr) {
          console.error('charge.refunded sync error:', refundSyncErr);
          throw refundSyncErr;
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error('Webhook handler error:', err);
    await logServerError({
      source: 'stripe_webhook',
      severity: 'fatal',
      route: '/api/stripe/webhook',
      message: err?.message || 'Stripe webhook processing failed',
      stack: err?.stack || '',
      meta: claimedEventId ? { stripeEventId: claimedEventId } : {},
    });
    // Release claimed idempotency ID on failure so Stripe retries cleanly
    if (claimedEventId && supabaseAdmin) {
      try {
        await supabaseAdmin.from('stripe_webhook_events').delete().eq('event_id', claimedEventId);
      } catch {}
    }
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
