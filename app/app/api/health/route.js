import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';

export async function GET() {
  const startedAt = Date.now();
  let dbOk = false;

  try {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error } = await Promise.race([
      client.from('communities').select('id').limit(1),
      new Promise((_, reject) => setTimeout(() => reject(new Error('DB ping timeout')), 3000)),
    ]);
    dbOk = !error;
  } catch {
    dbOk = false;
  }

  const dbLatencyMs = Date.now() - startedAt;
  const payload = {
    status: dbOk ? 'ok' : 'degraded',
    db: dbOk ? 'ok' : 'error',
    dbLatencyMs,
    timestamp: new Date().toISOString(),
  };

  return NextResponse.json(payload, {
    status: dbOk ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
