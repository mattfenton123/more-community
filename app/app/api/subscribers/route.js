import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendTownAlertConfirmationEmail } from '../../../src/lib/emailService';
import { getDefaultAvatar } from '../../../src/lib/avatar';
import { findExistingUserByEmail } from '../../../src/lib/guestDedupe';
import { checkRateLimit } from '../../../src/lib/rateLimit';

function isValidServiceRoleKey(key, url) {
  if (!key) return false;
  if (key.startsWith('sb_secret_')) return true;
  try {
    const parts = key.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
    if (payload.ref) {
      const urlHost = new URL(url).hostname;
      if (!urlHost.includes(payload.ref)) return false;
    }
    return payload.role === 'service_role';
  } catch {
    return false;
  }
}

function getDbClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';
  const rawService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const hasServiceRole = isValidServiceRoleKey(rawService, url);
  const key = hasServiceRole ? rawService : anonKey;
  return {
    db: createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } }),
    hasServiceRole,
  };
}

export async function POST(request) {
  try {
    const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
      || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
      || request.headers.get('x-real-ip')
      || 'anon';
    const rate = checkRateLimit(`subscribers_${ip}`, 10, 60000);
    if (!rate.success) {
      return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    const { email, name, source = 'newsletter', town = '' } = body || {};

    const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'Valid email required' }, { status: 400 });
    }

    const cleanTown = String(town || '').trim().slice(0, 100);
    const cleanSource = String(source || 'newsletter').trim().slice(0, 64);
    const subscriberName = String(name || cleanEmail.split('@')[0]).trim().slice(0, 100);
    const { db, hasServiceRole } = getDbClient();

    // Prevent duplicate user/subscriber records for the same email
    const existingMatch = await findExistingUserByEmail(db, cleanEmail, hasServiceRole);
    if (!existingMatch) {
      const subId = `sub_${crypto.randomUUID()}`;
      const subscriberMeta = {
        source: cleanSource,
        town: cleanTown || 'general',
        opt_in: true,
      };

      const { error: userErr } = await db.from('users').insert({
        id: subId,
        name: subscriberName,
        role: 'Subscriber',
        bio: '',
        joined: `Joined ${new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}`,
        avatar: getDefaultAvatar(subscriberName),
        interests: [`__profile_meta:${JSON.stringify(subscriberMeta)}`],
        location: cleanTown || ''
      });

      if (userErr) {
        console.error('[Subscribers] Error creating subscriber:', userErr.message);
      } else if (hasServiceRole) {
        const { error: idxErr } = await db.rpc('register_guest_email', {
          p_user_id: subId,
          p_email: cleanEmail,
        });
        if (idxErr) {
          console.warn('[Subscribers] Email index registration warning:', idxErr.message);
        }
      }
    }

    // Only email genuinely new subscribers (with per-email cooldown) to prevent inbox bombing
    if (cleanTown && !existingMatch) {
      const emailHash = createHash('sha256').update(cleanEmail).digest('hex').slice(0, 16);
      const emailRl = checkRateLimit(`subscribers_mail_${emailHash}`, 1, 15 * 60_000);
      if (emailRl.success) {
        try {
          await sendTownAlertConfirmationEmail({
            to: cleanEmail,
            name: subscriberName,
            town: cleanTown
          });
        } catch (emailErr) {
          console.error('[Subscribers] Confirmation email error:', emailErr?.message || emailErr);
        }
      }
    }

    return NextResponse.json({ success: true, email: cleanEmail, town: cleanTown });
  } catch (err) {
    console.error('[Subscribers] Server error:', err?.message || err);
    return NextResponse.json({ error: 'Could not complete subscription. Please try again.' }, { status: 500 });
  }
}
