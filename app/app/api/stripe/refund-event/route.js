import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { checkRateLimit } from '../../../../src/lib/rateLimit';
import { isPlatformAdminEmail } from '../../../../src/lib/adminAuth';

const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();
const isLiveStripe = Boolean(
  stripeKey &&
  !stripeKey.includes('mock') &&
  !stripeKey.includes('placeholder')
);

const stripe = isLiveStripe ? new Stripe(stripeKey, { apiVersion: '2023-10-16' }) : null;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';
const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export const maxDuration = 60;

export async function POST(req) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'anon';
    const rateCheck = checkRateLimit(`refund_event_${ip}`, 10, 60000);
    if (!rateCheck.success) {
      return NextResponse.json({ error: 'Too many requests. Please wait a moment.' }, { status: 429 });
    }

    const authHeader = req.headers.get('authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    let authUser = null;
    if (token) {
      try {
        const { data, error } = await supabase.auth.getUser(token);
        if (!error && data?.user) authUser = data.user;
      } catch {
        // Invalid token
      }
    }
    if (!authUser) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { eventId } = await req.json();
    if (!eventId) {
      return NextResponse.json({ error: 'Missing eventId' }, { status: 400 });
    }

    const { data: eventRow, error: eventErr } = await supabase
      .from('events')
      .select('id, title, community_id, ticket_price, status')
      .eq('id', eventId)
      .maybeSingle();

    if (eventErr || !eventRow) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const { data: comm } = await supabase
      .from('communities')
      .select('id, name, leader_id, stripe_account_id')
      .eq('id', eventRow.community_id)
      .maybeSingle();

    // Verify caller is community leader, co-leader, or verified platform admin
    let isAuthorized = Boolean(
      isPlatformAdminEmail(authUser.email) ||
      (comm?.leader_id && comm.leader_id === authUser.id)
    );
    if (!isAuthorized) {
      const { data: membership } = await supabase
        .from('community_memberships')
        .select('role')
        .eq('community_id', eventRow.community_id)
        .eq('user_id', authUser.id)
        .maybeSingle();

      if (membership?.role === 'Leader' || membership?.role === 'Co-Leader') {
        isAuthorized = true;
      }
    }

    if (!isAuthorized) {
      return NextResponse.json(
        { error: 'Only community leaders or platform admins can refund an event.' },
        { status: 403 }
      );
    }

    const { data: paidRsvps, error: rsvpErr } = await supabase
      .from('event_rsvps')
      .select('user_id, payment_status, stripe_session_id')
      .eq('event_id', eventId)
      .eq('payment_status', 'paid');

    if (rsvpErr) {
      console.error('Failed to load paid RSVPs for refund:', rsvpErr);
      return NextResponse.json({ error: 'Could not load paid ticket records.' }, { status: 500 });
    }

    const stripeRows = (paidRsvps || []).filter(
      (r) => typeof r.stripe_session_id === 'string' && r.stripe_session_id.startsWith('cs_')
    );

    const connectedAccountId =
      comm?.stripe_account_id && !comm.stripe_account_id.startsWith('acct_express_demo')
        ? comm.stripe_account_id
        : null;

    let refundedCount = 0;
    let alreadyRefundedCount = 0;
    let totalRefundedPence = 0;
    const failures = [];

    if (!stripe && stripeRows.length > 0) {
      return NextResponse.json(
        { error: 'Stripe is not configured; paid tickets could not be refunded.' },
        { status: 503 }
      );
    }

    if (stripe && stripeRows.length > 0) {
      for (const row of stripeRows) {
        try {
          let session = null;
          let onConnectedAccount = false;

          if (connectedAccountId) {
            try {
              session = await stripe.checkout.sessions.retrieve(row.stripe_session_id, {
                stripeAccount: connectedAccountId,
              });
              onConnectedAccount = true;
            } catch {
              // Fall back to platform account in case ticket was created before Direct Charges
              session = await stripe.checkout.sessions.retrieve(row.stripe_session_id);
              onConnectedAccount = false;
            }
          } else {
            session = await stripe.checkout.sessions.retrieve(row.stripe_session_id);
          }

          const paymentIntentId =
            typeof session?.payment_intent === 'string'
              ? session.payment_intent
              : session?.payment_intent?.id;

          if (!paymentIntentId) {
            failures.push({ userId: row.user_id, reason: 'No payment intent found' });
            continue;
          }

          try {
            const refundParams = {
              payment_intent: paymentIntentId,
              reason: 'requested_by_customer',
              ...(onConnectedAccount ? { refund_application_fee: true } : {}),
            };
            const idempotencyKey = `refund_${eventId}_${row.stripe_session_id}`;
            const refund = onConnectedAccount
              ? await stripe.refunds.create(refundParams, { stripeAccount: connectedAccountId, idempotencyKey })
              : await stripe.refunds.create(refundParams, { idempotencyKey });

            // If this ticket used 3-way Separate Charges & Transfers (child chapter + founding parent royalty),
            // reverse all associated transfers so neither chapter nor founding HQ retains funds from a refunded ticket.
            if (!onConnectedAccount && session?.metadata?.splitMode === 'separate_charges_transfers') {
              const transferGroup = session.metadata?.transferGroup || `mc_split_${row.stripe_session_id}`;
              try {
                const transfersList = await stripe.transfers.list({ transfer_group: transferGroup, limit: 10 });
                for (const tr of transfersList.data || []) {
                  if (tr?.id && !tr.reversed) {
                    await stripe.transfers.createReversal(
                      tr.id,
                      {},
                      { idempotencyKey: `rev_${eventId}_${tr.id}` }
                    );
                  }
                }
              } catch (revErr) {
                console.error(`Transfer reversal failed for group ${transferGroup}:`, revErr);
              }
            }

            refundedCount += 1;
            totalRefundedPence += Number(refund?.amount || session?.amount_total || 0);
          } catch (refundErr) {
            if (refundErr?.code === 'charge_already_refunded') {
              alreadyRefundedCount += 1;
            } else {
              throw refundErr;
            }
          }

          await supabase
            .from('event_rsvps')
            .update({ payment_status: 'refunded' })
            .eq('event_id', eventId)
            .eq('user_id', row.user_id);
        } catch (err) {
          console.error(`Refund failed for session ${row.stripe_session_id}:`, err);
          failures.push({
            userId: row.user_id,
            reason: err?.message || 'Stripe refund failed',
          });
        }
      }
    }

    // Cancel the event itself
    await supabase.from('events').update({ status: 'cancelled' }).eq('id', eventId);

    return NextResponse.json({
      success: true,
      refundedCount,
      alreadyRefundedCount,
      failedCount: failures.length,
      totalRefundedPence,
      failures,
    });
  } catch (error) {
    console.error('Refund event error:', error);
    return NextResponse.json(
      { error: error?.message || 'Could not process event refunds.' },
      { status: 500 }
    );
  }
}
