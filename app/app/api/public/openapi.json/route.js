import { NextResponse } from 'next/server';
import { SITE_ORIGIN } from '../../../../src/lib/eventLinks';

export const dynamic = 'force-static';

export async function GET() {
  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || SITE_ORIGIN).replace(/\/$/, '');

  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'More Community Public Discovery API',
      version: '1.0.0',
      description:
        'Live read-only JSON discovery feed of public grassroots communities and upcoming real-life events across Royal Tunbridge Wells, Kent & East Sussex, UK — designed for personal AI assistants, local calendars, and search.',
      contact: {
        name: 'More Community',
        url: baseUrl,
        email: 'hello@morecommunity.app',
      },
    },
    servers: [{ url: baseUrl, description: 'Production' }],
    paths: {
      '/api/public/discovery': {
        get: {
          operationId: 'discoverLocalEventsAndCommunities',
          summary: 'Search live upcoming local events and active communities',
          description:
            'Returns upcoming public events and active communities with real member counts, open carpool seats, verified host status, and Zero-Admin human-fit match signals.',
          parameters: [
            { name: 'town', in: 'query', schema: { type: 'string' }, description: 'Town, village, postcode, or county (e.g. Tunbridge Wells, Heathfield, Kent).' },
            { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Free-text keyword search.' },
            { name: 'category', in: 'query', schema: { type: 'string' }, description: 'Category filter (e.g. Walking, Wellness, Music).' },
            { name: 'freeOnly', in: 'query', schema: { type: 'boolean' }, description: 'Only return free-to-attend events.' },
            { name: 'beginnerFriendly', in: 'query', schema: { type: 'boolean' }, description: 'Only return beginner-friendly events and clubs.' },
            { name: 'dogFriendly', in: 'query', schema: { type: 'boolean' }, description: 'Only return dog-friendly events and clubs.' },
            { name: 'carpoolOnly', in: 'query', schema: { type: 'boolean' }, description: 'Only return events with carpool enabled.' },
            { name: 'days', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 365 }, description: 'Lookahead window in days.' },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 }, description: 'Max items per collection.' },
          ],
          responses: {
            200: {
              description: 'Live events and communities discovery payload',
              content: {
                'application/json': {
                  schema: { type: 'object' },
                },
              },
            },
          },
        },
      },
      '/api/mcp': {
        post: {
          operationId: 'callMoreCommunityMcp',
          summary: 'Model Context Protocol (MCP) JSON-RPC 2.0 endpoint',
          description:
            'Streamable HTTP MCP server exposing search_local_events, get_event_details, find_local_communities, and prepare_rsvp.',
          responses: {
            200: { description: 'JSON-RPC 2.0 MCP response' },
          },
        },
      },
    },
  };

  return NextResponse.json(spec, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
