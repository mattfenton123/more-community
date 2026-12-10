import { NextResponse } from 'next/server';
import { supabase } from '../../../../src/lib/supabaseClient';
import { isEventUpcoming } from '../../../../src/lib/calendar';
import { cleanLocationName, getCommunityLocation } from '../../../../src/lib/location';
import { getCommunityPath } from '../../../../src/lib/communityLinks';
import { getEventPath } from '../../../../src/lib/eventLinks';

export const dynamic = 'force-dynamic';

function stripEmojiPrefix(text) {
  return String(text || '')
    .replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\u200d\ufe0f\s]+/gu, '')
    .trim();
}

function cleanTags(tags) {
  if (!Array.isArray(tags)) return [];
  return tags
    .map((t) => String(t || '').trim())
    .filter((t) => t && !t.startsWith('__cfg:'))
    .map(stripEmojiPrefix)
    .filter(Boolean);
}

function inferCategoryAndIcon(comm) {
  const cleanedTags = cleanTags(comm?.tags);
  const rawCategory = stripEmojiPrefix(comm?.category) || cleanedTags[0] || '';
  const corpus = `${rawCategory} ${cleanedTags.join(' ')} ${comm?.name || ''} ${comm?.description || ''}`.toLowerCase();

  let icon = 'compass';
  if (/dog|golden|paw|retriever/.test(corpus)) icon = 'paw';
  else if (/walk|hike|trail|rambl/.test(corpus)) icon = 'walk';
  else if (/run|5k|parkrun|jog/.test(corpus)) icon = 'run';
  else if (/breath|wellness|yoga|pilates|mindful|meditat/.test(corpus)) icon = 'breath';
  else if (/mental|wellbeing|peer support|talking|mankind|volunteer|ambassador|charity|nature|ecology/.test(corpus)) icon = 'heartHand';
  else if (/founder|entrepreneur|business|startup|network/.test(corpus)) icon = 'coinFund';
  else if (/music|jam|choir|sing|art|creative/.test(corpus)) icon = 'sparkles';

  let category = rawCategory;
  if (!category) {
    if (icon === 'paw') category = 'Dog Walking';
    else if (icon === 'walk') category = 'Walking & Outdoors';
    else if (icon === 'run') category = 'Run Club';
    else if (icon === 'breath') category = 'Breathwork & Wellness';
    else if (icon === 'heartHand') category = 'Wellbeing & Support';
    else if (icon === 'coinFund') category = 'Business & Founders';
    else if (icon === 'sparkles') category = 'Music & Social';
    else category = 'Community Group';
  }

  return { category, icon };
}

function formatDisplayLocation(comm) {
  const cleaned = cleanLocationName(comm?.location_name || '')
    .replace(/,\s*,+/g, ',')
    .replace(/\s+/g, ' ')
    .trim();
  const lower = cleaned.toLowerCase();

  if (
    !cleaned ||
    lower === 'my local area' ||
    lower === 'global' ||
    lower === 'various locations' ||
    lower === 'various locations - check events'
  ) {
    const resolved = getCommunityLocation({ ...comm, location_name: '' });
    if (resolved && resolved.toLowerCase() !== 'my local area') {
      return resolved;
    }
    return 'Tunbridge Wells & Kent';
  }

  return cleaned;
}

function summarizeDesc(raw) {
  const clean = String(raw || '')
    .replace(/\[[^\]]+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= 135) return clean;
  return clean.slice(0, 132).trimEnd() + '...';
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(12, Math.max(1, Number(searchParams.get('limit')) || 6));
    const todayIso = new Date().toISOString().split('T')[0];

    const { data: rows, error } = await supabase
      .from('communities')
      .select('id, name, description, category, tags, location_name, image, cover_image, verified, featured, visibility, is_private, is_banned, cost, created_at')
      .limit(60);

    if (error) {
      console.error('Featured communities query error:', error.message);
      return NextResponse.json({ communities: [], totalCommunities: 0, totalMembers: 0 }, { status: 200 });
    }

    const publicCommunities = (rows || []).filter((c) => {
      if (!c?.id || !c?.name) return false;
      if (c.id === 'more-leaders-network') return false;
      if (c.is_banned || c.is_private) return false;
      if (c.visibility && c.visibility !== 'public') return false;
      return true;
    });

    const publicIds = publicCommunities.map((c) => c.id);
    const memberCounts = {};
    const nextEventByComm = {};
    const upcomingCountByComm = {};

    if (publicIds.length > 0) {
      const [{ data: memberships }, { data: upcomingRows }] = await Promise.all([
        supabase
          .from('community_memberships')
          .select('community_id')
          .in('community_id', publicIds),
        supabase
          .from('events')
          .select('id, community_id, title, date, time, status')
          .eq('status', 'published')
          .gte('date', todayIso)
          .in('community_id', publicIds)
          .order('date', { ascending: true })
          .order('time', { ascending: true })
          .limit(100),
      ]);

      if (Array.isArray(memberships)) {
        for (const m of memberships) {
          if (m.community_id) {
            memberCounts[m.community_id] = (memberCounts[m.community_id] || 0) + 1;
          }
        }
      }

      if (Array.isArray(upcomingRows)) {
        for (const ev of upcomingRows) {
          if (!ev?.community_id || !isEventUpcoming(ev)) continue;
          upcomingCountByComm[ev.community_id] = (upcomingCountByComm[ev.community_id] || 0) + 1;
          if (!nextEventByComm[ev.community_id]) {
            nextEventByComm[ev.community_id] = {
              id: ev.id,
              title: ev.title,
              date: ev.date,
              time: ev.time || '',
              url: getEventPath(ev),
            };
          }
        }
      }
    }

    const totalMembers = Object.values(memberCounts).reduce((sum, n) => sum + n, 0);

    const sorted = [...publicCommunities].sort((a, b) => {
      const featDiff = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
      if (featDiff !== 0) return featDiff;
      const memDiff = (memberCounts[b.id] || 0) - (memberCounts[a.id] || 0);
      if (memDiff !== 0) return memDiff;
      const verDiff = Number(Boolean(b.verified)) - Number(Boolean(a.verified));
      if (verDiff !== 0) return verDiff;
      const evDiff = (upcomingCountByComm[b.id] || 0) - (upcomingCountByComm[a.id] || 0);
      if (evDiff !== 0) return evDiff;
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });

    const serialized = sorted.slice(0, limit).map((c) => {
      const { category, icon } = inferCategoryAndIcon(c);
      return {
        id: c.id,
        name: c.name,
        description: summarizeDesc(c.description) || 'A welcoming community on More Community.',
        category,
        icon,
        location: formatDisplayLocation(c),
        image: c.cover_image || c.image || '/images/walking-opt.jpg',
        verified: Boolean(c.verified),
        featured: Boolean(c.featured),
        memberCount: memberCounts[c.id] || 0,
        upcomingEventsCount: upcomingCountByComm[c.id] || 0,
        nextEvent: nextEventByComm[c.id] || null,
        url: getCommunityPath(c, publicCommunities),
      };
    });

    return NextResponse.json(
      {
        communities: serialized,
        totalCommunities: publicCommunities.length,
        totalMembers,
        generatedAt: new Date().toISOString(),
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
        },
      }
    );
  } catch (err) {
    console.error('Featured communities error:', err?.message || err);
    return NextResponse.json(
      { communities: [], totalCommunities: 0, totalMembers: 0 },
      { status: 200 }
    );
  }
}
