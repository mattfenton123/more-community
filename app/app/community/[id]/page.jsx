import { supabase } from '../../../src/lib/supabaseClient';
import { cleanLocationName } from '../../../src/lib/location';
import { findCommunityByParam } from '../../../src/lib/communityLinks';
import CommunityClient from './client-page';

// Next.js 15 requires params to be awaited
export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const { id } = resolvedParams;
  
  let { data: community } = await supabase
    .from('communities')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (!community) {
    const { data: allCommunities } = await supabase.from('communities').select('*');
    community = findCommunityByParam(allCommunities || [], id);
  }
    
  if (!community) {
    return {
      title: 'Community Not Found | More Community',
    };
  }

  if (community.visibility === 'private' || community.visibility === 'invite-only' || community.is_private) {
    return {
      title: 'Private Community | More Community',
      description: 'Sign in or use an invitation link to access this private community on More Community.',
      robots: { index: false, follow: false },
    };
  }
  
  // Live member count with smart social-proof fallback
  let liveMemberCount = Number(community.members || 0);
  try {
    const { count } = await supabase
      .from('community_memberships')
      .select('id', { count: 'exact', head: true })
      .eq('community_id', community.id);
    if (typeof count === 'number' && count > liveMemberCount) liveMemberCount = count;
  } catch {}
  const socialProof = liveMemberCount >= 5
    ? `👥 ${liveMemberCount} local members`
    : '✨ New Local Community · Free to Join';

  // Construct dynamic OG image URL
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app';
  const ogUrl = new URL(`${baseUrl}/api/og`);
  ogUrl.searchParams.set('title', community.name);
  ogUrl.searchParams.set('community', 'More Community');
  ogUrl.searchParams.set('type', 'community');
  if (community.location || community.location_name) ogUrl.searchParams.set('location', cleanLocationName(community.location || community.location_name));
  ogUrl.searchParams.set('socialProof', socialProof);
  const image = community.image || community.cover_image;
  if (image) {
    ogUrl.searchParams.set('image', image.startsWith('http') ? image : `${baseUrl}${image}`);
  }

  const desc = community.description || `Join ${community.name} on More Community. Discover upcoming meetups, connect with local members, and experience the joy of real-life connection.`;

  return {
    title: `${community.name} | More Community`,
    description: desc,
    openGraph: {
      title: `${community.name} | More Community`,
      description: desc,
      siteName: 'More Community',
      images: [
        {
          url: ogUrl.toString(),
          width: 1200,
          height: 630,
          alt: community.name,
        }
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${community.name} | More Community`,
      description: desc,
      images: [ogUrl.toString()],
    }
  };
}

export default async function CommunityServerPage({ params }) {
  // In Next.js 15, params is a Promise
  const resolvedParams = await params;
  const { id } = resolvedParams;
  
  return <CommunityClient id={id} />;
}
