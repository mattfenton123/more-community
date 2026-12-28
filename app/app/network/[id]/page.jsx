import { cache } from 'react';
import { supabase } from '../../../src/lib/supabaseClient';
import { findCommunityByParam, getCommunitySlug } from '../../../src/lib/communityLinks';
import { SITE_ORIGIN } from '../../../src/lib/eventLinks';
import NetworkBrandClient from './client-page';

const NETWORK_META_COLUMNS =
  'id, name, description, tags, cover_image, image, location_name, members, visibility, is_private, category';

function deriveNetworkBrandTitle(name = '') {
  const cleaned = String(name || '').trim();
  const parts = cleaned.split(/\s*[—–-]\s*/);
  if (parts.length >= 2 && parts[0].trim().length >= 3) {
    return parts[0].trim();
  }
  return cleaned || 'UK Chapter Network';
}

const loadNetworkRootForParam = cache(async (id) => {
  try {
    const result = await Promise.race([
      (async () => {
        const { data: allCommunities } = await supabase
          .from('communities')
          .select(NETWORK_META_COLUMNS);
        const list = allCommunities || [];
        const matched = list.find((c) => c.id === id) || findCommunityByParam(list, id);
        if (!matched) return { root: null, count: 0 };

        // Resolve parent_community_id from __cfg tag if matched is a child chapter
        let parentId = null;
        const cfgTag = (Array.isArray(matched.tags) ? matched.tags : []).find(
          (t) => typeof t === 'string' && t.startsWith('__cfg:')
        );
        if (cfgTag) {
          const m = cfgTag.match(/parent=([^,]+)/);
          if (m && m[1]) parentId = m[1];
        }
        const root = parentId ? list.find((c) => c.id === parentId) || matched : matched;
        const chapterCount = list.filter((c) => {
          if (c.id === root.id) return true;
          const tag = (Array.isArray(c.tags) ? c.tags : []).find(
            (t) => typeof t === 'string' && t.startsWith('__cfg:')
          );
          if (!tag) return false;
          if (tag.includes('status=pending_approval') || tag.includes('status=declined')) return false;
          return tag.includes(`parent=${root.id}`);
        }).length;

        return { root, count: chapterCount, slug: getCommunitySlug(root, list) };
      })(),
      new Promise((resolve) => setTimeout(() => resolve({ root: null, count: 0 }), 2500)),
    ]);
    return result;
  } catch {
    return { root: null, count: 0 };
  }
});

export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const { id } = resolvedParams;
  const { root, count, slug } = await loadNetworkRootForParam(id);

  if (!root || root.is_private || root.visibility === 'private' || root.visibility === 'invite-only' || root.is_banned) {
    return {
      title: 'Community Network | More Community',
      description: 'Discover official UK community chapters and real-life local events on More Community.',
    };
  }

  const brandName = count > 1 ? deriveNetworkBrandTitle(root.name) : root.name;
  const title = `${brandName} — ${count} UK Chapter${count === 1 ? '' : 's'} & Live Map | More Community`;
  const description =
    root.description?.slice(0, 155) ||
    `Explore all ${count} official ${brandName} chapters across the UK, view upcoming events on the live map, or sponsor the national network on More Community.`;
  const image = root.cover_image || root.image || `${SITE_ORIGIN}/opengraph-image.png`;
  const canonicalUrl = `${SITE_ORIGIN}/network/${slug || root.id}`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      type: 'website',
      images: [{ url: image, alt: brandName }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
  };
}

export default async function NetworkBrandPage({ params }) {
  const resolvedParams = await params;
  return <NetworkBrandClient id={resolvedParams.id} />;
}
