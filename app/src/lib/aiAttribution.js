import { createClient } from '@supabase/supabase-js';

function getServiceDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Non-blocking server-side telemetry for Personal AI referrals & MCP usage.
 * Strictly anonymous aggregates (no PII, no emails, no IP addresses).
 */
export async function logAiDiscoveryEvent({
  eventType,
  toolName = null,
  eventId = null,
  communityId = null,
  townQuery = null,
  source = 'mcp',
}) {
  try {
    if (!eventType) return;
    const db = getServiceDb();
    if (!db) return;
    await db.from('ai_discovery_events').insert({
      event_type: String(eventType).slice(0, 64),
      tool_name: toolName ? String(toolName).slice(0, 64) : null,
      event_id: eventId ? String(eventId).slice(0, 128) : null,
      community_id: communityId ? String(communityId).slice(0, 128) : null,
      town_query: townQuery ? String(townQuery).trim().slice(0, 80) : null,
      source: String(source || 'mcp').slice(0, 40),
    });
  } catch {
    // Telemetry must never disrupt user or AI agent responses
  }
}
