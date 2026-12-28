import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isPlatformAdminEmail } from '../../../../src/lib/adminAuth';
import { checkRateLimit } from '../../../../src/lib/rateLimit';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';
const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const EMBEDDING_MODEL = 'gemini-embedding-001';
const EMBEDDING_DIM = 768;

async function generateEmbedding(text, taskType = 'RETRIEVAL_QUERY') {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '').trim();
  if (!apiKey || !text?.trim()) return null;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:embedContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: `models/${EMBEDDING_MODEL}`,
        content: { parts: [{ text: String(text).slice(0, 2000) }] },
        taskType,
        outputDimensionality: EMBEDDING_DIM,
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini embedding error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const values = data?.embedding?.values;
  if (!Array.isArray(values) || values.length !== EMBEDDING_DIM) return null;
  return `[${values.join(',')}]`;
}

export async function POST(req) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'anon';
    const rateCheck = checkRateLimit(`semantic_search_${ip}`, 30, 60000);
    if (!rateCheck.success) {
      return NextResponse.json({ matches: [], error: 'Rate limit exceeded' }, { status: 429 });
    }

    const { query, target = 'communities', limit = 12, threshold = 0.48 } = await req.json();
    const cleanQuery = String(query || '').trim();
    if (cleanQuery.length < 3) {
      return NextResponse.json({ matches: [] });
    }

    const queryEmbedding = await generateEmbedding(cleanQuery, 'RETRIEVAL_QUERY');
    if (!queryEmbedding) {
      return NextResponse.json({ matches: [], skipped: 'no_api_key' });
    }

    const rpcName = target === 'events' ? 'match_events' : 'match_communities';
    const { data, error } = await supabase.rpc(rpcName, {
      query_embedding: queryEmbedding,
      match_threshold: Math.min(0.95, Math.max(0.25, Number(threshold) || 0.48)),
      match_count: Math.min(25, Math.max(1, parseInt(limit, 10) || 12)),
    });

    if (error) {
      console.error(`Semantic search RPC ${rpcName} error:`, error);
      return NextResponse.json({ matches: [], error: error.message }, { status: 500 });
    }

    return NextResponse.json({ matches: data || [] });
  } catch (err) {
    console.error('Semantic search error:', err);
    return NextResponse.json({ matches: [], error: err?.message || 'Semantic search failed' }, { status: 500 });
  }
}

// Admin / Cron backfill endpoint: embeds communities & events missing search_embedding
export async function PUT(req) {
  try {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    const cronSecret = process.env.CRON_SECRET;

    let authorized = Boolean(cronSecret && token && token === cronSecret);
    if (!authorized && token) {
      const { data } = await supabase.auth.getUser(token);
      if (data?.user?.email && isPlatformAdminEmail(data.user.email)) {
        authorized = true;
      }
    }

    if (!authorized) {
      return NextResponse.json({ error: 'Admin or cron authorization required' }, { status: 401 });
    }

    const { force = false } = await req.json().catch(() => ({}));

    let commQuery = supabase
      .from('communities')
      .select('id, name, category, tags, description, location_name')
      .limit(100);
    if (!force) commQuery = commQuery.is('search_embedding', null);
    const { data: comms } = await commQuery;

    let embeddedCommunities = 0;
    for (const c of comms || []) {
      const cleanTags = Array.isArray(c.tags)
        ? c.tags.filter((t) => typeof t === 'string' && !t.startsWith('__cfg:'))
        : [];
      const doc = [
        c.name,
        c.category,
        cleanTags.join(', '),
        c.description,
        c.location_name,
      ]
        .filter(Boolean)
        .join(' — ');
      const vec = await generateEmbedding(doc, 'RETRIEVAL_DOCUMENT');
      if (vec) {
        await supabase.from('communities').update({ search_embedding: vec }).eq('id', c.id);
        embeddedCommunities += 1;
      }
    }

    let evQuery = supabase
      .from('events')
      .select('id, title, description, location, community_id')
      .neq('status', 'cancelled')
      .limit(100);
    if (!force) evQuery = evQuery.is('search_embedding', null);
    const { data: evs } = await evQuery;

    let embeddedEvents = 0;
    for (const ev of evs || []) {
      const doc = [ev.title, ev.description, ev.location].filter(Boolean).join(' — ');
      const vec = await generateEmbedding(doc, 'RETRIEVAL_DOCUMENT');
      if (vec) {
        await supabase.from('events').update({ search_embedding: vec }).eq('id', ev.id);
        embeddedEvents += 1;
      }
    }

    return NextResponse.json({
      success: true,
      embeddedCommunities,
      embeddedEvents,
    });
  } catch (err) {
    console.error('Embedding backfill error:', err);
    return NextResponse.json({ error: err?.message || 'Backfill failed' }, { status: 500 });
  }
}

// Fast single-record auto-embed endpoint (called fire-and-forget on create/edit of a community or event)
export async function PATCH(req) {
  try {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    const { data: authData } = await supabase.auth.getUser(token);
    const caller = authData?.user;
    if (!caller?.id) {
      return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
    }

    const rl = checkRateLimit(`semantic_patch_${caller.id}`, 15, 60 * 1000);
    if (!rl.success) {
      return NextResponse.json({ error: 'Too many indexing requests. Please wait a moment.' }, { status: 429 });
    }

    const isAdmin = isPlatformAdminEmail(caller.email);
    const canManageCommunity = async (cid) => {
      if (!cid) return false;
      if (isAdmin) return true;
      const [{ data: cRow }, { data: mRow }] = await Promise.all([
        supabase.from('communities').select('leader_id').eq('id', cid).maybeSingle(),
        supabase
          .from('community_memberships')
          .select('role')
          .eq('community_id', cid)
          .eq('user_id', caller.id)
          .maybeSingle(),
      ]);
      return Boolean(
        cRow?.leader_id === caller.id ||
          mRow?.role === 'Leader' ||
          mRow?.role === 'Co-Leader'
      );
    };

    const { communityId, eventId, eventIds } = await req.json().catch(() => ({}));
    let updated = 0;

    if (communityId) {
      if (!(await canManageCommunity(communityId))) {
        return NextResponse.json({ error: 'Forbidden: Only community leaders can update search embeddings.' }, { status: 403 });
      }
      const { data: c } = await supabase
        .from('communities')
        .select('id, name, category, tags, description, location_name')
        .eq('id', communityId)
        .maybeSingle();
      if (c) {
        const cleanTags = Array.isArray(c.tags)
          ? c.tags.filter((t) => typeof t === 'string' && !t.startsWith('__cfg:'))
          : [];
        const doc = [c.name, c.category, cleanTags.join(', '), c.description, c.location_name]
          .filter(Boolean)
          .join(' — ');
        const vec = await generateEmbedding(doc, 'RETRIEVAL_DOCUMENT');
        if (vec) {
          await supabase.from('communities').update({ search_embedding: vec }).eq('id', c.id);
          updated += 1;
        }
      }
    }

    const idsToEmbed = Array.isArray(eventIds)
      ? eventIds.slice(0, 12)
      : eventId
        ? [eventId]
        : [];
    const managedCache = new Map();
    for (const eid of idsToEmbed) {
      const { data: ev } = await supabase
        .from('events')
        .select('id, title, description, location, community_id')
        .eq('id', eid)
        .maybeSingle();
      if (ev) {
        let allowed = isAdmin;
        if (!allowed && ev.community_id) {
          if (!managedCache.has(ev.community_id)) {
            managedCache.set(ev.community_id, await canManageCommunity(ev.community_id));
          }
          allowed = managedCache.get(ev.community_id);
        }
        if (!allowed) continue;
        const doc = [ev.title, ev.description, ev.location].filter(Boolean).join(' — ');
        const vec = await generateEmbedding(doc, 'RETRIEVAL_DOCUMENT');
        if (vec) {
          await supabase.from('events').update({ search_embedding: vec }).eq('id', ev.id);
          updated += 1;
        }
      }
    }

    return NextResponse.json({ success: true, updated });
  } catch (err) {
    console.error('Auto-embed error:', err);
    return NextResponse.json({ error: err?.message || 'Auto-embed failed' }, { status: 500 });
  }
}
