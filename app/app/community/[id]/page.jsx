import { cache } from 'react';
import { supabase } from '../../../src/lib/supabaseClient';
import { cleanLocationName } from '../../../src/lib/location';
import { findCommunityByParam, getCommunityPath } from '../../../src/lib/communityLinks';
import { SITE_ORIGIN } from '../../../src/lib/eventLinks';
import CommunityClient from './client-page';

const loadCommunityForParam = cache(async (id) => {
  try {
    const result = await Promise.race([
      (async () => {
        const { data: exact } = await supabase
          .from('communities')
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (exact) return exact;

        const { data: allCommunities } = await supabase.from('communities').select('*');
        return findCommunityByParam(allCommunities || [], id);
      })(),
      new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
    ]);
    return result || null;
  } catch {
    return null;
  }
});

// Next.js 15 requires params to be awaited
export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const { id } = resolvedParams;

  const community = await loadCommunityForParam(id);
    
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
  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || SITE_ORIGIN).replace(/\/$/, '');
  const canonicalUrl = `${baseUrl}${getCommunityPath(community)}`;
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
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title: `${community.name} | More Community`,
      description: desc,
      url: canonicalUrl,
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
  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || SITE_ORIGIN).replace(/\/$/, '');

  let jsonLd = null;
  const community = await loadCommunityForParam(id);
  const isPrivate = Boolean(
    community && (community.visibility === 'private' || community.visibility === 'invite-only' || community.is_private)
  );
  if (community && !isPrivate) {
    const canonicalUrl = `${baseUrl}${getCommunityPath(community)}`;
    const image = community.image || community.cover_image;
    const area = community.location || community.location_name;
    jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: community.name,
      description: community.description || `Local community group on More Community.`,
      url: canonicalUrl,
      ...(image ? { logo: image.startsWith('http') ? image : `${baseUrl}${image}` } : {}),
      ...(area ? { areaServed: cleanLocationName(area) } : {}),
    };
  }

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
          }}
        />
      )}
      <CommunityClient id={id} />
    </>
  );
}
