import { NextResponse } from 'next/server';
import { loadPublicDiscoveryData } from '../../../../src/lib/publicDiscovery';
import { getLocationSearchRank } from '../../../../src/lib/location';

export const dynamic = 'force-dynamic';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const town = (searchParams.get('town') || '').trim();
    const category = (searchParams.get('category') || '').trim().toLowerCase();
    const freeOnly = searchParams.get('freeOnly') === 'true' || searchParams.get('free') === 'true';
    const beginnerFriendly = searchParams.get('beginnerFriendly') === 'true';
    const dogFriendly = searchParams.get('dogFriendly') === 'true';
    const carpoolOnly = searchParams.get('carpoolOnly') === 'true';
    const daysParam = Number(searchParams.get('days'));
    const days = Number.isFinite(daysParam) && daysParam > 0 ? Math.min(365, daysParam) : null;
    const limitParam = Number(searchParams.get('limit'));
    const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(100, limitParam) : 50;

    const data = await loadPublicDiscoveryData();

    let communities = data.communities;
    let events = data.events;

    if (q) {
      communities = communities.filter((c) => c._searchText.includes(q));
      events = events.filter((e) => e._searchText.includes(q));
    }

    if (town) {
      communities = communities.filter((c) => getLocationSearchRank(c._searchText, town) > 0);
      events = events.filter((e) => getLocationSearchRank(e._searchText, town) > 0);
    }

    if (category) {
      communities = communities.filter(
        (c) =>
          c.category.toLowerCase().includes(category) ||
          c.tags.some((t) => t.toLowerCase().includes(category))
      );
      events = events.filter(
        (e) =>
          e.category.toLowerCase().includes(category) ||
          e._searchText.includes(category)
      );
    }

    if (freeOnly) {
      events = events.filter((e) => e.isFree);
    }

    if (beginnerFriendly) {
      events = events.filter((e) => e.signals?.beginnerFriendly);
      communities = communities.filter((c) => c.signals?.beginnerFriendly);
    }

    if (dogFriendly) {
      events = events.filter((e) => e.signals?.dogFriendly);
      communities = communities.filter((c) => c.signals?.dogFriendly);
    }

    if (carpoolOnly) {
      events = events.filter((e) => e.allowCarpool);
    }

    if (days) {
      const cutoff = Date.now() + days * 24 * 60 * 60 * 1000;
      events = events.filter((e) => {
        const ts = e.date ? new Date(`${e.date}T23:59:59`).getTime() : 0;
        return ts && ts <= cutoff;
      });
    }

    const cleanCommunities = communities.slice(0, limit).map(({ _searchText, ...rest }) => rest);
    const cleanEvents = events.slice(0, limit).map(({ _searchText, fullDescription, ...rest }) => rest);

    return NextResponse.json(
      {
        platform: {
          name: 'More Community',
          tagline: 'The free app for community leaders and real-life local meetups.',
          region: 'Royal Tunbridge Wells, Kent & East Sussex, UK',
          url: data.baseUrl,
          llmsTxt: `${data.baseUrl}/llms.txt`,
          mcpEndpoint: `${data.baseUrl}/api/mcp`,
          mcpManifest: `${data.baseUrl}/.well-known/mcp.json`,
          openApiSpec: `${data.baseUrl}/api/public/openapi.json`,
          sitemap: `${data.baseUrl}/sitemap.xml`,
          eventsPage: `${data.baseUrl}/events`,
          directoryPage: `${data.baseUrl}/discover`,
          createCommunityPage: `${data.baseUrl}/create-community`,
        },
        filtersApplied: {
          q: q || null,
          town: town || null,
          category: category || null,
          freeOnly,
          beginnerFriendly,
          dogFriendly,
          carpoolOnly,
          days,
        },
        stats: data.stats,
        upcomingEvents: cleanEvents,
        communities: cleanCommunities,
        generatedAt: data.generatedAt,
      },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err) {
    console.error('Public discovery API error:', err?.message || err);
    return NextResponse.json(
      { error: 'Unable to load discovery feed right now.' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
