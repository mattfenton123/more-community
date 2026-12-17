import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { checkRateLimit } from '../../../src/lib/rateLimit';
import { extractInternalEmail } from '../../../src/lib/profileSanitize';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';
const supabase = createClient(supabaseUrl, supabaseKey);

const resendApiKey = process.env.RESEND_API_KEY;
const resend = resendApiKey ? new Resend(resendApiKey) : null;
const SENDER_EMAIL = process.env.RESEND_FROM_EMAIL || 'More Community <onboarding@resend.dev>';

const ALLOWED_CATEGORIES = new Set([
  'Coffee, Supper & Pub Socials',
  'Low-Key Movement & Outdoors',
  'Books, Film & Conversation',
  'Making, Crafts & Photography',
  'Games, Quizzes & Play',
  'Music, Vinyl & Live Culture',
  'Parents, Families & Dog Owners',
  'Founders, Remote Workers & Makers',
  'Good Neighbours & Sustainability',
  // Legacy categories preserved for backwards compatibility
  'Walking',
  'Running',
  'Social',
  'Creative',
  'Wellness',
  'Games & Hobbies',
  'Outdoors',
  'Dog Walking',
  'Music & Culture',
  'Business & Founders',
  'Parents & Family',
]);

const ADMIN_EMAILS = new Set([
  'msf199@hotmail.com',
  'mattfenton123@gmail.com',
  'matthewfenton123@gmail.com',
  'matt@inspiredventures.co.uk',
  'alex@maorecommunity.co.uk',
  'alex@morecommunity.co.uk',
  'matt@morecommunity.app',
  'alex@morecommunity.app',
]);

function isPlatformAdmin(caller) {
  return Boolean(caller?.email && ADMIN_EMAILS.has(String(caller.email).toLowerCase()));
}

const HOST_SEEKING_TAG = '__host:seeking';
function parsePitchVibeTags(rawTags) {
  const arr = Array.isArray(rawTags) ? rawTags : [];
  const seekingHost = arr.includes(HOST_SEEKING_TAG);
  const cleanTags = arr.filter((t) => typeof t === 'string' && !t.startsWith('__host:'));
  return {
    hostPreference: seekingHost ? 'seeking_host' : 'will_host',
    vibeTags: cleanTags,
  };
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function getOptionalCaller(req) {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

export async function GET(req) {
  try {
    const caller = await getOptionalCaller(req);
    const { searchParams } = new URL(req.url);
    const townFilter = String(searchParams.get('town') || '').trim();

    let query = supabase
      .from('community_pitches')
      .select('*')
      .in('status', ['gathering', 'unlocked'])
      .order('created_at', { ascending: false })
      .limit(30);

    if (townFilter && townFilter.toLowerCase() !== 'all') {
      query = query.ilike('town', `%${townFilter}%`);
    }

    const { data: pitches, error } = await query;
    if (error) throw error;

    const pitchList = pitches || [];
    if (pitchList.length === 0) {
      return NextResponse.json({ pitches: [] });
    }

    const pitchIds = pitchList.map((p) => p.id);
    const { data: backers } = await supabase
      .from('community_pitch_backers')
      .select('pitch_id, user_id, note, created_at')
      .in('pitch_id', pitchIds)
      .order('created_at', { ascending: true });

    const allUserIds = Array.from(
      new Set([
        ...pitchList.map((p) => p.creator_id),
        ...(backers || []).map((b) => b.user_id),
      ].filter(Boolean))
    );

    const { data: userRows } = allUserIds.length
      ? await supabase.from('users').select('id, name, avatar').in('id', allUserIds)
      : { data: [] };

    const userMap = new Map((userRows || []).map((u) => [u.id, u]));

    const backersByPitch = new Map();
    for (const b of backers || []) {
      const list = backersByPitch.get(b.pitch_id) || [];
      list.push(b);
      backersByPitch.set(b.pitch_id, list);
    }

    const enriched = pitchList
      .map((p) => {
        const rows = backersByPitch.get(p.id) || [];
        const creator = userMap.get(p.creator_id);
        const backerCount = Math.max(1, rows.length);
        const minPeople = Number(p.min_people || 8);
        const percentFilled = Math.min(100, Math.round((backerCount / minPeople) * 100));
        const isBacked = Boolean(caller?.id && rows.some((r) => r.user_id === caller.id));
        const isCreator = Boolean(caller?.id && p.creator_id === caller.id);

        const { hostPreference, vibeTags: cleanVibeTags } = parsePitchVibeTags(p.vibe_tags);

        return {
          id: p.id,
          creatorId: p.creator_id,
          creatorName: creator?.name || 'Local Founder',
          creatorAvatar: creator?.avatar || '',
          title: p.title,
          tagline: p.tagline || '',
          description: p.description,
          category: p.category || 'Coffee, Supper & Pub Socials',
          town: p.town || 'Tunbridge Wells',
          typicalDay: p.typical_day || '',
          hostPreference,
          vibeTags: cleanVibeTags,
          coverImage: p.cover_image || '',
          minPeople,
          backerCount,
          spotsNeeded: Math.max(0, minPeople - backerCount),
          percentFilled,
          status: backerCount >= minPeople ? 'unlocked' : p.status,
          isBacked,
          isCreator,
          launchedCommunityId: p.launched_community_id || null,
          createdAt: p.created_at,
          backersPreview: rows.slice(0, 5).map((r) => {
            const u = userMap.get(r.user_id);
            return {
              userId: r.user_id,
              name: u?.name || 'Member',
              avatar: u?.avatar || '',
              note: r.note || '',
            };
          }),
        };
      })
      .sort((a, b) => {
        // Unlocked & closest-to-unlocking float to the top
        if ((a.status === 'unlocked') !== (b.status === 'unlocked')) {
          return a.status === 'unlocked' ? -1 : 1;
        }
        return b.percentFilled - a.percentFilled || b.backerCount - a.backerCount;
      });

    return NextResponse.json({ pitches: enriched });
  } catch (err) {
    console.error('GET /api/pitches error:', err);
    return NextResponse.json({ error: 'Could not load community ideas.' }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const caller = await getOptionalCaller(req);
    if (!caller?.id) {
      return NextResponse.json({ error: 'Please sign in to pitch a community idea.' }, { status: 401 });
    }

    const rl = checkRateLimit(`pitch_create_${caller.id}`, 6, 60 * 60 * 1000);
    if (!rl.success) {
      return NextResponse.json({ error: 'You have pitched several ideas recently. Please wait a little before adding another.' }, { status: 429 });
    }

    const body = await req.json().catch(() => ({}));
    const title = String(body.title || '').trim().slice(0, 80);
    const tagline = String(body.tagline || '').trim().slice(0, 110);
    const description = String(body.description || '').trim().slice(0, 500);
    const rawCategory = String(body.category || 'Social').trim();
    const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'Social';
    const town = String(body.town || 'Tunbridge Wells').trim().slice(0, 60) || 'Tunbridge Wells';
    const typicalDay = String(body.typicalDay || '').trim().slice(0, 60);
    const coverImage = String(body.coverImage || '').trim().slice(0, 400);
    const minPeople = Math.min(100, Math.max(3, parseInt(body.minPeople, 10) || 8));
    const hostPreference = body.hostPreference === 'seeking_host' ? 'seeking_host' : 'will_host';
    const rawVibeTags = Array.isArray(body.vibeTags)
      ? body.vibeTags
          .map((t) => String(t || '').trim().slice(0, 28))
          .filter((t) => Boolean(t) && !t.startsWith('__host:'))
          .slice(0, 4)
      : [];
    const vibeTags = hostPreference === 'seeking_host' ? [...rawVibeTags, HOST_SEEKING_TAG] : rawVibeTags;

    if (title.length < 4) {
      return NextResponse.json({ error: 'Give your idea a clear title (at least 4 characters).' }, { status: 400 });
    }
    if (description.length < 15) {
      return NextResponse.json({ error: 'Tell people a quick sentence or two about what the meetup would feel like.' }, { status: 400 });
    }

    const safeCover =
      coverImage.startsWith('https://') || coverImage.startsWith('/') ? coverImage : '';

    const { data: created, error: insertErr } = await supabase
      .from('community_pitches')
      .insert({
        creator_id: caller.id,
        title,
        tagline,
        description,
        category,
        town,
        typical_day: typicalDay,
        vibe_tags: vibeTags,
        cover_image: safeCover,
        min_people: minPeople,
        status: 'gathering',
      })
      .select('*')
      .single();

    if (insertErr || !created) throw insertErr || new Error('Insert failed');

    // Creator automatically counts as Backer #1
    await supabase.from('community_pitch_backers').upsert(
      {
        pitch_id: created.id,
        user_id: caller.id,
        note: 'Pitching this idea!',
      },
      { onConflict: 'pitch_id,user_id' }
    );

    return NextResponse.json({ ok: true, pitch: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/pitches error:', err);
    return NextResponse.json({ error: 'Could not publish your idea. Please try again.' }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const caller = await getOptionalCaller(req);
    if (!caller?.id) {
      return NextResponse.json({ error: 'Please sign in to tap "I’m In!".' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'toggle_back');
    const pitchId = String(body.pitchId || '').trim();
    if (!pitchId) {
      return NextResponse.json({ error: 'Missing pitchId.' }, { status: 400 });
    }

    const { data: pitch, error: fetchErr } = await supabase
      .from('community_pitches')
      .select('*')
      .eq('id', pitchId)
      .maybeSingle();

    if (fetchErr || !pitch) {
      return NextResponse.json({ error: 'Idea not found.' }, { status: 404 });
    }

    if (action === 'archive') {
      if (pitch.creator_id !== caller.id && !isPlatformAdmin(caller)) {
        return NextResponse.json({ error: 'Only the creator or an admin can archive this pitch.' }, { status: 403 });
      }
      await supabase
        .from('community_pitches')
        .update({ status: 'archived', updated_at: new Date().toISOString() })
        .eq('id', pitchId);
      return NextResponse.json({ ok: true, status: 'archived' });
    }

    if (action === 'edit') {
      if (pitch.creator_id !== caller.id && !isPlatformAdmin(caller)) {
        return NextResponse.json({ error: 'Only the idea creator can edit this pitch.' }, { status: 403 });
      }
      if (pitch.status !== 'gathering' && pitch.status !== 'unlocked') {
        return NextResponse.json({ error: 'Launched or archived ideas cannot be edited.' }, { status: 400 });
      }
      const updates = { updated_at: new Date().toISOString() };
      if (body.title !== undefined) {
        const t = String(body.title).trim().slice(0, 100);
        if (t.length < 3) return NextResponse.json({ error: 'Title must be at least 3 characters.' }, { status: 400 });
        updates.title = t;
      }
      if (body.description !== undefined) {
        updates.description = String(body.description).trim().slice(0, 600);
      }
      if (body.town !== undefined) {
        updates.town = String(body.town).trim().slice(0, 80);
      }
      if (body.minPeople !== undefined) {
        const m = parseInt(body.minPeople, 10);
        if (Number.isFinite(m)) updates.min_people = Math.min(200, Math.max(3, m));
      }
      const { data: updatedPitch, error: updErr } = await supabase
        .from('community_pitches')
        .update(updates)
        .eq('id', pitchId)
        .select('*')
        .single();
      if (updErr) throw updErr;
      return NextResponse.json({ ok: true, pitch: updatedPitch });
    }

    if (action === 'mark_launched') {
      const { hostPreference } = parsePitchVibeTags(pitch.vibe_tags);
      const communityId = String(body.communityId || '').trim() || null;

      let canLaunch = pitch.creator_id === caller.id;
      if (!canLaunch && hostPreference === 'seeking_host' && communityId) {
        const { data: commRow } = await supabase
          .from('communities')
          .select('id, leader_id')
          .eq('id', communityId)
          .maybeSingle();
        if (commRow && commRow.leader_id === caller.id) {
          canLaunch = true;
        }
      }

      if (!canLaunch) {
        return NextResponse.json({ error: 'Only the idea creator (or a host stepping up for a host-needed idea) can launch this pitch.' }, { status: 403 });
      }

      await supabase
        .from('community_pitches')
        .update({
          status: 'launched',
          launched_community_id: communityId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', pitchId);

      // Notify all backers (and original creator) with a direct 1-tap link to join the newly launched community!
      if (communityId) {
        try {
          const { data: backerRows } = await supabase
            .from('community_pitch_backers')
            .select('user_id')
            .eq('pitch_id', pitchId);
          const notifyIds = Array.from(
            new Set([pitch.creator_id, ...(backerRows || []).map((b) => b.user_id)].filter((uid) => uid && uid !== caller.id))
          );
          if (notifyIds.length > 0) {
            const notifRows = notifyIds.map((uid) => ({
              user_id: uid,
              type: 'pitch_launched',
              title: `🎉 "${pitch.title}" is now live!`,
              message: `The local idea you backed just launched as a real community — tap to join your founding group and catch Meetup #1.`,
              link: `/community/${communityId}`,
              read: false,
            }));
            await supabase.from('notifications').insert(notifRows);
          }
        } catch (notifyErr) {
          console.warn('Could not notify pitch backers on launch:', notifyErr?.message);
        }
      }

      return NextResponse.json({ ok: true, status: 'launched', communityId });
    }

    // Default: toggle_back ("I'm In!")
    const rl = checkRateLimit(`pitch_back_${caller.id}`, 30, 60 * 1000);
    if (!rl.success) {
      return NextResponse.json({ error: 'Slow down a moment!' }, { status: 429 });
    }

    const { data: existing } = await supabase
      .from('community_pitch_backers')
      .select('id')
      .eq('pitch_id', pitchId)
      .eq('user_id', caller.id)
      .maybeSingle();

    let backed = false;
    if (existing) {
      if (pitch.creator_id === caller.id) {
        return NextResponse.json({ error: 'You are the host of this idea — you’re already counted as #1!' }, { status: 400 });
      }
      await supabase.from('community_pitch_backers').delete().eq('id', existing.id);
      backed = false;
    } else {
      const note = String(body.note || '').trim().slice(0, 160);
      await supabase.from('community_pitch_backers').insert({
        pitch_id: pitchId,
        user_id: caller.id,
        note,
      });
      backed = true;
    }

    const { data: allBackers } = await supabase
      .from('community_pitch_backers')
      .select('user_id')
      .eq('pitch_id', pitchId);

    const backerCount = Math.max(1, (allBackers || []).length);
    const minPeople = Number(pitch.min_people || 8);
    let nextStatus = pitch.status;
    let justUnlocked = false;

    if (backed && backerCount >= minPeople && pitch.status === 'gathering') {
      nextStatus = 'unlocked';
      justUnlocked = true;
      await supabase
        .from('community_pitches')
        .update({ status: 'unlocked', updated_at: new Date().toISOString() })
        .eq('id', pitchId);

      // Notify creator + all backers that the idea hit its minimum threshold!
      const uniqueIds = Array.from(
        new Set([pitch.creator_id, ...(allBackers || []).map((b) => b.user_id)].filter(Boolean))
      );

      const { hostPreference: unlockedHostPref } = parsePitchVibeTags(pitch.vibe_tags);
      const notifRows = uniqueIds.map((uid) => ({
        user_id: uid,
        type: 'pitch_unlocked',
        title:
          uid === pitch.creator_id
            ? `🎉 "${pitch.title}" hit ${backerCount}/${minPeople} people!`
            : `🚀 "${pitch.title}" hit its goal!`,
        message:
          unlockedHostPref === 'seeking_host'
            ? `${backerCount} locals said I’m In! This idea is looking for a host — tap to step up and launch Meetup #1.`
            : uid === pitch.creator_id
              ? `You’ve got enough local interest to run your first meetup — tap to launch it in 15 seconds.`
              : `${backerCount} people said I’m In! The host is locking in the first date now.`,
        link:
          uid === pitch.creator_id || unlockedHostPref === 'seeking_host'
            ? `/create-community?fromPitch=${pitch.id}&name=${encodeURIComponent(pitch.title)}&desc=${encodeURIComponent(pitch.description || '')}&town=${encodeURIComponent(pitch.town || '')}&category=${encodeURIComponent(pitch.category || '')}`
            : '/discover#ideas',
        read: false,
      }));
      if (notifRows.length > 0) {
        await supabase.from('notifications').insert(notifRows);
      }

      // Send celebration email to the pitch founder
      if (resend) {
        const { data: creatorRow } = await supabase
          .from('users')
          .select('name, email, bio')
          .eq('id', pitch.creator_id)
          .maybeSingle();
        const creatorEmail = (creatorRow?.email || extractInternalEmail(creatorRow?.bio) || '').trim();
        if (creatorEmail && creatorEmail.includes('@')) {
          const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app';
          const launchUrl = `${baseUrl}/create-community?fromPitch=${encodeURIComponent(pitch.id)}`;
          await resend.emails
            .send({
              from: SENDER_EMAIL,
              to: [creatorEmail],
              subject: `🎉 Your idea "${pitch.title}" hit ${backerCount}/${minPeople} people!`,
              html: `
                <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:540px;margin:0 auto;background:#111827;color:#f8fafc;border-radius:18px;overflow:hidden;border:1px solid rgba(16,185,129,0.35);">
                  <div style="padding:24px;background:linear-gradient(135deg,#065f46,#0f766e);">
                    <div style="font-size:12px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#a7f3d0;">Threshold Unlocked</div>
                    <h1 style="margin:6px 0 0;font-size:22px;color:#ffffff;">${escapeHtml(pitch.title)} is ready to run!</h1>
                  </div>
                  <div style="padding:24px;">
                    <p style="margin:0 0 14px;color:#cbd5e1;font-size:15px;line-height:1.55;">
                      Hi ${escapeHtml((creatorRow?.name || 'there').split(' ')[0])}, <strong>${backerCount} local people</strong> have tapped <em>"I’m In!"</em> for your idea in ${escapeHtml(pitch.town)}.
                    </p>
                    <p style="margin:0 0 22px;color:#cbd5e1;font-size:14px;line-height:1.55;">
                      You already have a friendly group excited to come along! Tap below to make your community official in seconds:
                    </p>
                    <a href="${escapeHtml(launchUrl)}" style="display:inline-block;padding:13px 22px;border-radius:12px;background:#10b981;color:#ffffff;font-weight:800;font-size:14px;text-decoration:none;">
                      Launch Your Community →
                    </a>
                  </div>
                </div>
              `,
            })
            .catch(() => {});
        }
      }
    }

    return NextResponse.json({
      ok: true,
      backed,
      backerCount,
      spotsNeeded: Math.max(0, minPeople - backerCount),
      percentFilled: Math.min(100, Math.round((backerCount / minPeople) * 100)),
      status: nextStatus,
      justUnlocked,
    });
  } catch (err) {
    console.error('PATCH /api/pitches error:', err);
    return NextResponse.json({ error: 'Could not update your interest.' }, { status: 500 });
  }
}
