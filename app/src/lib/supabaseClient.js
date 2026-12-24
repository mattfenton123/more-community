import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';

if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
  console.error('⚠️ WARNING: Using fallback hardcoded Supabase keys.');
}

const nativeWebSocket =
  typeof WebSocket !== 'undefined'
    ? WebSocket
    : typeof globalThis !== 'undefined' && typeof globalThis.WebSocket !== 'undefined'
      ? globalThis.WebSocket
      : null;

/**
 * Fallback WebSocket transport for stripped crawler / headless runtimes (e.g. Bravebot)
 * where global WebSocket is omitted, preventing Supabase RealtimeClient initialization
 * from crashing the entire app module.
 */
class NoopWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  constructor() {
    this.readyState = 3;
    this.binaryType = 'blob';
    this.timeout = 0;
    this.onopen = null;
    this.onerror = null;
    this.onmessage = null;
    this.onclose = null;
  }
  send() {}
  close() {}
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    flowType: 'pkce',
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  },
  ...(nativeWebSocket ? {} : { realtime: { transport: NoopWebSocket } }),
});
