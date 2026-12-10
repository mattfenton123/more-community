import { NextResponse } from 'next/server';
import { loadPublicDiscoveryData } from '../../../src/lib/publicDiscovery';
import { getLocationSearchRank } from '../../../src/lib/location';
import { createAiRsvpToken } from '../../../src/lib/aiRsvpToken';
import { logAiDiscoveryEvent } from '../../../src/lib/aiAttribution';
import { checkRateLimit } from '../../../src/lib/rateLimit';

export const dynamic = 'force-dynamic';

const PROTOCOL_VERSION = '2025-03-26';
const SERVER_INFO = {
  name: 'more-community',
  version: '1.0.0',
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version',
};

const MCP_TOOLS = [
  {
    name: 'search_local_events',
    description:
      'Search live upcoming in-person community events on More Community (Royal Tunbridge Wells, Kent & East Sussex, UK). Returns real dates, locations, free/ticket prices, spots remaining, open carpool seats, verified host status, and human-fit signals (beginner-friendly, solo-friendly, dog-friendly, alcohol-free).',
    inputSchema: {
      type: 'object',
      properties: {
        town: {
          type: 'string',
          description: 'Optional town, village, postcode, or county (e.g. "Tunbridge Wells", "Heathfield", "Eastbourne", "Kent", "TN2").',
        },
        q: {
          type: 'string',
          description: 'Optional keyword search across event titles, descriptions, and communities (e.g. "walk", "breathwork", "music", "men").',
        },
        category: {
          type: 'string',
          description: 'Optional category filter (e.g. "Walking", "Wellness", "Music", "Wellbeing").',
        },
        days: {
          type: 'number',
          description: 'Optional lookahead window in days (e.g. 7 for this week, 3 for this weekend, 30 for this month).',
        },
        free_only: {
          type: 'boolean',
          description: 'If true, only return free-to-attend events.',
        },
        beginner_friendly: {
          type: 'boolean',
          description: 'If true, only return events explicitly welcoming beginners / all abilities.',
        },
        dog_friendly: {
          type: 'boolean',
          description: 'If true, only return dog-friendly events.',
        },
        carpool_only: {
          type: 'boolean',
          description: 'If true, only return events with carpool enabled.',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of events to return (default 10, max 25).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_event_details',
    description:
      'Get full live details for a specific More Community event by ID or URL slug, including full description, meeting location, host community info, live attendance count, spots left, open carpool seats, what to bring, optional host RSVP question, and canonical RSVP link.',
    inputSchema: {
      type: 'object',
      properties: {
        event_id_or_slug: {
          type: 'string',
          description: 'The event ID or URL slug returned by search_local_events.',
        },
      },
      required: ['event_id_or_slug'],
      additionalProperties: false,
    },
  },
  {
    name: 'find_local_communities',
    description:
      'Find active local grassroots communities and clubs on More Community (walking groups, breathwork circles, peer support, dog walking, live music, founders) with real member counts, verified badges, and recent activity proof.',
    inputSchema: {
      type: 'object',
      properties: {
        town: {
          type: 'string',
          description: 'Optional town or county (e.g. "Tunbridge Wells", "Heathfield", "Eastbourne", "Kent").',
        },
        q: {
          type: 'string',
          description: 'Optional keyword or hobby (e.g. "walking", "golden retriever", "breathwork", "music").',
        },
        category: {
          type: 'string',
          description: 'Optional category filter.',
        },
        limit: {
          type: 'number',
          description: 'Maximum communities to return (default 10, max 25).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'prepare_rsvp',
    description:
      'Prepare a safe, signed 1-tap RSVP confirmation link for a human user on More Community. For free events, the link opens a pre-filled 1-tap Guest RSVP screen (no password needed); for ticketed events, it opens the event page ready for Stripe checkout. Never submits a booking without the human clicking Confirm.',
    inputSchema: {
      type: 'object',
      properties: {
        event_id_or_slug: {
          type: 'string',
          description: 'Event ID or URL slug to prepare the booking link for.',
        },
        name: {
          type: 'string',
          description: 'Attendee full name (optional — pre-fills the confirmation form if provided).',
        },
        email: {
          type: 'string',
          description: 'Attendee email address for their calendar invite & ticket email (optional — pre-fills the confirmation form if provided).',
        },
        plus_one_name: {
          type: 'string',
          description: 'Optional name of a +1 friend coming along.',
        },
        assistant_name: {
          type: 'string',
          description: 'Optional short name of the AI assistant (e.g. "claude", "chatgpt", "gemini") for referral attribution.',
        },
      },
      required: ['event_id_or_slug'],
      additionalProperties: false,
    },
  },
];

function jsonRpcResult(id, result) {
  return NextResponse.json(
    { jsonrpc: '2.0', id: id ?? null, result },
    { status: 200, headers: CORS_HEADERS }
  );
}

function jsonRpcError(id, code, message, status = 200) {
  return NextResponse.json(
    { jsonrpc: '2.0', id: id ?? null, error: { code, message } },
    { status, headers: CORS_HEADERS }
  );
}

function findEventByIdOrSlug(events, idOrSlug) {
  const needle = String(idOrSlug || '').trim().toLowerCase();
  if (!needle) return null;
  return (
    events.find((e) => String(e.id).toLowerCase() === needle) ||
    events.find((e) => String(e.slug || '').toLowerCase() === needle) ||
    events.find((e) => String(e.url || '').toLowerCase().endsWith(`/${needle}`)) ||
    null
  );
}

async function executeTool(toolName, args = {}) {
  const data = await loadPublicDiscoveryData();

  if (toolName === 'search_local_events') {
    const town = String(args.town || '').trim();
    const q = String(args.q || '').trim().toLowerCase();
    const category = String(args.category || '').trim().toLowerCase();
    const freeOnly = Boolean(args.free_only);
    const beginnerFriendly = Boolean(args.beginner_friendly);
    const dogFriendly = Boolean(args.dog_friendly);
    const carpoolOnly = Boolean(args.carpool_only);
    const days = Number(args.days);
    const limit = Math.min(25, Math.max(1, Number(args.limit) || 10));

    let events = data.events;
    if (q) events = events.filter((e) => e._searchText.includes(q));
    if (town) events = events.filter((e) => getLocationSearchRank(e._searchText, town) > 0);
    if (category) {
      events = events.filter(
        (e) => e.category.toLowerCase().includes(category) || e._searchText.includes(category)
      );
    }
    if (freeOnly) events = events.filter((e) => e.isFree);
    if (beginnerFriendly) events = events.filter((e) => e.signals?.beginnerFriendly);
    if (dogFriendly) events = events.filter((e) => e.signals?.dogFriendly);
    if (carpoolOnly) events = events.filter((e) => e.allowCarpool);
    if (Number.isFinite(days) && days > 0) {
      const cutoff = Date.now() + Math.min(365, days) * 24 * 60 * 60 * 1000;
      events = events.filter((e) => {
        const ts = e.date ? new Date(`${e.date}T23:59:59`).getTime() : 0;
        return ts && ts <= cutoff;
      });
    }

    const results = events.slice(0, limit).map(({ _searchText, fullDescription, ...rest }) => rest);

    logAiDiscoveryEvent({
      eventType: 'mcp_search',
      toolName: 'search_local_events',
      townQuery: town || q || null,
      source: 'mcp',
    }).catch(() => {});

    const summary =
      results.length === 0
        ? `No upcoming public events matched those filters right now. Try broadening the town or date window, or browse all events at ${data.baseUrl}/events.`
        : `Found ${results.length} upcoming live event${results.length === 1 ? '' : 's'} on More Community (${data.stats.totalUpcomingEvents} total scheduled). Use get_event_details for full info or prepare_rsvp to create a 1-tap confirmation link.`;

    return {
      content: [
        {
          type: 'text',
          text: `${summary}\n\n${JSON.stringify({ count: results.length, events: results }, null, 2)}`,
        },
      ],
      structuredContent: { count: results.length, events: results },
    };
  }

  if (toolName === 'get_event_details') {
    const ev = findEventByIdOrSlug(data.events, args.event_id_or_slug);
    if (!ev) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Event "${args.event_id_or_slug || ''}" was not found among upcoming public events. Call search_local_events to list currently scheduled events.`,
          },
        ],
      };
    }

    logAiDiscoveryEvent({
      eventType: 'mcp_event_details',
      toolName: 'get_event_details',
      eventId: ev.id,
      communityId: ev.community?.id || null,
      source: 'mcp',
    }).catch(() => {});

    const { _searchText, ...cleanEvent } = ev;
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(cleanEvent, null, 2),
        },
      ],
      structuredContent: cleanEvent,
    };
  }

  if (toolName === 'find_local_communities') {
    const town = String(args.town || '').trim();
    const q = String(args.q || '').trim().toLowerCase();
    const category = String(args.category || '').trim().toLowerCase();
    const limit = Math.min(25, Math.max(1, Number(args.limit) || 10));

    let comms = data.communities;
    if (q) comms = comms.filter((c) => c._searchText.includes(q));
    if (town) comms = comms.filter((c) => getLocationSearchRank(c._searchText, town) > 0);
    if (category) {
      comms = comms.filter(
        (c) =>
          c.category.toLowerCase().includes(category) ||
          c.tags.some((t) => t.toLowerCase().includes(category))
      );
    }

    const results = comms.slice(0, limit).map(({ _searchText, ...rest }) => rest);

    logAiDiscoveryEvent({
      eventType: 'mcp_communities',
      toolName: 'find_local_communities',
      townQuery: town || q || null,
      source: 'mcp',
    }).catch(() => {});

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ count: results.length, communities: results }, null, 2),
        },
      ],
      structuredContent: { count: results.length, communities: results },
    };
  }

  if (toolName === 'prepare_rsvp') {
    const ev = findEventByIdOrSlug(data.events, args.event_id_or_slug);
    if (!ev) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Event "${args.event_id_or_slug || ''}" was not found or is no longer open for public RSVP.`,
          },
        ],
      };
    }

    const isSoldOut = ev.maxCapacity && ev.spotsRemaining === 0;
    const source = String(args.assistant_name || 'ai_assistant')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 32) || 'ai_assistant';

    const token = createAiRsvpToken({
      eventId: ev.id,
      name: args.name || '',
      email: args.email || '',
      plusOneName: args.plus_one_name || '',
      source,
    });

    const confirmUrl = `${ev.rsvpUrl}?ai_rsvp=${encodeURIComponent(token)}&utm_source=ai&utm_medium=${encodeURIComponent(source)}`;

    logAiDiscoveryEvent({
      eventType: 'ai_rsvp_prepared',
      toolName: 'prepare_rsvp',
      eventId: ev.id,
      communityId: ev.community?.id || null,
      source,
    }).catch(() => {});

    const payload = {
      status: isSoldOut ? 'waitlist_or_full' : 'ready_for_human_confirmation',
      confirmUrl,
      event: {
        id: ev.id,
        title: ev.title,
        date: ev.date,
        time: ev.time,
        location: ev.location,
        communityName: ev.community?.name || 'More Community',
        isFree: ev.isFree,
        priceGbp: ev.priceGbp,
        spotsRemaining: ev.spotsRemaining,
        rsvpQuestion: ev.rsvpQuestion,
      },
      instructionsForUser: ev.isFree
        ? `Open ${confirmUrl} to review your pre-filled details and tap "Confirm Spot" (no password needed). You'll immediately get a calendar invite & confirmation email.`
        : `Open ${confirmUrl} to complete your £${ev.priceGbp.toFixed(2)} ticket booking securely via Stripe Checkout.`,
      expiresInHours: 24,
    };

    return {
      content: [
        {
          type: 'text',
          text: `${payload.instructionsForUser}\n\n${JSON.stringify(payload, null, 2)}`,
        },
      ],
      structuredContent: payload,
    };
  }

  return null;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  return NextResponse.json(
    {
      name: SERVER_INFO.name,
      version: SERVER_INFO.version,
      protocolVersion: PROTOCOL_VERSION,
      transport: 'streamable-http',
      description:
        'Public Model Context Protocol (MCP) server for More Community — discover live local events and clubs across Tunbridge Wells, Kent & East Sussex, and prepare safe 1-tap human-confirmed RSVP links.',
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
      docs: 'https://www.morecommunity.app/llms.txt',
      openapi: 'https://www.morecommunity.app/api/public/openapi.json',
    },
    { status: 200, headers: CORS_HEADERS }
  );
}

export async function POST(request) {
  try {
    const ip =
      request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      'anon';
    const rate = checkRateLimit(`mcp_${ip}`, 45, 60000);
    if (!rate.success) {
      return jsonRpcError(null, -32000, 'Rate limit exceeded. Please retry in a moment.', 429);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonRpcError(null, -32700, 'Parse error: invalid JSON payload.', 400);
    }

    if (!body || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
      return jsonRpcError(body?.id ?? null, -32600, 'Invalid Request: expected JSON-RPC 2.0 object with method.', 400);
    }

    const { id, method, params } = body;

    if (method === 'initialize') {
      const requestedVersion = typeof params?.protocolVersion === 'string' ? params.protocolVersion : PROTOCOL_VERSION;
      return jsonRpcResult(id, {
        protocolVersion: requestedVersion,
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: SERVER_INFO,
        instructions:
          'Use search_local_events or find_local_communities to discover live real-world meetups on More Community. Always use prepare_rsvp to give the human a safe 1-tap confirmation link rather than attempting form scraping.',
      });
    }

    if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
      return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
    }

    if (method === 'ping') {
      return jsonRpcResult(id, {});
    }

    if (method === 'tools/list') {
      return jsonRpcResult(id, { tools: MCP_TOOLS });
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      const result = await executeTool(toolName, toolArgs);
      if (!result) {
        return jsonRpcError(id, -32602, `Unknown tool: ${String(toolName || '')}`);
      }
      return jsonRpcResult(id, result);
    }

    return jsonRpcError(id, -32601, `Method not found: ${method}`);
  } catch (err) {
    console.error('MCP server error:', err?.message || err);
    return jsonRpcError(null, -32603, 'Internal server error', 500);
  }
}
