import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function renderHtml(title, bodyText) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} | More Community</title>
</head>
<body style="margin:0;min-height:100vh;background:#121212;color:#F4F1EA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;">
  <div style="max-width:440px;width:100%;background:#1B1B1B;border:1px solid rgba(255,255,255,0.12);border-radius:20px;padding:32px 24px;">
    <div style="font-size:0.75rem;font-weight:800;color:#EB5738;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:8px;">More Community</div>
    <h1 style="font-size:1.45rem;margin:0 0 10px;">${title}</h1>
    <p style="color:#A8A29E;font-size:0.92rem;line-height:1.55;margin:0 0 22px;">${bodyText}</p>
    <a href="/settings" style="display:inline-block;padding:11px 22px;border-radius:999px;background:#EB5738;color:#FFFFFF;font-weight:700;text-decoration:none;font-size:0.9rem;">Manage Preferences</a>
  </div>
</body>
</html>`;
}

async function processUnsubscribe(token) {
  const clean = String(token || '').trim();
  if (!/^[a-f0-9]{32,128}$/i.test(clean)) {
    return { ok: false, status: 400 };
  }
  if (!serviceRoleKey) {
    return { ok: false, status: 503 };
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data, error } = await admin
    .from('user_email_preferences')
    .update({
      weekly_digest_opt_in: false,
      updated_at: new Date().toISOString(),
    })
    .eq('unsubscribe_token', clean)
    .select('user_id')
    .maybeSingle();

  if (error || !data) {
    return { ok: false, status: 404 };
  }
  return { ok: true, status: 200 };
}

export async function GET(req) {
  const url = new URL(req.url);
  const token = url.searchParams.get('token');
  const result = await processUnsubscribe(token);

  if (!result.ok) {
    return new NextResponse(
      renderHtml(
        'Invalid or Expired Link',
        'We could not match that unsubscribe link. You can update your email preferences directly in Settings.'
      ),
      { status: result.status, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }

  return new NextResponse(
    renderHtml(
      "You're Unsubscribed",
      'You will no longer receive the Weekly Local Digest email. You can turn it back on anytime in Settings.'
    ),
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

// Supports RFC 8058 One-Click Unsubscribe POST from Gmail / Apple Mail
export async function POST(req) {
  const url = new URL(req.url);
  const token = url.searchParams.get('token');
  const result = await processUnsubscribe(token);
  return NextResponse.json({ ok: result.ok }, { status: result.status });
}
