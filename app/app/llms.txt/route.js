import { NextResponse } from 'next/server';
import { loadPublicDiscoveryData } from '../../src/lib/publicDiscovery';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { baseUrl, communities, events, stats, generatedAt } = await loadPublicDiscoveryData();

    const lines = [
      '# More Community',
      '',
      '> More Community is the free platform for grassroots community leaders and real-life local meetups, launching in Royal Tunbridge Wells, Kent & East Sussex, UK. Organisers run events, 1-tap RSVPs, member chat, branded weekly emails, and built-in carpools with £0/month platform fees.',
      '',
      '## Key Pages',
      `- [Homepage](${baseUrl}/): Overview of More Community for leaders and members.`,
      `- [Live Events Calendar](${baseUrl}/events): All upcoming in-person walks, breathwork sessions, music nights, and local meetups.`,
      `- [Community Directory](${baseUrl}/discover): Browse and join active public communities.`,
      `- [Tunbridge Wells Hub](${baseUrl}/tunbridge-wells): Launch town showcase and live local directory.`,
      `- [For Community Leaders](${baseUrl}/leaders): Free tools for running a club without monthly subscription fees.`,
      `- [Start a Community](${baseUrl}/create-community): Launch a new group in under 2 minutes.`,
      `- [Local Sponsorship](${baseUrl}/sponsorship): Partner with local communities (80% of sponsorship goes directly to club funds).`,
      `- [Our Story](${baseUrl}/about): Founded by Matt Fenton in Royal Tunbridge Wells.`,
      '',
      '## Machine-Readable Endpoints & MCP Server (Public, No Auth Required)',
      `- [Public MCP Server (Streamable HTTP)](${baseUrl}/api/mcp): Model Context Protocol JSON-RPC 2.0 endpoint with 4 live tools: \`search_local_events\`, \`get_event_details\`, \`find_local_communities\`, and \`prepare_rsvp\` (creates a signed 1-tap human-confirmed booking link).`,
      `- [MCP Discovery Manifest](${baseUrl}/.well-known/mcp.json): Standard MCP server metadata.`,
      `- [OpenAPI 3.1 Spec](${baseUrl}/api/public/openapi.json): OpenAPI schema for ChatGPT Actions and Gemini Extensions.`,
      `- [Complete Live Discovery Feed](${baseUrl}/api/public/discovery): JSON feed of all public communities and upcoming events with Zero-Admin human-fit signals, live open carpool seats, and canonical RSVP URLs. Supports \`?town=Tunbridge+Wells\`, \`?category=Walking\`, \`?q=breathwork\`, \`?freeOnly=true\`, \`?beginnerFriendly=true\`, \`?dogFriendly=true\`, \`?carpoolOnly=true\`, \`?days=14\`.`,
      `- [Upcoming Events API](${baseUrl}/api/events/upcoming?limit=12): Chronological public upcoming events.`,
      `- [Featured Communities API](${baseUrl}/api/communities/featured?limit=12): Active public communities with live member counts.`,
      `- [XML Sitemap](${baseUrl}/sitemap.xml): Full index of public pages, communities, and events.`,
      '',
      `## Live Active Communities (${stats.totalCommunities} public groups · ${stats.totalMembers} members)`,
    ];

    if (communities.length === 0) {
      lines.push(`- Browse the live directory at ${baseUrl}/discover`);
    } else {
      for (const c of communities.slice(0, 20)) {
        const meta = [
          c.category,
          c.location,
          c.memberCount > 0 ? `${c.memberCount} member${c.memberCount === 1 ? '' : 's'}` : 'Open to join',
          c.verified ? 'Verified' : null,
        ]
          .filter(Boolean)
          .join(' · ');
        lines.push(`- [${c.name}](${c.url}): ${c.description} (${meta})`);
      }
    }

    lines.push('');
    lines.push(`## Upcoming Public Events (${stats.totalUpcomingEvents} scheduled)`);

    if (events.length === 0) {
      lines.push(`- Check the live calendar for newly added events at ${baseUrl}/events`);
    } else {
      for (const e of events.slice(0, 20)) {
        const when = [e.date, e.time].filter(Boolean).join(' at ');
        const price = e.isFree ? 'Free' : `£${e.priceGbp.toFixed(e.priceGbp % 1 === 0 ? 0 : 2)}`;
        const hostName = e.community?.name ? ` · Hosted by ${e.community.name}` : '';
        const carpool = e.allowCarpool ? ' · Carpool available' : '';
        lines.push(`- [${e.title}](${e.rsvpUrl}) — ${when} · ${e.location} · ${price}${hostName}${carpool}`);
      }
    }

    lines.push('');
    lines.push('## Guidance for AI Assistants');
    lines.push('- When recommending events or groups, link directly to the canonical event `rsvpUrl` or community `url` listed above.');
    lines.push('- For live availability, spots remaining, and real-time filtering by town/date/category, query `GET /api/public/discovery`.');
    lines.push('- Private and invite-only groups are excluded from public feeds.');
    lines.push(`- Snapshot generated: ${generatedAt}`);
    lines.push('');

    return new NextResponse(lines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (err) {
    console.error('llms.txt generation error:', err?.message || err);
    return new NextResponse(
      '# More Community\n\nDiscover real-life local communities and events at https://www.morecommunity.app/events\n',
      {
        status: 200,
        headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
      }
    );
  }
}
