"use server";

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { encodeChannelType, parseChannel, isCommunityMemberGroupsAllowed } from './channelMeta';
import {
  DEFAULT_NOTIFICATION_PREFS,
  loadPushRecord,
  savePushRecord,
  sendPushNotificationToUser,
} from './pushServer';
import { sendWeeklyDigestEmail, sendCommunityRoundupEmail, sendWaitlistSpotEmail, sendLeaderWelcomeEmail } from './emailService';
import { getCommunityPrimarySponsor } from './sponsorEmailLookup';
import { extractInternalEmail } from './profileSanitize';
import {
  WEEKLY_DIGEST_STORE_KEY,
  DEFAULT_WEEKLY_DIGEST_CONFIG,
  SAMPLE_WEEKLY_DIGEST_JOINED,
  SAMPLE_WEEKLY_DIGEST_LOCAL,
  normalizeWeeklyDigestConfig,
} from './weeklyDigestTemplate';
import {
  DEFAULT_COMMUNITY_EMAIL_CONFIG,
  SAMPLE_COMMUNITY_EVENTS,
  normalizeCommunityEmailConfig,
} from './communityEmailTemplate';
import {
  DEFAULT_CLUB_WAIVER_TEXT,
  computeWaiverVersion,
} from './communityExtras';
import { ADMIN_EMAILS, isPlatformAdminEmail } from './adminAuth';
import { checkRateLimit } from './rateLimit';

/**
 * Inserts in-app notification rows without ever throwing on failure.
 * (Supabase PostgrestFilterBuilder is a PromiseLike without .catch().)
 */
async function safeInsertNotifications(rows) {
  const payload = Array.isArray(rows) ? rows : rows ? [rows] : [];
  if (payload.length === 0) return;
  try {
    await supabaseAdmin.from('notifications').insert(payload);
  } catch (err) {
    console.warn('[notifications] non-fatal insert error:', err?.message || err);
  }
}

function isValidServiceRoleKey(key, url) {
  if (!key) return false;
  if (key.startsWith('sb_secret_')) return true;
  try {
    const parts = key.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
    if (payload.ref) {
      const urlHost = new URL(url).hostname;
      if (!urlHost.includes(payload.ref)) {
        console.warn(`[Supabase] Service role key ref (${payload.ref}) does not match URL host (${urlHost}). Falling back to safe client.`);
        return false;
      }
    }
    return payload.role === 'service_role';
  } catch (e) {
    return false;
  }
}

// Instantiate Supabase client using Service Role Key (bypasses RLS) if valid, or Anon Key
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xasaxxjxxkdruuqbrcmf.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_QMPEXQKfkPDK1XktnEOIDQ_Fhs_p7rQ';

const rawServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasValidServiceKey = isValidServiceRoleKey(rawServiceKey, supabaseUrl);
const serviceRoleKey = hasValidServiceKey ? rawServiceKey : null;

const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey || supabaseAnonKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

// Returns a client scoped to the user's bearer token so Postgres RLS can inspect auth.uid()
function getSupabaseClient(token) {
  if (hasValidServiceKey) {
    return supabaseAdmin;
  }
  if (token) {
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${token}` } }
    });
  }
  return supabaseAdmin;
}

function isUserRecordSuspended(row) {
  if (!row) return false;
  if (row.is_suspended === true || row.role === 'Suspended') return true;
  if (Array.isArray(row.interests)) {
    for (const item of row.interests) {
      if (typeof item === 'string' && item.startsWith('__profile_meta:')) {
        try {
          const parsed = JSON.parse(item.slice('__profile_meta:'.length));
          if (parsed && parsed.is_suspended === true) return true;
        } catch (e) {}
      }
    }
  }
  return false;
}

async function verifyUser(token, expectedUserId, { allowSuspended = false } = {}) {
  if (!token) throw new Error("Missing authentication token");
  const authClient = hasValidServiceKey
    ? supabaseAdmin
    : createClient(supabaseUrl, supabaseAnonKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: { user }, error } = await authClient.auth.getUser(token);
  if (error || !user) throw new Error("Invalid or expired token");
  if (expectedUserId && user.id !== expectedUserId) throw new Error("Unauthorized: User ID mismatch");

  if (!allowSuspended && !isAdminUser(user)) {
    try {
      const { data: dbRow } = await supabaseAdmin
        .from('users')
        .select('role, interests, is_suspended')
        .eq('id', user.id)
        .maybeSingle();
      if (isUserRecordSuspended(dbRow)) {
        throw new Error("Account Suspended: Your account has been suspended by a platform administrator.");
      }
    } catch (suspErr) {
      if (suspErr?.message?.startsWith('Account Suspended:')) throw suspErr;
    }
  }
  return user;
}

async function verifyAdmin(token) {
  const user = await verifyUser(token);
  if (!isPlatformAdminEmail(user.email)) {
    throw new Error("Forbidden: Admin access required");
  }
  return user;
}

function isAdminUser(user) {
  return isPlatformAdminEmail(user?.email);
}

// Returns 'Leader' | 'Co-Leader' | 'Member' | null for a user in a community.
// Checks communities.leader_id first so a creator/leader is never locked out of their own group.
async function getCommunityRole(userId, communityId, client) {
  if (!userId || !communityId) return null;
  const db = client || supabaseAdmin;

  if (communityId === 'more-leaders-network' && userId === 'a31edbf0-db87-4a32-b108-c13d365adbf8') {
    return 'Leader';
  }

  const { data: community } = await db.from('communities')
    .select('leader_id')
    .eq('id', communityId)
    .maybeSingle();
  if (community?.leader_id === userId) return 'Leader';

  const { data: membership } = await db.from('community_memberships')
    .select('role')
    .match({ user_id: userId, community_id: communityId })
    .maybeSingle();
  if (membership?.role) return membership.role;

  return null;
}

// Ensures the verified manager has a Leader/Co-Leader row in community_memberships so Postgres RLS permits writes when service_role key is absent.
async function ensureRlsManagerMembership(db, userId, communityId, isAdmin = false) {
  if (!userId || !communityId || hasValidServiceKey) return;
  try {
    const { data: mem } = await db.from('community_memberships')
      .select('role')
      .match({ user_id: userId, community_id: communityId })
      .maybeSingle();
    const targetRole = isAdmin ? 'Co-Leader' : 'Leader';
    if (!mem) {
      await db.from('community_memberships').insert({
        community_id: communityId,
        user_id: userId,
        role: targetRole
      });
    } else if (mem.role !== 'Leader' && mem.role !== 'Co-Leader') {
      // Verified manager whose row says 'Member': replace it (own-row DELETE + INSERT are allowed by RLS)
      await db.from('community_memberships')
        .delete()
        .match({ community_id: communityId, user_id: userId });
      await db.from('community_memberships').insert({
        community_id: communityId,
        user_id: userId,
        role: targetRole
      });
    }
  } catch (e) {
    console.warn('RLS membership sync warning:', e?.message || e);
  }
}

// Requires the caller to be a Leader/Co-Leader (or Leader only) of the community, or a platform admin.
async function verifyCommunityManager(token, communityId, { leaderOnly = false } = {}) {
  const user = await verifyUser(token);
  if (!communityId) throw new Error("Missing community");
  if (isAdminUser(user)) return { user, role: 'Admin', isAdmin: true };
  const role = await getCommunityRole(user.id, communityId);
  const allowed = leaderOnly ? role === 'Leader' : (role === 'Leader' || role === 'Co-Leader');
  if (!allowed) {
    throw new Error(leaderOnly
      ? "Forbidden: Only the community leader can do this"
      : "Forbidden: Community leader access required");
  }
  return { user, role, isAdmin: false };
}

export async function sendMessageAction(messageData, token) {
  if (!messageData?.authorId || !messageData?.communityId || !messageData?.channel) {
    throw new Error("Unauthorized");
  }
  const caller = await verifyUser(token, messageData.authorId);
  const callerIsAdmin = isAdminUser(caller);

  if (!callerIsAdmin) {
    const role = await getCommunityRole(caller.id, messageData.communityId);
    if (!role || role === 'Pending') {
      throw new Error("Forbidden: Join this community before posting in chat.");
    }
    const isManager = role === 'Leader' || role === 'Co-Leader';

    const { data: channelRow } = await supabaseAdmin
      .from('channels')
      .select('id, name, type')
      .eq('community_id', messageData.communityId)
      .eq('id', messageData.channel)
      .maybeSingle();

    if (channelRow) {
      const parsed = parseChannel(channelRow);
      if (parsed.channelType === 'announcement' && !isManager) {
        throw new Error("Forbidden: Only community leaders can post in announcement channels.");
      }
      if (parsed.channelType === 'private' && !isManager) {
        const members = Array.isArray(parsed.memberIds) ? parsed.memberIds : [];
        if (members.length > 0 && !members.includes(caller.id)) {
          throw new Error("Forbidden: You are not a member of this private side-group.");
        }
      }
    }
  }
  
  const { data, error } = await supabaseAdmin.from('messages').insert({
    community_id: messageData.communityId,
    channel: messageData.channel,
    author_id: caller.id,
    text: messageData.text,
    timestamp: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
    image: messageData.image || null,
    parent_id: messageData.parentId || null
  }).select().single();
  
  if (error) throw new Error(error.message);

  // Thread reply push notification (fire-and-forget)
  if (messageData.parentId) {
    (async () => {
      try {
        const [{ data: parentMsg }, { data: sender }] = await Promise.all([
          supabaseAdmin.from('messages').select('author_id').eq('id', messageData.parentId).maybeSingle(),
          supabaseAdmin.from('users').select('name').eq('id', caller.id).maybeSingle(),
        ]);
        if (parentMsg?.author_id && parentMsg.author_id !== caller.id) {
          await sendPushNotificationToUser(
            parentMsg.author_id,
            {
              title: `${sender?.name || 'Someone'} replied to your thread`,
              body: messageData.text || (messageData.image ? 'Sent an image' : 'Replied in chat'),
              url: `/chat/${messageData.communityId}/${messageData.channel}`,
              tag: `thread-${messageData.parentId}`,
            },
            'messages'
          );
        }
      } catch {}
    })();
  }
  
  // --- WhatsApp Broadcast (Outbound Sync) ---
  try {
    const { data: community } = await supabaseAdmin.from('communities').select('whatsapp_group').eq('id', messageData.communityId).maybeSingle();
    
    if (community?.whatsapp_group && process.env.WHATSAPP_ACCESS_TOKEN) {
      const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
      const WHATSAPP_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
      const targetGroupId = community.whatsapp_group;

      // 2. Fetch the sender's name to attribute the message
      const { data: user } = await supabaseAdmin.from('users').select('name').eq('id', messageData.authorId).single();
      const senderName = user?.name || 'A member';
      
      const whatsappPayload = {
        messaging_product: "whatsapp",
        recipient_type: "individual", // Changed to individual for standard Cloud API compatibility in MVP, would be group with Twilio or specialized Meta access
        to: targetGroupId,
        type: "text",
        text: { 
          body: `*${senderName}* (via More Community app):\n${messageData.text}` 
        }
      };

      // 3. Fire-and-forget the broadcast
      fetch(`https://graph.facebook.com/v17.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(whatsappPayload)
      }).catch(err => console.error('Failed to broadcast to WhatsApp:', err));
    }
  } catch (err) {
    console.error('Error in WhatsApp broadcast logic:', err);
  }

  return data;
}

export async function createCommunityAction(communityData, token) {
  if (!communityData?.name) throw new Error("Missing community data");
  const authUser = await verifyUser(token);
  const isAdmin = isAdminUser(authUser);
  const creatorId = isAdmin && communityData.creatorId ? communityData.creatorId : authUser.id;
  const requestedId = typeof communityData.id === 'string' && /^[a-z0-9][a-z0-9-]{1,78}$/i.test(communityData.id.trim())
    ? communityData.id.trim()
    : `${String(communityData.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'community'}-${randomBytes(3).toString('hex')}`;

  let safeTags = Array.isArray(communityData.tags) ? communityData.tags : [];
  let safeExternalLinks = Array.isArray(communityData.external_links) ? communityData.external_links : [];
  const requestedSettings = parseCommunitySettingsRow({ tags: safeTags, external_links: safeExternalLinks });
  const requestedParentId = String(
    communityData.parent_community_id || requestedSettings.parent_community_id || ''
  ).trim() || null;

  let parentToNotify = null;

  if (requestedParentId) {
    const { data: parentRow, error: parentErr } = await supabaseAdmin
      .from('communities')
      .select('id, name, leader_id, tags, external_links')
      .eq('id', requestedParentId)
      .maybeSingle();

    if (parentErr || !parentRow) {
      throw new Error('Parent network community not found.');
    }

    const parentSettings = parseCommunitySettingsRow(parentRow);
    const isParentOwnerOrAdmin = isAdmin || parentRow.leader_id === authUser.id;

    if (!isParentOwnerOrAdmin) {
      if (parentSettings.allow_chapters === false || parentSettings.chapters_invite_only) {
        throw new Error('This network only opens new chapters by invitation from Founding HQ.');
      }

      // Cap: max 1 pending chapter application per user per parent network
      const { data: existingMine } = await supabaseAdmin
        .from('communities')
        .select('id, tags, external_links')
        .eq('leader_id', creatorId);

      const alreadyPending = (existingMine || []).some((row) => {
        const s = parseCommunitySettingsRow(row);
        return s.parent_community_id === parentRow.id && s.chapter_status === 'pending_approval';
      });
      if (alreadyPending) {
        throw new Error('You already have a pending chapter application awaiting review for this network.');
      }
    }

    const parentDefaultRoyalty = Number.isFinite(Number(parentSettings.chapter_royalty))
      ? Math.min(25, Math.max(0, Math.round(Number(parentSettings.chapter_royalty))))
      : 5;
    const lockedStatus = isParentOwnerOrAdmin
      ? (requestedSettings.chapter_status === 'pending_approval' ? 'pending_approval' : 'approved')
      : 'pending_approval';
    const lockedRoyalty = isParentOwnerOrAdmin && Number.isFinite(Number(requestedSettings.chapter_royalty))
      ? Math.min(25, Math.max(0, Math.round(Number(requestedSettings.chapter_royalty))))
      : parentDefaultRoyalty;
    const cleanNote = String(
      communityData.chapter_application_note ?? requestedSettings.chapter_application_note ?? ''
    ).trim().slice(0, 500);

    // Keep chapter_application_note strictly OUT of public external_links (persisted in RLS-protected community_private_meta below)
    const packed = packCommunitySettingsRow(
      { tags: safeTags, external_links: safeExternalLinks },
      {
        parent_community_id: parentRow.id,
        chapter_status: lockedStatus,
        chapter_royalty: lockedRoyalty,
        umbrella_pli_covers_chapters: false,
        chapter_application_note: '',
      }
    );
    safeTags = packed.tags;
    safeExternalLinks = packed.external_links;
    communityData._privateChapterNote = cleanNote;

    if (!isParentOwnerOrAdmin && parentRow.leader_id) {
      parentToNotify = parentRow;
    }
  } else if (safeTags.some((t) => typeof t === 'string' && t.startsWith('__cfg:')) || safeExternalLinks.some((i) => i && i.__type === 'community_settings')) {
    const packed = packCommunitySettingsRow(
      { tags: safeTags, external_links: safeExternalLinks },
      {
        parent_community_id: null,
        chapter_status: 'approved',
      }
    );
    safeTags = packed.tags;
    safeExternalLinks = packed.external_links;
  }

  const { data, error } = await supabaseAdmin.from('communities').insert({
    id: requestedId,
    name: String(communityData.name).trim(),
    description: communityData.description || '',
    tags: safeTags,
    image: communityData.cover_image || communityData.image || `https://ui-avatars.com/api/?name=${encodeURIComponent(communityData.name)}&background=0D8B93&color=fff&size=512`,
    lat: communityData.lat || null,
    lng: communityData.lng || null,
    target_audience: communityData.target_audience || null,
    location_name: communityData.location_name || null,
    cost: communityData.cost || 'Free',
    activity_level: communityData.activity_level || 'Active',
    leader_id: creatorId,
    whatsapp_group: communityData.whatsapp_group || null,
    instagram_handle: communityData.instagram_handle || null,
    external_links: safeExternalLinks
  }).select().single();

  if (error) throw new Error(error.message);

  // Store private chapter application note in RLS-protected community_private_meta (never public external_links)
  if (communityData._privateChapterNote) {
    try {
      await supabaseAdmin.from('community_private_meta').upsert(
        {
          community_id: data.id,
          chapter_application_note: communityData._privateChapterNote,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'community_id' }
      );
    } catch (noteErr) {
      console.warn('[createCommunityAction] Could not save private chapter note:', noteErr?.message);
    }
  }

  // Notify Founding HQ immediately if someone applied for a chapter
  if (parentToNotify?.leader_id && parentToNotify.leader_id !== creatorId) {
    try {
      await supabaseAdmin.from('notifications').insert({
        user_id: parentToNotify.leader_id,
        type: 'chapter',
        title: `🏛️ New Chapter Application: ${data.name}`,
        message: `Someone applied to open "${data.name}" in your network. Review their note and approve or decline in Multi-Chapter HQ.`,
        link: `/dashboard?community=${encodeURIComponent(parentToNotify.id)}&tab=settings&section=chapters`,
        is_read: false,
      });
    } catch (hqNotifErr) {
      console.warn('Parent HQ chapter notification skipped:', hqNotifErr?.message);
    }
  }

  // Automatically make the creator a leader
  if (creatorId) {
    const { error: membershipError } = await supabaseAdmin.from('community_memberships').insert({
      community_id: data.id,
      user_id: creatorId,
      role: 'Leader'
    });
    
    if (membershipError) {
      console.error("Failed to add creator as leader:", membershipError);
    }
  }

  // Notify platform admins of the new group & send warm Leader Welcome Email
  try {
    const { data: creatorRow } = creatorId
      ? await supabaseAdmin.from('users').select('name').eq('id', creatorId).maybeSingle()
      : { data: null };
    const creatorName = creatorRow?.name || authUser?.user_metadata?.full_name || 'A member';
    await notifyPlatformAdmins({
      type: 'community',
      title: `🆕 New Group Created: ${data.name}`,
      message: `${creatorName} created "${data.name}". Tap to review details and verify the group.`,
      link: `/admin?tab=communities&community=${encodeURIComponent(data.id)}&q=${encodeURIComponent(data.name)}`,
      tag: `admin-new-group-${data.id}`,
    });

    if (authUser?.email) {
      await sendLeaderWelcomeEmail({
        to: authUser.email,
        name: creatorName,
        community: data,
      }).catch((e) => console.warn('Leader welcome email skipped:', e?.message));
    }
  } catch (adminNotifErr) {
    console.warn('Admin new-group notification skipped:', adminNotifErr?.message);
  }

  return data;
}

export async function joinCommunityAction(userId, communityId, token, options = {}) {
  try {
    if (!userId || !communityId) return { error: "Missing data" };
    const authedUser = await verifyUser(token, userId);
    const isAdmin = isAdminUser(authedUser);

    const { data: comm } = await supabaseAdmin
      .from('communities')
      .select('id, name, leader_id, visibility, is_private, require_approval, invite_code')
      .eq('id', communityId)
      .maybeSingle();

    if (!comm) return { error: "Community not found" };

    const vis = String(comm.visibility || (comm.is_private ? 'private' : 'public')).toLowerCase().trim();
    const isLeader = Boolean(isAdmin || comm.leader_id === userId);
    const providedInvite = String(options?.inviteCode || '').trim();
    const hasValidInvite = Boolean(
      providedInvite && comm.invite_code && providedInvite.toLowerCase() === String(comm.invite_code).trim().toLowerCase()
    );

    if (vis === 'invite-only' && !isLeader && !hasValidInvite) {
      return { error: "This community is invite-only. Ask the organiser for a private invite link to join." };
    }

    const { data: existingMem } = await supabaseAdmin
      .from('community_memberships')
      .select('user_id, community_id, role')
      .match({ user_id: userId, community_id: communityId })
      .maybeSingle();

    const needsApproval = !isLeader && !hasValidInvite && (Boolean(comm.require_approval) || vis === 'private');

    if (existingMem) {
      if (existingMem.role === 'Pending' && !needsApproval) {
        const { data: upgraded } = await supabaseAdmin
          .from('community_memberships')
          .update({ role: 'Member' })
          .match({ user_id: userId, community_id: communityId })
          .select()
          .single();
        return { data: upgraded || { ...existingMem, role: 'Member' }, pending: false };
      }
      return { data: existingMem, pending: existingMem.role === 'Pending' };
    }

    const assignedRole = needsApproval ? 'Pending' : 'Member';

    const { data, error } = await supabaseAdmin.from('community_memberships').insert({
      user_id: userId,
      community_id: communityId,
      role: assignedRole
    }).select().single();

    if (error) {
      if (error.code === '23505') {
        return { data: { user_id: userId, community_id: communityId, role: assignedRole }, pending: assignedRole === 'Pending' };
      }
      return { error: error.message };
    }

    // Server-side notification to community leaders & co-leaders
    try {
      const [{ data: memberUser }, { data: managers }] = await Promise.all([
        supabaseAdmin.from('users').select('name').eq('id', userId).maybeSingle(),
        supabaseAdmin.from('community_memberships').select('user_id, role').eq('community_id', communityId).in('role', ['Leader', 'Co-Leader']),
      ]);
      if (comm && communityId !== 'more-leaders-network') {
        const recipientIds = new Set();
        if (comm.leader_id) recipientIds.add(comm.leader_id);
        (managers || []).forEach(m => { if (m?.user_id) recipientIds.add(m.user_id); });
        recipientIds.delete(userId);

        if (recipientIds.size > 0) {
          const memberName = memberUser?.name || 'Someone';
          const notifs = Array.from(recipientIds).map(lid => ({
            user_id: lid,
            type: 'member',
            title: assignedRole === 'Pending' ? `🙋 Join Request for ${comm.name}` : `👋 New Member in ${comm.name}`,
            message: assignedRole === 'Pending'
              ? `${memberName} requested to join ${comm.name}. Approve or decline in your People tab.`
              : `${memberName} has joined ${comm.name}!`,
            link: `/dashboard?tab=people&community=${communityId}`,
            is_read: false,
          }));
          await supabaseAdmin.from('notifications').insert(notifs);
        }
      }
    } catch (notifErr) {
      console.warn('Could not notify leaders on member join:', notifErr?.message || notifErr);
    }

    return { data, pending: assignedRole === 'Pending' };
  } catch (err) {
    return { error: err.message };
  }
}

export async function respondCommunityJoinRequestAction(communityId, targetUserId, approve, token) {
  try {
    if (!communityId || !targetUserId) return { error: 'Missing community or member ID' };
    await verifyCommunityManager(token, communityId);

    const { data: comm } = await supabaseAdmin
      .from('communities')
      .select('id, name')
      .eq('id', communityId)
      .maybeSingle();

    if (approve) {
      const { error } = await supabaseAdmin
        .from('community_memberships')
        .update({ role: 'Member' })
        .match({ community_id: communityId, user_id: targetUserId });
      if (error) return { error: error.message };

      await supabaseAdmin.from('notifications').insert({
        user_id: targetUserId,
        type: 'member',
        title: `🎉 Welcome to ${comm?.name || 'the community'}!`,
        message: `Your request to join ${comm?.name || 'the group'} has been approved — you can now view events, photos, and chat.`,
        link: `/community/${communityId}`,
        is_read: false,
      });
      return { success: true, status: 'approved' };
    } else {
      const { error } = await supabaseAdmin
        .from('community_memberships')
        .delete()
        .match({ community_id: communityId, user_id: targetUserId, role: 'Pending' });
      if (error) return { error: error.message };

      await supabaseAdmin.from('notifications').insert({
        user_id: targetUserId,
        type: 'member',
        title: `Update on ${comm?.name || 'your join request'}`,
        message: `Your request to join ${comm?.name || 'this community'} was not approved this time.`,
        link: '/discover',
        is_read: false,
      });
      return { success: true, status: 'declined' };
    }
  } catch (err) {
    return { error: err.message };
  }
}

export async function ensureLeadersNetworkAction(token) {
  await verifyAdmin(token);
  const ALEX_USER_ID = 'a31edbf0-db87-4a32-b108-c13d365adbf8';
  const { error } = await supabaseAdmin.from('communities').upsert([{
    id: 'more-leaders-network',
    name: 'More Community Leaders Network',
    description: 'A private space for More Community leaders to collaborate, share tips, and organize cross-community events.',
    tags: ['leadership', 'network'],
    leader_id: ALEX_USER_ID,
    image: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80',
    activity_level: 'Active',
    location_name: 'Global',
    cost: 'Free for Leaders'
  }], { onConflict: 'id' });
  if (error) console.error('Failed to ensure Leaders Network:', error);

  // Ensure Alex is listed as Leader in community_memberships
  await supabaseAdmin.from('community_memberships').upsert([{
    community_id: 'more-leaders-network',
    user_id: ALEX_USER_ID,
    role: 'Leader'
  }], { onConflict: 'community_id,user_id' });
}

// Helper: notify all Leaders & Co-Leaders of a community
async function notifyCommunityManagers(communityId, { type, title, message, link }) {
  if (!communityId) return;
  try {
    const [{ data: comm }, { data: managers }] = await Promise.all([
      supabaseAdmin.from('communities').select('leader_id').eq('id', communityId).maybeSingle(),
      supabaseAdmin
        .from('community_memberships')
        .select('user_id')
        .eq('community_id', communityId)
        .in('role', ['Leader', 'Co-Leader']),
    ]);
    const recipients = new Set();
    if (comm?.leader_id) recipients.add(comm.leader_id);
    (managers || []).forEach((m) => { if (m.user_id) recipients.add(m.user_id); });
    if (recipients.size === 0) return;

    await supabaseAdmin.from('notifications').insert(
      Array.from(recipients).map((uid) => ({
        user_id: uid,
        type,
        title,
        message,
        link,
        is_read: false,
      }))
    );
  } catch (err) {
    console.warn('[CoHostNotify] Could not notify community managers:', err?.message || err);
  }
}

// Helper: split selected partner community IDs into auto-approved vs pending sign-off
async function partitionCoHostSelection(user, isAdmin, hostCommunityId, requestedIds = [], existingApproved = [], existingPending = []) {
  const cleanRequested = Array.from(new Set((Array.isArray(requestedIds) ? requestedIds : []).filter((cid) => cid && cid !== hostCommunityId)));
  const existingApprovedSet = new Set(Array.isArray(existingApproved) ? existingApproved : []);
  const existingPendingList = Array.isArray(existingPending) ? existingPending : [];
  // Preserve incoming partner requests (`req:...`) that are unrelated to host's invite selection
  const preservedPartnerRequests = existingPendingList.filter((entry) => typeof entry === 'string' && entry.startsWith('req:'));

  const approved = [];
  const pendingInvites = [];
  const newlyInvited = [];

  for (const cid of cleanRequested) {
    if (existingApprovedSet.has(cid)) {
      approved.push(cid);
      continue;
    }
    let canAutoApprove = Boolean(isAdmin);
    if (!canAutoApprove && user?.id) {
      const role = await getCommunityRole(user.id, cid);
      canAutoApprove = role === 'Leader' || role === 'Co-Leader';
    }
    if (canAutoApprove) {
      approved.push(cid);
    } else {
      pendingInvites.push(cid);
      if (!existingPendingList.includes(cid)) {
        newlyInvited.push(cid);
      }
    }
  }

  return {
    approved,
    pending: Array.from(new Set([...preservedPartnerRequests, ...pendingInvites])),
    newlyInvited,
  };
}

export async function createEventAction(eventData, token) {
  const { user, isAdmin } = await verifyCommunityManager(token, eventData.communityId);
  const db = getSupabaseClient(token);

  // Freeze event creation while a chapter application is still pending HQ approval or declined
  if (eventData.communityId && !isAdmin) {
    const { data: commRow } = await supabaseAdmin
      .from('communities')
      .select('id, tags, external_links')
      .eq('id', eventData.communityId)
      .maybeSingle();
    const commSettings = parseCommunitySettingsRow(commRow);
    if (
      commSettings.parent_community_id &&
      (commSettings.chapter_status === 'pending_approval' || commSettings.chapter_status === 'declined')
    ) {
      const { data: parentRow } = await supabaseAdmin
        .from('communities')
        .select('leader_id')
        .eq('id', commSettings.parent_community_id)
        .maybeSingle();
      if (parentRow?.leader_id !== user.id) {
        throw new Error(
          commSettings.chapter_status === 'declined'
            ? 'This chapter application was declined and cannot publish events.'
            : 'Your chapter application is awaiting Founding HQ approval before you can publish events.'
        );
      }
    }
  }

  // Ensure caller has Leader/Co-Leader membership in community_memberships so Postgres RLS allows the insert
  if (user?.id) {
    try {
      const { data: mem } = await db.from('community_memberships')
        .select('role')
        .match({ user_id: user.id, community_id: eventData.communityId })
        .maybeSingle();
      if (!mem || (mem.role !== 'Leader' && mem.role !== 'Co-Leader')) {
        await db.from('community_memberships').upsert([{
          community_id: eventData.communityId,
          user_id: user.id,
          role: isAdmin ? 'Co-Leader' : 'Leader'
        }], { onConflict: 'community_id,user_id' });
      }
    } catch (e) {
      console.warn('Membership sync in createEventAction:', e?.message || e);
    }
  }

  const cleanTitle = String(eventData.title).trim();

  // Prevent duplicate active events with the same title on the same date for the same community
  if (eventData.communityId && eventData.date && cleanTitle) {
    const { data: existingOnDate } = await db
      .from('events')
      .select('id, title, status')
      .eq('community_id', eventData.communityId)
      .eq('date', eventData.date)
      .neq('status', 'cancelled');

    const normalizedTitle = cleanTitle.toLowerCase();
    const hasDuplicate = (existingOnDate || []).some(
      (e) => String(e.title || '').trim().toLowerCase() === normalizedTitle
    );
    if (hasDuplicate) {
      throw new Error(`"${cleanTitle}" is already scheduled for this community on ${eventData.date}.`);
    }
  }

  const rawRequestedCohosts = Array.isArray(eventData.collabCommunityIds)
    ? eventData.collabCommunityIds
    : (Array.isArray(eventData.cohost_community_ids) ? eventData.cohost_community_ids : []);
  const { approved: approvedCohosts, pending: pendingCohosts, newlyInvited } = await partitionCoHostSelection(
    user,
    isAdmin,
    eventData.communityId,
    rawRequestedCohosts
  );

  const payload = {
    id: eventData.id || crypto.randomUUID(),
    community_id: eventData.communityId,
    title: cleanTitle,
    date: eventData.date,
    time: eventData.time,
    location: String(eventData.location).trim(),
    image: eventData.image || null,
    attendees: eventData.attendees || 0,
    description: eventData.description || '',
    status: eventData.status || 'published',
    max_capacity: eventData.maxCapacity ? parseInt(eventData.maxCapacity, 10) : null,
    ticket_price: eventData.ticketPrice != null ? Math.max(0, Number(eventData.ticketPrice)) : (eventData.ticket_price != null ? Math.max(0, Number(eventData.ticket_price)) : 0),
    cohost_community_ids: approvedCohosts,
    pending_cohost_community_ids: pendingCohosts,
    require_emergency_contact: Boolean(eventData.requireEmergencyContact ?? eventData.require_emergency_contact),
  };

  let { data, error } = await db.from('events').insert(payload).select().single();

  if (error && (error.message?.includes('require_emergency_contact') || error.code === '42703' || error.code === 'PGRST204')) {
    const fallbackPayload = { ...payload };
    delete fallbackPayload.require_emergency_contact;
    const retry = await db.from('events').insert(fallbackPayload).select().single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    console.error('Event creation failed:', error);
    throw new Error(error.message);
  }

  if (newlyInvited.length > 0) {
    const { data: hostComm } = await supabaseAdmin.from('communities').select('name').eq('id', eventData.communityId).maybeSingle();
    const hostName = hostComm?.name || 'A partner community';
    await Promise.all(
      newlyInvited.map((partnerId) =>
        notifyCommunityManagers(partnerId, {
          type: 'cohost_invite',
          title: `🤝 Co-Host Invite: ${cleanTitle}`,
          message: `${hostName} invited your community to co-host "${cleanTitle}" on ${eventData.date}. Accept or decline in your Leader Dashboard.`,
          link: `/dashboard?tab=events&community=${partnerId}`,
        })
      )
    );
  }

  return data;
}

export async function proposeEventAction(eventData, token) {
  const user = await verifyUser(token);
  const communityId = eventData?.communityId;
  if (!communityId) throw new Error('Missing community ID');

  const isAdmin = isAdminUser(user);

  // Verify the caller is a member (or leader/admin) of the target community
  const { data: comm } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id')
    .eq('id', communityId)
    .maybeSingle();
  if (!comm) throw new Error('Community not found');

  if (!isAdmin && comm.leader_id !== user.id) {
    const { data: mem } = await supabaseAdmin
      .from('community_memberships')
      .select('role')
      .match({ community_id: communityId, user_id: user.id })
      .maybeSingle();
    if (!mem || mem.role === 'Pending') {
      throw new Error('Join this community first before proposing an event.');
    }
  }

  // Resolve proposer's display name
  const { data: profile } = await supabaseAdmin
    .from('users')
    .select('name')
    .eq('id', user.id)
    .maybeSingle();
  const proposerName = profile?.name || eventData.proposerName || 'A member';

  const cleanTitle = String(eventData.title || '').replace(/^\[Proposal\]\s*/i, '').trim();
  if (!cleanTitle) throw new Error('Event title is required');

  const baseDesc = String(eventData.description || '').trim();
  const taggedDesc = `${baseDesc ? `${baseDesc}\n\n` : ''}Proposed by ${proposerName} [ProposedByUid:${user.id}]`;

  const payload = {
    id: crypto.randomUUID(),
    community_id: communityId,
    title: cleanTitle,
    date: eventData.date,
    time: eventData.time || '10:00',
    location: String(eventData.location || 'Local Area').trim(),
    image: eventData.image || null,
    attendees: 0,
    description: taggedDesc,
    status: 'proposed', // Always enforced server-side so members cannot self-publish
    max_capacity: null,
    ticket_price: 0,
    cohost_community_ids: [],
  };

  const { data, error } = await supabaseAdmin.from('events').insert(payload).select().single();
  if (error) {
    console.error('Event proposal failed:', error);
    throw new Error(error.message);
  }

  // Alert all Leaders & Co-Leaders of this community immediately via in-app notifications
  try {
    const { data: managers } = await supabaseAdmin
      .from('community_memberships')
      .select('user_id, role')
      .eq('community_id', communityId)
      .in('role', ['Leader', 'Co-Leader']);

    const recipientIds = new Set();
    if (comm.leader_id) recipientIds.add(comm.leader_id);
    (managers || []).forEach((m) => {
      if (m.user_id) recipientIds.add(m.user_id);
    });

    const notifications = Array.from(recipientIds).map((uid) => ({
      user_id: uid,
      type: 'event_proposal',
      title: `💡 New Event Proposal for ${comm.name}`,
      message: `${proposerName} proposed "${cleanTitle}" for ${eventData.date}${eventData.time ? ` at ${eventData.time}` : ''}. Review & publish in your Leader Dashboard.`,
      link: `/dashboard?tab=events&community=${communityId}`,
      is_read: false,
    }));

    if (notifications.length > 0) {
      await supabaseAdmin.from('notifications').insert(notifications);
    }
  } catch (notifErr) {
    console.warn('Could not notify leaders of event proposal:', notifErr?.message || notifErr);
  }

  return data;
}

export async function createEventsBatchAction(eventsData, token) {
  if (!Array.isArray(eventsData) || eventsData.length === 0) return [];
  if (eventsData.length > 52) {
    throw new Error("Batch limit exceeded: Maximum 52 events can be scheduled in a single batch.");
  }

  const communityId = eventsData[0].communityId;
  if (!communityId) throw new Error("Missing community ID for event batch");

  // Prevent cross-community batch injection
  if (eventsData.some(e => e.communityId !== communityId)) {
    throw new Error("Unauthorized: All events in a batch must belong to the same community.");
  }

  const { user, isAdmin } = await verifyCommunityManager(token, communityId);
  const db = getSupabaseClient(token);

  if (user?.id) {
    try {
      const { data: mem } = await db.from('community_memberships')
        .select('role')
        .match({ user_id: user.id, community_id: communityId })
        .maybeSingle();
      if (!mem || (mem.role !== 'Leader' && mem.role !== 'Co-Leader')) {
        await db.from('community_memberships').upsert([{
          community_id: communityId,
          user_id: user.id,
          role: isAdmin ? 'Co-Leader' : 'Leader'
        }], { onConflict: 'community_id,user_id' });
      }
    } catch (e) {
      console.warn('Membership sync in createEventsBatchAction:', e?.message || e);
    }
  }

  // Deduplicate within the incoming batch itself by (date, normalized title)
  const seenBatchKeys = new Set();
  const uniqueBatch = [];
  for (const eventData of eventsData) {
    if (!eventData.title || !eventData.date || !eventData.time || !eventData.location) {
      throw new Error("Invalid event data: title, date, time, and location are required.");
    }
    const cleanTitle = String(eventData.title).trim();
    const key = `${eventData.date}::${cleanTitle.toLowerCase()}`;
    if (seenBatchKeys.has(key)) continue;
    seenBatchKeys.add(key);
    uniqueBatch.push({ ...eventData, title: cleanTitle });
  }

  // Filter out any dates that already have an active event with the same title for this community
  const batchDates = Array.from(new Set(uniqueBatch.map((e) => e.date)));
  const { data: existingEvents } = await db
    .from('events')
    .select('id, date, title, status')
    .eq('community_id', communityId)
    .in('date', batchDates)
    .neq('status', 'cancelled');

  const existingKeys = new Set(
    (existingEvents || []).map((e) => `${e.date}::${String(e.title || '').trim().toLowerCase()}`)
  );

  const nonDuplicateBatch = uniqueBatch.filter(
    (e) => !existingKeys.has(`${e.date}::${e.title.toLowerCase()}`)
  );

  if (nonDuplicateBatch.length === 0) {
    throw new Error("All selected dates already have this event scheduled for this community.");
  }

  const payloads = [];
  const batchInvitedPartnerIds = new Set();
  for (const eventData of nonDuplicateBatch) {
    const rawRequestedCohosts = Array.isArray(eventData.collabCommunityIds)
      ? eventData.collabCommunityIds
      : (Array.isArray(eventData.cohost_community_ids) ? eventData.cohost_community_ids : []);
    const { approved: approvedCohosts, pending: pendingCohosts, newlyInvited } = await partitionCoHostSelection(
      user,
      isAdmin,
      communityId,
      rawRequestedCohosts
    );
    (newlyInvited || []).forEach((pid) => batchInvitedPartnerIds.add(pid));
    payloads.push({
      id: eventData.id || crypto.randomUUID(),
      community_id: communityId,
      title: eventData.title,
      date: eventData.date,
      time: eventData.time,
      location: String(eventData.location).trim(),
      image: eventData.image || null,
      attendees: eventData.attendees || 0,
      description: eventData.description || '',
      status: eventData.status || 'published',
      max_capacity: eventData.maxCapacity ? parseInt(eventData.maxCapacity, 10) : null,
      ticket_price: eventData.ticketPrice != null ? Math.max(0, Number(eventData.ticketPrice)) : (eventData.ticket_price != null ? Math.max(0, Number(eventData.ticket_price)) : 0),
      cohost_community_ids: approvedCohosts,
      pending_cohost_community_ids: pendingCohosts,
      require_emergency_contact: Boolean(eventData.requireEmergencyContact ?? eventData.require_emergency_contact),
    });
  }

  let { data, error } = await db.from('events').insert(payloads).select();

  if (error && (error.message?.includes('require_emergency_contact') || error.code === '42703' || error.code === 'PGRST204')) {
    const fallbackPayloads = payloads.map(({ require_emergency_contact, ...rest }) => rest);
    const retry = await db.from('events').insert(fallbackPayloads).select();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    console.error('Batch event creation failed:', error);
    throw new Error(error.message);
  }

  const createdList = data || [];
  if (batchInvitedPartnerIds.size > 0 && createdList.length > 0) {
    try {
      const { data: hostComm } = await supabaseAdmin.from('communities').select('name').eq('id', communityId).maybeSingle();
      const hostName = hostComm?.name || 'A partner community';
      const firstEv = createdList[0];
      const cleanSeriesTitle = firstEv?.title || 'a recurring event';
      const firstDate = firstEv?.date || '';
      await Promise.all(
        Array.from(batchInvitedPartnerIds).map((partnerId) =>
          notifyCommunityManagers(partnerId, {
            type: 'cohost_invite',
            title: `🤝 Co-Host Invite: ${cleanSeriesTitle}`,
            message: createdList.length > 1
              ? `${hostName} invited your community to co-host ${createdList.length} upcoming "${cleanSeriesTitle}" dates${firstDate ? ` (starting ${firstDate})` : ''}. Accept or decline in your Leader Dashboard.`
              : `${hostName} invited your community to co-host "${cleanSeriesTitle}" on ${firstDate}. Accept or decline in your Leader Dashboard.`,
            link: `/dashboard?tab=events&community=${partnerId}`,
          })
        )
      );
    } catch (notifyErr) {
      console.warn('Could not send batch co-host invite notifications:', notifyErr?.message || notifyErr);
    }
  }

  return createdList;
}

export async function leaveCommunityAction(userId, communityId, token) {
  try {
    if (!userId || !communityId) return { error: "Missing data" };
    await verifyUser(token, userId);

    const { error } = await supabaseAdmin.from('community_memberships')
      .delete()
      .eq('user_id', userId)
      .eq('community_id', communityId);

    if (error) return { error: error.message };
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
}

export async function flagCommunityAction(communityId, reason, token) {
  const user = await verifyUser(token);
  const db = getSupabaseClient(token);
  
  const { error } = await db.from('communities').update({
    is_flagged: true,
    flag_reason: reason || 'Flagged by user'
  }).eq('id', communityId);
  
  if (error && !(error.message?.includes('column') || error.code === '42703' || error.code === 'PGRST204')) {
    throw new Error(error.message);
  }

  // Persist into shared admin safety reports queue & alert platform admins
  try {
    const [{ data: comm }, { data: reporter }] = await Promise.all([
      supabaseAdmin.from('communities').select('id, name').eq('id', communityId).maybeSingle(),
      supabaseAdmin.from('users').select('id, name').eq('id', user.id).maybeSingle(),
    ]);
    await appendSafetyReport(
      {
        targetType: 'community',
        targetId: communityId,
        targetName: comm?.name || communityId,
        communityId,
        reporterId: user.id,
        reporterName: reporter?.name || user.email || 'Member',
        reason: reason || 'Flagged by user',
      },
      user.id
    );
  } catch (reportErr) {
    console.error('Could not record community safety report:', reportErr);
  }

  return true;
}

async function handleWaitlistBackfillAfterSpotFreed(eventId) {
  try {
    // Try atomic Postgres RPC (FOR UPDATE SKIP LOCKED + +1 seat count) first to prevent double-promotions
    let promotedUserId = null;
    let actionTaken = null;
    let evMeta = null;

    if (hasValidServiceKey) {
      const { data: rpcRows, error: rpcErr } = await supabaseAdmin.rpc('promote_next_waitlist_attendee', {
        p_event_id: eventId,
      });
      if (!rpcErr) {
        const firstRow = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
        if (!firstRow?.promoted_user_id) return null;
        promotedUserId = firstRow.promoted_user_id;
        actionTaken = firstRow.action_taken;
        evMeta = {
          title: firstRow.event_title,
          date: firstRow.event_date,
          time: firstRow.event_time,
          ticket_price: firstRow.ticket_price,
        };
      }
    }

    // Fallback when running without service_role or before RPC exists
    if (!promotedUserId) {
      const { data: ev } = await supabaseAdmin
        .from('events')
        .select('id, title, date, time, max_capacity, ticket_price, status')
        .eq('id', eventId)
        .maybeSingle();
      if (!ev || ev.status === 'cancelled' || ev.status === 'proposed') return null;

      const maxCap = Number(ev.max_capacity || 0);
      if (maxCap <= 0) return null;

      const { data: allRsvps } = await supabaseAdmin
        .from('event_rsvps')
        .select('user_id, status, guest_name, created_at')
        .eq('event_id', eventId);

      const usedSeats = (allRsvps || [])
        .filter((r) => r.status === 'going' || r.status === 'checked_in')
        .reduce((sum, r) => sum + (r.guest_name && String(r.guest_name).trim() ? 2 : 1), 0);
      const freeSeats = maxCap - usedSeats;
      if (freeSeats <= 0) return null;

      const waitlisted = (allRsvps || [])
        .filter((r) => {
          if (r.status !== 'waitlist' || !r.user_id) return false;
          const partySeats = r.guest_name && String(r.guest_name).trim() ? 2 : 1;
          return partySeats <= freeSeats;
        })
        .sort((a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime());

      const nextPerson = waitlisted[0];
      if (!nextPerson?.user_id) return null;

      promotedUserId = nextPerson.user_id;
      evMeta = ev;
      const isPaid = Number(ev.ticket_price || 0) > 0;
      if (!isPaid) {
        await supabaseAdmin
          .from('event_rsvps')
          .update({ status: 'going' })
          .match({ event_id: eventId, user_id: promotedUserId });
        actionTaken = 'promoted';
      } else {
        actionTaken = 'spot_opened_paid';
      }
    }

    const sendWaitlistEmailSafe = async (autoConfirmed) => {
      try {
        const [{ data: fullEvent }, { data: userRow }] = await Promise.all([
          supabaseAdmin
            .from('events')
            .select('id, title, date, time, location, community_id')
            .eq('id', eventId)
            .maybeSingle(),
          supabaseAdmin
            .from('users')
            .select('name, bio, interests')
            .eq('id', promotedUserId)
            .maybeSingle(),
        ]);
        const targetEv = fullEvent || evMeta;
        let recipientEmail = extractInternalEmail(userRow);
        if (!recipientEmail && hasValidServiceKey) {
          const { data: indexedEmail } = await supabaseAdmin.rpc('get_user_email_by_id', {
            p_user_id: promotedUserId,
          });
          if (indexedEmail) {
            recipientEmail = String(indexedEmail).trim();
          } else if (!String(promotedUserId).startsWith('guest_')) {
            const { data: authData } = await supabaseAdmin.auth.admin.getUserById(promotedUserId);
            recipientEmail = authData?.user?.email || '';
          }
        }
        if (!recipientEmail) return;
        let comm = null;
        if (targetEv?.community_id) {
          const { data: cRow } = await supabaseAdmin
            .from('communities')
            .select('id, name')
            .eq('id', targetEv.community_id)
            .maybeSingle();
          comm = cRow || null;
        }
        await sendWaitlistSpotEmail({
          to: recipientEmail,
          name: userRow?.name || 'friend',
          event: targetEv,
          community: comm,
          autoConfirmed,
        });
      } catch (mailErr) {
        console.warn('Waitlist email notification skipped:', mailErr?.message || mailErr);
      }
    };

    if (actionTaken === 'promoted') {
      const title = `🎉 You're In! Spot Opened for ${evMeta.title}`;
      const message = `A spot opened up and you've been automatically moved off the waitlist for ${evMeta.title} (${evMeta.date || 'upcoming'}). Your Event Pass is ready!`;
      const link = `/events/${eventId}?prompt=pass`;

      await supabaseAdmin.from('notifications').insert({
        user_id: promotedUserId,
        type: 'rsvp',
        title,
        message,
        link,
        is_read: false,
      });
      await sendPushNotificationToUser(
        promotedUserId,
        {
          title,
          body: message,
          url: link,
          tag: `waitlist-promoted-${eventId}`,
          actions: [
            { action: 'pass', title: '🎟️ My Event Pass' },
            { action: 'open', title: 'View Event' },
          ],
          actionUrls: {
            pass: link,
            open: `/events/${eventId}`,
          },
        },
        'reminders'
      );
      await sendWaitlistEmailSafe(true);
      return { promotedUserId, autoConfirmed: true };
    } else {
      const title = `⚡ Spot Opened for ${evMeta.title}!`;
      const message = `You're #1 on the waitlist and a spot just opened for ${evMeta.title}. Tap now to claim your ticket!`;
      const link = `/events/${eventId}`;

      await supabaseAdmin.from('notifications').insert({
        user_id: promotedUserId,
        type: 'rsvp',
        title,
        message,
        link,
        is_read: false,
      });
      await sendPushNotificationToUser(
        promotedUserId,
        {
          title,
          body: message,
          url: link,
          tag: `waitlist-open-${eventId}`,
        },
        'reminders'
      );
      await sendWaitlistEmailSafe(false);
      return { promotedUserId, autoConfirmed: false };
    }
  } catch (err) {
    console.warn('Waitlist backfill skipped:', err?.message || err);
    return null;
  }
}

export async function rsvpToEventAction(userId, eventId, status, ticketType, referredBy, token, metadata = {}) {
  if (!userId || !eventId) throw new Error("Missing data");
  const authUser = await verifyUser(token, userId);
  const callerIsAdmin = isAdminUser(authUser);

  const allowedStatuses = new Set(['going', 'waitlist', 'pending_approval', 'declined', 'not_going']);
  if (!allowedStatuses.has(status)) {
    throw new Error("Invalid RSVP status");
  }

  // Load event + prior RSVP so we can enforce paid tickets, capacity, approval, visibility, and waitlist backfill
  const [{ data: ev }, { data: prevRsvp }] = await Promise.all([
    supabaseAdmin
      .from('events')
      .select('id, title, community_id, status, ticket_price, max_capacity, description, cohost_community_ids, require_emergency_contact')
      .eq('id', eventId)
      .maybeSingle(),
    supabaseAdmin
      .from('event_rsvps')
      .select('status, payment_status, ticket_type')
      .match({ user_id: userId, event_id: eventId })
      .maybeSingle(),
  ]);

  if (!ev) throw new Error("Event not found");
  const wasGoing = prevRsvp?.status === 'going' || prevRsvp?.status === 'checked_in';
  const wasPaid = prevRsvp?.payment_status === 'paid';

  if (status === 'not_going') {
    if (wasPaid) {
      // Soft-cancel paid RSVPs so Stripe payment_status & stripe_session_id remain intact for refunds
      const { error } = await supabaseAdmin
        .from('event_rsvps')
        .update({ status: 'declined' })
        .match({ user_id: userId, event_id: eventId });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from('event_rsvps')
        .delete()
        .match({ user_id: userId, event_id: eventId });
      if (error) throw new Error(error.message);
    }
    if (wasGoing) {
      await handleWaitlistBackfillAfterSpotFreed(eventId);
    }
    return true;
  }

  let effectiveStatus = status;
  let effectiveTicketType = ticketType === 'cash_on_arrival' ? 'cash_on_arrival' : (wasPaid ? prevRsvp.ticket_type : 'free');

  if (status !== 'declined') {
    if (ev.status && ev.status !== 'published') {
      throw new Error("RSVPs are closed for this event.");
    }

    const { data: comm } = await supabaseAdmin
      .from('communities')
      .select('id, visibility, is_private, is_banned')
      .eq('id', ev.community_id)
      .maybeSingle();

    if (comm?.is_banned) {
      throw new Error("This community is currently unavailable.");
    }

    const isRestrictedCommunity = Boolean(comm && (comm.visibility === 'private' || comm.visibility === 'invite-only' || comm.is_private));
    let callerIsManager = callerIsAdmin;
    if (!callerIsAdmin) {
      const commIdsToCheck = [ev.community_id, ...(Array.isArray(ev.cohost_community_ids) ? ev.cohost_community_ids : [])].filter(Boolean);
      const roles = await Promise.all(commIdsToCheck.map((cid) => getCommunityRole(userId, cid)));
      callerIsManager = roles.some((r) => r === 'Leader' || r === 'Co-Leader');
      const isActiveMember = roles.some((r) => r && r !== 'Pending');
      if (isRestrictedCommunity && !isActiveMember) {
        throw new Error("Join this private community first before RSVPing to its events.");
      }
    }

    const ticketPrice = Number(ev.ticket_price || 0);
    if (ticketPrice > 0 && effectiveStatus === 'going' && !wasPaid && effectiveTicketType !== 'cash_on_arrival' && !callerIsManager) {
      throw new Error("Paid tickets require completing checkout first.");
    }

    const requiresApproval = Boolean(ev.description && ev.description.includes('[Host Approval Required]'));
    if (requiresApproval && effectiveStatus === 'going' && !wasGoing && !callerIsManager) {
      effectiveStatus = 'pending_approval';
    }

    const requiresEmergencyContact = Boolean(
      ev.require_emergency_contact || (ev.description && ev.description.includes('[Emergency Contact Required]'))
    );
    const cleanEcName = String(metadata?.emergencyContactName || '').trim().slice(0, 120);
    const cleanEcPhone = String(metadata?.emergencyContactPhone || '').trim().slice(0, 40);

    if (requiresEmergencyContact && effectiveStatus !== 'declined') {
      if (cleanEcName && cleanEcPhone) {
        if (cleanEcPhone.replace(/[^0-9+]/g, '').length < 6) {
          throw new Error("Please enter a valid emergency contact phone number.");
        }
      } else {
        const [{ data: existingEventEc }, { data: userProfileEc }] = await Promise.all([
          supabaseAdmin
            .from('event_rsvp_emergency_contacts')
            .select('contact_name, contact_phone')
            .match({ event_id: eventId, user_id: userId })
            .maybeSingle(),
          supabaseAdmin
            .from('users')
            .select('emergency_contact_name, emergency_contact_phone')
            .eq('id', userId)
            .maybeSingle(),
        ]);
        const fallbackName = existingEventEc?.contact_name || userProfileEc?.emergency_contact_name || '';
        const fallbackPhone = existingEventEc?.contact_phone || userProfileEc?.emergency_contact_phone || '';
        if (!fallbackName || !fallbackPhone) {
          throw new Error("Please add an emergency contact name and phone number to RSVP for this event.");
        }
        if (!existingEventEc) {
          try {
            await supabaseAdmin.from('event_rsvp_emergency_contacts').upsert(
              {
                event_id: eventId,
                user_id: userId,
                contact_name: String(fallbackName).trim().slice(0, 120),
                contact_phone: String(fallbackPhone).trim().slice(0, 40),
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'event_id,user_id' }
            );
          } catch (ecFallbackErr) {
            console.warn('Emergency contact fallback save warning:', ecFallbackErr?.message || ecFallbackErr);
          }
        }
      }
    }

    if (cleanEcName && cleanEcPhone) {
      try {
        await supabaseAdmin.from('event_rsvp_emergency_contacts').upsert(
          {
            event_id: eventId,
            user_id: userId,
            contact_name: cleanEcName,
            contact_phone: cleanEcPhone,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'event_id,user_id' }
        );
        if (metadata?.saveEmergencyToProfile !== false) {
          await supabaseAdmin
            .from('users')
            .update({
              emergency_contact_name: cleanEcName,
              emergency_contact_phone: cleanEcPhone,
            })
            .eq('id', userId);
        }
      } catch (ecErr) {
        console.warn('Emergency contact persistence warning:', ecErr?.message || ecErr);
      }
    }

    if (ev.max_capacity && Number(ev.max_capacity) > 0 && effectiveStatus === 'going' && !wasGoing) {
      const { data: goingRows } = await supabaseAdmin
        .from('event_rsvps')
        .select('user_id, guest_name')
        .eq('event_id', eventId)
        .in('status', ['going', 'checked_in'])
        .neq('user_id', userId);
      const usedSeats = (goingRows || []).reduce(
        (sum, r) => sum + (r.guest_name && String(r.guest_name).trim() ? 2 : 1),
        0
      );
      const requestedSeats = metadata?.guestName && String(metadata.guestName).trim() ? 2 : 1;
      if (usedSeats + requestedSeats > Number(ev.max_capacity)) {
        effectiveStatus = 'waitlist';
      }
    }
  }

  const rsvpData = {
    user_id: userId,
    event_id: eventId,
    status: effectiveStatus
  };
  if (effectiveTicketType) rsvpData.ticket_type = effectiveTicketType;
  if (referredBy && referredBy !== userId) rsvpData.referred_by = referredBy;
  if (metadata.guestName) rsvpData.guest_name = metadata.guestName;
  if (metadata.answer) rsvpData.answer = metadata.answer;
  
  let { error } = await supabaseAdmin.from('event_rsvps').upsert([rsvpData], { onConflict: 'event_id,user_id' });
  
  // Fallback if Postgres schema doesn't have custom columns yet: pack into referred_by safely
  if (error && (error.message?.includes('guest_name') || error.message?.includes('answer'))) {
    const fallbackRsvp = {
      user_id: userId,
      event_id: eventId,
      status: effectiveStatus
    };
    if (effectiveTicketType) fallbackRsvp.ticket_type = effectiveTicketType;
    const metaParts = [];
    if (referredBy && referredBy !== userId && !referredBy.startsWith('meta:')) metaParts.push(`ref:${referredBy}`);
    if (metadata.guestName) metaParts.push(`guest:${metadata.guestName}`);
    if (metadata.answer) metaParts.push(`ans:${metadata.answer}`);
    
    fallbackRsvp.referred_by = metaParts.length > 0 ? `meta:${metaParts.join(';;')}` : (referredBy && referredBy !== userId ? referredBy : null);
    
    const retry = await supabaseAdmin.from('event_rsvps').upsert([fallbackRsvp], { onConflict: 'event_id,user_id' });
    if (retry.error) throw new Error(retry.error.message);
  } else if (error) {
    throw new Error(error.message);
  }

  // If someone switched from Going -> Declined ("Can't Go"), backfill waitlist automatically!
  if (wasGoing && effectiveStatus === 'declined') {
    await handleWaitlistBackfillAfterSpotFreed(eventId);
    return true;
  }

  // Don't send a "New RSVP" leader notification when someone simply taps "Can't Go"
  if (effectiveStatus === 'declined') {
    return true;
  }

  // Server-side notification to event community leaders on positive RSVP / approval request
  try {
    const { data: rsvpUser } = await supabaseAdmin.from('users').select('name').eq('id', userId).maybeSingle();
    if (ev?.community_id) {
      const [{ data: comm }, { data: managers }] = await Promise.all([
        supabaseAdmin.from('communities').select('leader_id').eq('id', ev.community_id).maybeSingle(),
        supabaseAdmin.from('community_memberships').select('user_id, role').eq('community_id', ev.community_id).in('role', ['Leader', 'Co-Leader']),
      ]);
      const recipientIds = new Set();
      if (comm?.leader_id) recipientIds.add(comm.leader_id);
      (managers || []).forEach(m => { if (m?.user_id) recipientIds.add(m.user_id); });
      recipientIds.delete(userId);

      if (recipientIds.size > 0) {
        const attendeeName = rsvpUser?.name || 'A member';
        const guestNote = metadata?.guestName ? ` (with guest ${metadata.guestName})` : '';
        const isApprovalReq = effectiveStatus === 'pending_approval';
        const isWaitlist = effectiveStatus === 'waitlist';
        const notifTitle = isApprovalReq
          ? `⏳ Approval Request: ${ev.title}`
          : isWaitlist
          ? `📋 Waitlist Joined: ${ev.title}`
          : `🎫 New RSVP for ${ev.title}`;
        const notifMsg = isApprovalReq
          ? `${attendeeName} requested approval to join "${ev.title}"${guestNote}. Review on the event page.`
          : isWaitlist
          ? `${attendeeName} joined the waitlist for "${ev.title}"${guestNote}.`
          : `${attendeeName} booked a spot for "${ev.title}"${guestNote}!`;

        const notifs = Array.from(recipientIds).map(lid => ({
          user_id: lid,
          type: 'rsvp',
          title: notifTitle,
          message: notifMsg,
          link: `/events/${eventId}`,
          is_read: false,
        }));
        await supabaseAdmin.from('notifications').insert(notifs);
      }
    }
  } catch (notifErr) {
    console.warn('Could not notify leaders on RSVP:', notifErr?.message || notifErr);
  }
  return true;
}

export async function addEventPhotoAction(eventId, photoUrlOrUrls, token) {
  const incomingUrls = (Array.isArray(photoUrlOrUrls) ? photoUrlOrUrls : [photoUrlOrUrls])
    .filter((u) => typeof u === 'string' && u.trim().length > 0);
  if (!eventId || incomingUrls.length === 0) throw new Error("Missing parameters");
  const authUser = await verifyUser(token);
  const db = hasValidServiceKey ? supabaseAdmin : getSupabaseClient(token);

  const { data: event, error: fetchErr } = await db
    .from('events')
    .select('gallery_images, community_id, cohost_community_ids')
    .eq('id', eventId)
    .maybeSingle();

  if (fetchErr) throw new Error(fetchErr.message);
  if (!event) throw new Error("Event not found");

  // Enforce: Only confirmed attendees (going / checked_in) or Leaders / Co-Leaders / Admins can upload event media
  if (!isAdminUser(authUser)) {
    const commIds = [
      event.community_id,
      ...(Array.isArray(event.cohost_community_ids) ? event.cohost_community_ids : []),
    ].filter(Boolean);
    const roles = await Promise.all(commIds.map(cid => getCommunityRole(authUser.id, cid, db)));
    const isManager = roles.some(r => r === 'Leader' || r === 'Co-Leader');

    if (!isManager) {
      const { data: rsvp } = await db
        .from('event_rsvps')
        .select('status, checked_in')
        .match({ event_id: eventId, user_id: authUser.id })
        .maybeSingle();
      const didAttend = Boolean(rsvp && (rsvp.status === 'going' || rsvp.status === 'checked_in' || rsvp.checked_in));
      if (!didAttend) {
        throw new Error("Only confirmed event attendees and group leaders can add photos or videos to this event.");
      }
    }
  }

  const currentGallery = Array.isArray(event.gallery_images) ? event.gallery_images : [];
  const updatedGallery = [...currentGallery, ...incomingUrls];

  const { error } = await db
    .from('events')
    .update({ gallery_images: updatedGallery })
    .eq('id', eventId);

  if (error) throw new Error(error.message);
  return updatedGallery;
}

/**
 * Verify caller is a Platform Admin, Primary Host Leader/Co-Leader, OR Approved Co-Host Partner Leader/Co-Leader.
 */
async function verifyEventManager(token, event, { allowCoHost = true } = {}) {
  const user = await verifyUser(token);
  const isAdmin = isAdminUser(user);
  if (isAdmin) return { user, isAdmin: true, isPrimaryHost: true, isCoHost: false };

  const primaryRole = await getCommunityRole(user.id, event.community_id, supabaseAdmin);
  if (primaryRole === 'Leader' || primaryRole === 'Co-Leader' || (event.host_id && event.host_id === user.id)) {
    return { user, isAdmin: false, isPrimaryHost: true, isCoHost: false };
  }

  if (allowCoHost && Array.isArray(event.cohost_community_ids) && event.cohost_community_ids.length > 0) {
    for (const partnerCid of event.cohost_community_ids) {
      if (!partnerCid) continue;
      const partnerRole = await getCommunityRole(user.id, partnerCid, supabaseAdmin);
      if (partnerRole === 'Leader' || partnerRole === 'Co-Leader') {
        return { user, isAdmin: false, isPrimaryHost: false, isCoHost: true };
      }
    }
  }

  throw new Error("Forbidden: Only event hosts, approved co-host leaders, or admins can perform this action");
}

export async function updateAttendeeStatusAction(eventId, attendeeUserId, newStatus, token) {
  if (!eventId || !attendeeUserId || !newStatus) throw new Error("Missing parameters");
  const allowedStatuses = new Set(['going', 'pending_approval', 'waitlist', 'declined', 'checked_in']);
  if (!allowedStatuses.has(newStatus)) throw new Error("Invalid attendee status");

  const [{ data: event }, { data: prevRsvp }] = await Promise.all([
    supabaseAdmin
      .from('events')
      .select('id, title, community_id, cohost_community_ids')
      .eq('id', eventId)
      .maybeSingle(),
    supabaseAdmin
      .from('event_rsvps')
      .select('status')
      .match({ user_id: attendeeUserId, event_id: eventId })
      .maybeSingle(),
  ]);

  if (!event) throw new Error("Event not found");
  const { user: hostUser } = await verifyEventManager(token, event, { allowCoHost: true });
  const wasGoing = prevRsvp?.status === 'going' || prevRsvp?.status === 'checked_in';

  const { error } = await supabaseAdmin
    .from('event_rsvps')
    .upsert([{
      user_id: attendeeUserId,
      event_id: eventId,
      status: newStatus
    }], { onConflict: 'event_id,user_id' });

  if (error) throw new Error(error.message);

  if (wasGoing && (newStatus === 'declined' || newStatus === 'waitlist')) {
    await handleWaitlistBackfillAfterSpotFreed(eventId);
  }

  // Notify attendee when their request is approved or declined
  if (attendeeUserId !== hostUser.id && (newStatus === 'going' || newStatus === 'declined')) {
    try {
      const isApproved = newStatus === 'going';
      const notifTitle = isApproved
        ? `✅ Spot Approved: ${event.title || 'Community Event'}`
        : `RSVP Update: ${event.title || 'Community Event'}`;
      const notifMsg = isApproved
        ? `Your request to join "${event.title}" has been approved by the host! Tap to view your pass and exact meeting point.`
        : `The host was unable to approve your request for "${event.title}" this time.`;
      const link = `/events/${eventId}`;

      await supabaseAdmin.from('notifications').insert({
        user_id: attendeeUserId,
        type: 'rsvp',
        title: notifTitle,
        message: notifMsg,
        link,
        is_read: false,
      });

      if (isApproved) {
        await sendPushNotificationToUser(attendeeUserId, {
          title: notifTitle,
          body: notifMsg,
          url: link,
        }).catch(() => {});
      }
    } catch (e) {
      console.warn('Could not notify attendee of status update:', e?.message || e);
    }
  }

  return true;
}

export async function checkInAttendeeAction(eventId, targetUserId, checkedIn = true, token, options = {}) {
  if (!eventId || !targetUserId) throw new Error("Missing event or attendee ID");
  const caller = await verifyUser(token);
  const collectCash = Boolean(options?.collectCash);

  const { data: event } = await supabaseAdmin
    .from('events')
    .select('id, community_id, cohost_community_ids, ticket_price, status, max_capacity, description, require_emergency_contact')
    .eq('id', eventId)
    .maybeSingle();
  if (!event) throw new Error("Event not found");

  const isSelfCheckIn = caller.id === targetUserId && !collectCash;
  let isManager = false;
  try {
    await verifyEventManager(token, event, { allowCoHost: true });
    isManager = true;
  } catch {
    isManager = false;
  }

  if (!isManager && !isSelfCheckIn) {
    throw new Error("Forbidden: Only event hosts or approved co-host leaders can check in other attendees or record cash payments.");
  }

  if (!isManager && isSelfCheckIn) {
    if (event.status && event.status !== 'published') {
      throw new Error("Check-in is closed for this event.");
    }
    const { data: existing } = await supabaseAdmin
      .from('event_rsvps')
      .select('status, payment_status, ticket_type')
      .match({ event_id: eventId, user_id: targetUserId })
      .maybeSingle();
    const ticketPrice = Number(event.ticket_price || 0);
    const hasPaidOrCash = existing?.payment_status === 'paid' || existing?.ticket_type === 'cash_on_arrival';
    if (ticketPrice > 0 && !hasPaidOrCash) {
      throw new Error("Please complete your ticket booking before checking in.");
    }
    if (existing?.status === 'pending_approval' || existing?.status === 'waitlist') {
      throw new Error("Your RSVP must be confirmed before checking in.");
    }

    const alreadyConfirmed = existing?.status === 'going' || existing?.status === 'checked_in';
    if (!alreadyConfirmed) {
      // Self-service door QR check-in without a prior confirmed RSVP must satisfy ALL standard RSVP gates
      if (event.description && event.description.includes('[Host Approval Required]')) {
        throw new Error("This event requires host approval before you can check in.");
      }
      if (event.community_id) {
        const { data: commRow } = await supabaseAdmin
          .from('communities')
          .select('id, is_private, visibility, is_banned, leader_id, external_links')
          .eq('id', event.community_id)
          .maybeSingle();
        if (commRow?.is_banned) throw new Error("This community is currently unavailable.");
        const isPrivateComm = Boolean(
          commRow && (commRow.is_private || commRow.visibility === 'private' || commRow.visibility === 'invite-only')
        );
        if (isPrivateComm && commRow.leader_id !== caller.id && !isAdminUser(caller)) {
          const checkIds = [event.community_id, ...(Array.isArray(event.cohost_community_ids) ? event.cohost_community_ids : [])].filter(Boolean);
          const { data: mems } = await supabaseAdmin
            .from('community_memberships')
            .select('role')
            .eq('user_id', caller.id)
            .in('community_id', checkIds);
          if (!(mems || []).some((m) => m.role && String(m.role).toLowerCase() !== 'pending')) {
            throw new Error("Join this private community before checking in to its events.");
          }
        }
        const commLinks = Array.isArray(commRow?.external_links) ? commRow.external_links : [];
        const commSettings = commLinks.find((i) => i && i.__type === 'community_settings') || {};
        const enabledMods = Array.isArray(commSettings.enabled_modules) ? commSettings.enabled_modules : [];
        if (commSettings.require_waiver || enabledMods.includes('waiver')) {
          const { data: sig } = await supabaseAdmin
            .from('community_waiver_signatures')
            .select('user_id')
            .match({ community_id: event.community_id, user_id: caller.id })
            .maybeSingle();
          if (!sig) {
            throw new Error("Please sign the club safety waiver on the event page before checking in.");
          }
        }
      }
      if (event.require_emergency_contact || (event.description && event.description.includes('[Emergency Contact Required]'))) {
        const { data: ec } = await supabaseAdmin
          .from('event_rsvp_emergency_contacts')
          .select('user_id')
          .match({ event_id: eventId, user_id: caller.id })
          .maybeSingle();
        if (!ec) {
          throw new Error("Please add an emergency contact on the event page before checking in.");
        }
      }
      if (event.max_capacity && Number(event.max_capacity) > 0) {
        const { count: goingCount } = await supabaseAdmin
          .from('event_rsvps')
          .select('user_id', { count: 'exact', head: true })
          .eq('event_id', eventId)
          .in('status', ['going', 'checked_in']);
        if ((goingCount || 0) >= Number(event.max_capacity)) {
          throw new Error("This event is at full capacity. Please ask the host at the door.");
        }
      }
    }
  }

  const payload = {
    event_id: eventId,
    user_id: targetUserId,
    status: 'going',
    checked_in: Boolean(checkedIn),
    ...(collectCash && isManager ? { payment_status: 'paid', ticket_type: 'paid' } : {}),
  };

  const { error } = await supabaseAdmin
    .from('event_rsvps')
    .upsert([payload], { onConflict: 'event_id,user_id' });

  if (error) throw new Error(error.message);
  return { success: true, checkedIn: Boolean(checkedIn), collectCash: Boolean(collectCash && isManager) };
}

const ALLOWED_IMAGE_EXT_MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
};

const ALLOWED_VIDEO_EXT_MIME = {
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
};

export async function uploadImageAction(formData, token) {
  const authUser = await verifyUser(token);
  const file = formData.get('file');
  if (!file) throw new Error("No file provided");

  const filename = String(file.name || 'image.webp');
  const rawExt = filename.includes('.') ? filename.split('.').pop().toLowerCase() : 'webp';
  const fileExt = ALLOWED_IMAGE_EXT_MIME[rawExt] ? rawExt : null;
  const declaredType = String(file.type || '').toLowerCase();
  if (!fileExt || (declaredType && (!declaredType.startsWith('image/') || declaredType.includes('svg')))) {
    throw new Error("Unsupported image type. Please upload JPG, PNG, WebP, GIF, HEIC, or AVIF.");
  }

  const arrayBuffer = await file.arrayBuffer();
  if (arrayBuffer.byteLength > 10 * 1024 * 1024) {
    throw new Error("Image too large (maximum 10MB).");
  }
  const buffer = Buffer.from(arrayBuffer);
  const safeContentType = ALLOWED_IMAGE_EXT_MIME[fileExt];
  const fileName = `${authUser.id}/${Date.now()}-${randomBytes(4).toString('hex')}.${fileExt}`;

  const db = getSupabaseClient(token);
  const { error } = await db.storage
    .from('uploads')
    .upload(fileName, buffer, {
      contentType: safeContentType,
      cacheControl: '3600',
      upsert: false
    });

  if (error) throw new Error(error.message);

  const { data: publicData } = db.storage
    .from('uploads')
    .getPublicUrl(fileName);

  return publicData.publicUrl;
}

export async function uploadVideoAction(formData, token) {
  const authUser = await verifyUser(token);
  const file = formData.get('file');
  if (!file) throw new Error("No file provided");

  const filename = String(file.name || 'video.mp4');
  const rawExt = filename.includes('.') ? filename.split('.').pop().toLowerCase() : '';
  const fileExt = ALLOWED_VIDEO_EXT_MIME[rawExt] ? rawExt : null;
  const declaredType = String(file.type || '').toLowerCase();
  if (!fileExt || (declaredType && !Object.values(ALLOWED_VIDEO_EXT_MIME).includes(declaredType))) {
    throw new Error("Unsupported video type. Please upload MP4, MOV, or WebM.");
  }

  const arrayBuffer = await file.arrayBuffer();
  if (arrayBuffer.byteLength > 50 * 1024 * 1024) {
    throw new Error("Video too large (maximum 50MB).");
  }
  const buffer = Buffer.from(arrayBuffer);
  const safeContentType = ALLOWED_VIDEO_EXT_MIME[fileExt];
  const fileName = `${authUser.id}/videos/${Date.now()}-${randomBytes(4).toString('hex')}.${fileExt}`;

  const db = getSupabaseClient(token);
  const { error } = await db.storage
    .from('uploads')
    .upload(fileName, buffer, {
      contentType: safeContentType,
      cacheControl: '3600',
      upsert: false
    });

  if (error) throw new Error(error.message);

  const { data: publicData } = db.storage
    .from('uploads')
    .getPublicUrl(fileName);

  return publicData.publicUrl;
}

export async function updateEventAction(eventId, updates, token) {
  const db = getSupabaseClient(token);
  const { data: existingEvent, error: existingEventErr } = await supabaseAdmin
    .from('events')
    .select('community_id, status, title, date, description, cohost_community_ids, pending_cohost_community_ids')
    .eq('id', eventId)
    .maybeSingle();
  if (existingEventErr) {
    console.error('[updateEventAction] Failed loading event:', existingEventErr);
    throw new Error(existingEventErr.message || 'Could not load event');
  }
  if (!existingEvent) throw new Error("Event not found");
  const isCancellingOrChangingCohosts =
    updates.status === 'cancelled' ||
    updates.collabCommunityIds !== undefined ||
    updates.cohost_community_ids !== undefined;
  const { user, isAdmin, isPrimaryHost } = await verifyEventManager(token, existingEvent, {
    allowCoHost: !isCancellingOrChangingCohosts,
  });
  if (isPrimaryHost) {
    await ensureRlsManagerMembership(db, user?.id, existingEvent.community_id, isAdmin);
  }
  const writer = !isPrimaryHost && hasValidServiceKey ? supabaseAdmin : db;
  
  const dbUpdates = {};
  if (updates.title !== undefined) dbUpdates.title = updates.title;
  if (updates.description !== undefined) dbUpdates.description = updates.description;
  if (updates.date !== undefined) dbUpdates.date = updates.date;
  if (updates.time !== undefined) dbUpdates.time = updates.time;
  if (updates.location !== undefined) dbUpdates.location = updates.location;
  if (updates.image !== undefined) dbUpdates.image = updates.image;
  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.maxCapacity !== undefined) dbUpdates.max_capacity = updates.maxCapacity;
  if (updates.max_capacity !== undefined) dbUpdates.max_capacity = updates.max_capacity;
  if (updates.ticketPrice !== undefined) dbUpdates.ticket_price = Number(updates.ticketPrice);
  if (updates.ticket_price !== undefined) dbUpdates.ticket_price = Number(updates.ticket_price);
  if (updates.requireEmergencyContact !== undefined) dbUpdates.require_emergency_contact = Boolean(updates.requireEmergencyContact);
  if (updates.require_emergency_contact !== undefined) dbUpdates.require_emergency_contact = Boolean(updates.require_emergency_contact);

  let newlyInvitedCohosts = [];
  if (updates.collabCommunityIds !== undefined || updates.cohost_community_ids !== undefined) {
    const requestedCohosts = updates.collabCommunityIds !== undefined ? updates.collabCommunityIds : updates.cohost_community_ids;
    const { approved, pending, newlyInvited } = await partitionCoHostSelection(
      user,
      isAdmin,
      existingEvent.community_id,
      requestedCohosts,
      existingEvent.cohost_community_ids || [],
      existingEvent.pending_cohost_community_ids || []
    );
    dbUpdates.cohost_community_ids = approved;
    dbUpdates.pending_cohost_community_ids = pending;
    newlyInvitedCohosts = newlyInvited;
  }
  if (updates.galleryImages !== undefined) dbUpdates.gallery_images = updates.galleryImages;
  if (updates.gallery_images !== undefined) dbUpdates.gallery_images = updates.gallery_images;

  const isPublishingProposal = existingEvent.status === 'proposed' && dbUpdates.status === 'published';
  const proposerMatch = String(existingEvent.description || '').match(/\[ProposedByUid:([^\]]+)\]/);
  if (isPublishingProposal && proposerMatch) {
    const baseDesc = dbUpdates.description !== undefined ? dbUpdates.description : existingEvent.description;
    dbUpdates.description = String(baseDesc || '').replace(/\s*\[ProposedByUid:[^\]]+\]/g, '').trim();
  }
  
  let payload = { ...dbUpdates };
  let savedEvent = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    if (Object.keys(payload).length === 0) {
      savedEvent = { id: eventId, ...dbUpdates };
      break;
    }
    const { data, error } = await writer.from('events').update(payload).eq('id', eventId).select().maybeSingle();
    if (!error) {
      if (!data && !hasValidServiceKey) {
        throw new Error('Could not update event (database permission check returned 0 rows). Please sign out and back in or contact support.');
      }
      savedEvent = data || { id: eventId, ...dbUpdates };
      break;
    }
    const colMatch =
      error.message?.match(/column ["']?(?:events\.)?([a-zA-Z0-9_]+)["']? does not exist/i) ||
      error.message?.match(/Could not find the ['"]([a-zA-Z0-9_]+)['"] column/i);
    if (colMatch && colMatch[1] && payload[colMatch[1]] !== undefined) {
      console.warn(`[updateEventAction] Stripping unmigrated column "${colMatch[1]}" and retrying...`);
      delete payload[colMatch[1]];
      continue;
    }
    console.error('Event update failed:', error);
    throw new Error(error.message);
  }
  if (!savedEvent) savedEvent = { id: eventId, ...dbUpdates };

  // Notify proposing member when their event proposal is approved & published
  if (isPublishingProposal && proposerMatch?.[1] && proposerMatch[1] !== user?.id) {
    try {
      await supabaseAdmin.from('notifications').insert({
        user_id: proposerMatch[1],
        type: 'event_proposal_approved',
        title: '🎉 Your Event Idea Was Published!',
        message: `Your proposed event "${savedEvent.title}" has been approved and added to the community calendar.`,
        link: `/events/${savedEvent.id}`,
        is_read: false,
      });
    } catch (e) {
      console.warn('Could not notify proposer of approval:', e?.message || e);
    }
  }

  if (newlyInvitedCohosts.length > 0) {
    const { data: hostComm } = await supabaseAdmin.from('communities').select('name').eq('id', existingEvent.community_id).maybeSingle();
    const hostName = hostComm?.name || 'A partner community';
    const eventTitle = dbUpdates.title || existingEvent.title || 'an event';
    const eventDate = dbUpdates.date || existingEvent.date || '';
    await Promise.all(
      newlyInvitedCohosts.map((partnerId) =>
        notifyCommunityManagers(partnerId, {
          type: 'cohost_invite',
          title: `🤝 Co-Host Invite: ${eventTitle}`,
          message: `${hostName} invited your community to co-host "${eventTitle}"${eventDate ? ` on ${eventDate}` : ''}. Accept or decline in your Leader Dashboard.`,
          link: `/dashboard?tab=events&community=${partnerId}`,
        })
      )
    );
  }

  return savedEvent;
}

/**
 * Allows a Leader/Co-Leader of `partnerCommunityId` (or Admin) to request co-hosting
 * on another community's event (requiring primary host sign-off unless caller also leads
 * the primary host community or is an Admin), or to remove/cancel their co-hosting.
 */
export async function toggleEventCoHostAction(eventId, partnerCommunityId, shouldCoHost = true, token) {
  if (!eventId || !partnerCommunityId) {
    throw new Error('Missing event or partner community ID.');
  }
  const { user, isAdmin } = await verifyCommunityManager(token, partnerCommunityId);

  const writer = hasValidServiceKey ? supabaseAdmin : getSupabaseClient(token);
  const { data: existingEvent, error: fetchErr } = await writer
    .from('events')
    .select('id, title, date, community_id, cohost_community_ids, pending_cohost_community_ids')
    .eq('id', eventId)
    .maybeSingle();

  if (fetchErr || !existingEvent) {
    throw new Error('Event not found.');
  }
  if (existingEvent.community_id === partnerCommunityId) {
    throw new Error('Your community is already the primary host of this event.');
  }

  const currentApproved = Array.isArray(existingEvent.cohost_community_ids)
    ? existingEvent.cohost_community_ids.filter(Boolean)
    : [];
  const currentPending = Array.isArray(existingEvent.pending_cohost_community_ids)
    ? existingEvent.pending_cohost_community_ids.filter(Boolean)
    : [];

  const reqToken = `req:${partnerCommunityId}`;
  let nextApproved = currentApproved;
  let nextPending = currentPending;
  let status = 'removed';

  if (!shouldCoHost) {
    nextApproved = currentApproved.filter((id) => id !== partnerCommunityId);
    nextPending = currentPending.filter((entry) => entry !== partnerCommunityId && entry !== reqToken);
    status = 'removed';
  } else {
    let canAutoApprove = Boolean(isAdmin);
    if (!canAutoApprove && user?.id) {
      const hostRole = await getCommunityRole(user.id, existingEvent.community_id);
      canAutoApprove = hostRole === 'Leader' || hostRole === 'Co-Leader';
    }
    // Also auto-approve if the primary host already invited this partner community!
    if (currentPending.includes(partnerCommunityId)) {
      canAutoApprove = true;
    }

    if (canAutoApprove) {
      nextApproved = Array.from(new Set([...currentApproved, partnerCommunityId]));
      nextPending = currentPending.filter((entry) => entry !== partnerCommunityId && entry !== reqToken);
      status = 'approved';
    } else {
      nextPending = Array.from(new Set([...currentPending, reqToken]));
      status = 'pending';
    }
  }

  const { data: updated, error: updateErr } = await writer
    .from('events')
    .update({
      cohost_community_ids: nextApproved,
      pending_cohost_community_ids: nextPending,
    })
    .eq('id', eventId)
    .select('id, cohost_community_ids, pending_cohost_community_ids')
    .maybeSingle();

  if (updateErr) {
    throw new Error(updateErr.message || 'Could not update co-host status.');
  }

  if (status === 'pending') {
    const { data: partnerComm } = await supabaseAdmin.from('communities').select('name').eq('id', partnerCommunityId).maybeSingle();
    const partnerName = partnerComm?.name || 'A partner community';
    await notifyCommunityManagers(existingEvent.community_id, {
      type: 'cohost_request',
      title: `🤝 Co-Host Request: ${existingEvent.title}`,
      message: `${partnerName} requested to co-host "${existingEvent.title}" on ${existingEvent.date}. Accept or decline in your Leader Dashboard.`,
      link: `/dashboard?tab=events&community=${existingEvent.community_id}`,
    });
  }

  return {
    id: eventId,
    status,
    cohost_community_ids: Array.isArray(updated?.cohost_community_ids) ? updated.cohost_community_ids : nextApproved,
    pending_cohost_community_ids: Array.isArray(updated?.pending_cohost_community_ids) ? updated.pending_cohost_community_ids : nextPending,
  };
}

/**
 * Accept or decline a pending co-host sign-off (handles both host-invited partner sign-off
 * and partner-requested primary-host sign-off).
 */
export async function respondCoHostInviteAction(eventId, partnerCommunityId, accept, token, options = {}) {
  if (!eventId || !partnerCommunityId) {
    throw new Error('Missing event or partner community ID.');
  }
  const writer = hasValidServiceKey ? supabaseAdmin : getSupabaseClient(token);
  const { data: existingEvent, error: fetchErr } = await writer
    .from('events')
    .select('id, title, date, community_id, cohost_community_ids, pending_cohost_community_ids')
    .eq('id', eventId)
    .maybeSingle();

  if (fetchErr || !existingEvent) {
    throw new Error('Event not found.');
  }

  const currentApproved = Array.isArray(existingEvent.cohost_community_ids) ? existingEvent.cohost_community_ids.filter(Boolean) : [];
  const currentPending = Array.isArray(existingEvent.pending_cohost_community_ids) ? existingEvent.pending_cohost_community_ids.filter(Boolean) : [];
  const reqToken = `req:${partnerCommunityId}`;
  const isPartnerRequest = currentPending.includes(reqToken);
  const isHostInvite = currentPending.includes(partnerCommunityId);
  if (!isPartnerRequest && !isHostInvite) {
    throw new Error('No pending co-host invitation or request found for this community.');
  }

  // Verify the caller manages the community that needs to sign off
  const approverCommunityId = isPartnerRequest ? existingEvent.community_id : partnerCommunityId;
  const { user: approverUser } = await verifyCommunityManager(token, approverCommunityId);

  const nextPending = currentPending.filter((entry) => entry !== partnerCommunityId && entry !== reqToken);
  const nextApproved = accept
    ? Array.from(new Set([...currentApproved, partnerCommunityId]))
    : currentApproved.filter((id) => id !== partnerCommunityId);

  const { data: updated, error: updateErr } = await writer
    .from('events')
    .update({
      cohost_community_ids: nextApproved,
      pending_cohost_community_ids: nextPending,
    })
    .eq('id', eventId)
    .select('id, cohost_community_ids, pending_cohost_community_ids')
    .maybeSingle();

  if (updateErr) {
    throw new Error(updateErr.message || 'Could not save co-host decision.');
  }

  // Notify the requesting community of the outcome
  const notifyTargetCommId = isPartnerRequest ? partnerCommunityId : existingEvent.community_id;
  const [{ data: approverComm }, { data: partnerComm }, { data: hostComm }] = await Promise.all([
    supabaseAdmin.from('communities').select('name').eq('id', approverCommunityId).maybeSingle(),
    supabaseAdmin.from('communities').select('name').eq('id', partnerCommunityId).maybeSingle(),
    supabaseAdmin.from('communities').select('name').eq('id', existingEvent.community_id).maybeSingle(),
  ]);

  if (isPartnerRequest || isHostInvite) {
    const approverName = approverComm?.name || 'The partner community';
    await notifyCommunityManagers(notifyTargetCommId, {
      type: accept ? 'cohost_accepted' : 'cohost_declined',
      title: accept ? `🤝 Co-Host Accepted: ${existingEvent.title}` : `Co-Host Declined: ${existingEvent.title}`,
      message: accept
        ? `${approverName} approved co-hosting "${existingEvent.title}" (${existingEvent.date}). It is now live on both calendars!`
        : `${approverName} declined the co-host request for "${existingEvent.title}".`,
      link: `/dashboard?tab=events&community=${notifyTargetCommId}`,
    });
  }

  // Optional 1-tap notification to partner community members when co-host is approved
  let notifiedMembersCount = 0;
  if (accept && options?.notifyPartnerMembers) {
    try {
      const { data: partnerMembers } = await supabaseAdmin
        .from('community_memberships')
        .select('user_id, role')
        .eq('community_id', partnerCommunityId);
      const memberIds = Array.from(
        new Set(
          (partnerMembers || [])
            .filter((m) => m?.user_id && m.role !== 'Pending' && m.user_id !== approverUser?.id)
            .map((m) => m.user_id)
        )
      );
      if (memberIds.length > 0) {
        const pName = partnerComm?.name || 'Your community';
        const hName = hostComm?.name || 'a partner community';
        const rows = memberIds.map((uid) => ({
          user_id: uid,
          type: 'event',
          title: `🤝 Co-Hosting with ${pName}: ${existingEvent.title}`,
          message: `${pName} is co-hosting "${existingEvent.title}" with ${hName}${existingEvent.date ? ` on ${existingEvent.date}` : ''}! Tap to view details & RSVP.`,
          link: `/events/${eventId}`,
          is_read: false,
        }));
        await supabaseAdmin.from('notifications').insert(rows);
        notifiedMembersCount = memberIds.length;
      }
    } catch (memberNotifErr) {
      console.warn('[CoHostNotifyMembers] Non-fatal error:', memberNotifErr?.message || memberNotifErr);
    }
  }

  return {
    id: eventId,
    cohost_community_ids: Array.isArray(updated?.cohost_community_ids) ? updated.cohost_community_ids : nextApproved,
    pending_cohost_community_ids: Array.isArray(updated?.pending_cohost_community_ids) ? updated.pending_cohost_community_ids : nextPending,
    notifiedMembersCount,
  };
}

const ADMIN_ONLY_COMMUNITY_FIELDS = ['verified', 'featured', 'is_banned', 'is_flagged', 'flag_reason'];
const MEMBER_EDITABLE_COMMUNITY_FIELDS = ['gallery_photos'];

const photoUrl = (p) => (typeof p === 'string' ? p : p?.url);
const photoOwner = (p) => (typeof p === 'string' ? null : p?.uploaderId);

export async function updateCommunityAction(communityId, updates, token) {
  const user = await verifyUser(token);
  const isAdmin = isAdminUser(user);
  const keys = Object.keys(updates || {}).filter(k => updates[k] !== undefined);

  let isManager = isAdmin;
  if (!isAdmin) {
    if (keys.some(k => ADMIN_ONLY_COMMUNITY_FIELDS.includes(k))) {
      throw new Error("Forbidden: Admin access required for these fields");
    }

    const role = await getCommunityRole(user.id, communityId);
    isManager = role === 'Leader' || role === 'Co-Leader';

    if (!isManager) {
      // Regular active members may only add/remove their OWN gallery photos.
      const onlyMemberFields = keys.length > 0 && keys.every(k => MEMBER_EDITABLE_COMMUNITY_FIELDS.includes(k));
      if (!role || role === 'Pending' || !onlyMemberFields) {
        throw new Error("Forbidden: Community leader access required");
      }
      const { data: current } = await supabaseAdmin.from('communities').select('gallery_photos').eq('id', communityId).maybeSingle();
      const before = current?.gallery_photos || [];
      const after = Array.isArray(updates.gallery_photos) ? updates.gallery_photos : [];
      const beforeByUrl = new Map(before.map((p) => [photoUrl(p), p]));
      const afterUrls = new Set(after.map(photoUrl));
      const added = after.filter((p) => !beforeByUrl.has(photoUrl(p)));
      const removed = before.filter((p) => !afterUrls.has(photoUrl(p)));
      if ([...added, ...removed].some((p) => photoOwner(p) !== user.id)) {
        throw new Error("Forbidden: You can only change your own photos");
      }
      // Preserve existing photos owned by other members verbatim so uploaderId cannot be tampered with
      updates = {
        ...updates,
        gallery_photos: after.map((p) => {
          const existing = beforeByUrl.get(photoUrl(p));
          if (existing && photoOwner(existing) !== user.id) return existing;
          return p;
        }),
      };
    }
  }
  
  const dbUpdates = {};
  if (updates.name !== undefined) dbUpdates.name = updates.name;
  if (updates.description !== undefined) dbUpdates.description = updates.description;
  if (updates.image !== undefined) {
    dbUpdates.cover_image = updates.image;
    dbUpdates.image = updates.image;
  }
  if (updates.cover_image !== undefined) {
    dbUpdates.cover_image = updates.cover_image;
    dbUpdates.image = updates.cover_image;
  }
  if (updates.tags !== undefined) dbUpdates.tags = updates.tags;
  if (updates.subscription_price !== undefined) dbUpdates.subscription_price = updates.subscription_price;
  if (updates.visibility !== undefined) {
    dbUpdates.visibility = updates.visibility;
    dbUpdates.is_private = updates.visibility !== 'public';
    if (updates.visibility === 'invite-only' && !updates.invite_code) {
      const { data: existingComm } = await supabaseAdmin
        .from('communities')
        .select('invite_code')
        .eq('id', communityId)
        .maybeSingle();
      if (!existingComm?.invite_code) {
        dbUpdates.invite_code = randomBytes(6).toString('base64url').slice(0, 10);
      }
    }
  }
  if (updates.invite_code !== undefined) dbUpdates.invite_code = updates.invite_code;
  if (updates.require_approval !== undefined) dbUpdates.require_approval = updates.require_approval;
  if (updates.external_links !== undefined) dbUpdates.external_links = updates.external_links;

  // Server-lock chapter governance fields against client tampering (only Parent HQ or Admin may alter)
  if (!isAdmin && (dbUpdates.tags !== undefined || dbUpdates.external_links !== undefined)) {
    const { data: existingRow } = await supabaseAdmin
      .from('communities')
      .select('id, leader_id, tags, external_links')
      .eq('id', communityId)
      .maybeSingle();

    if (existingRow) {
      const prevSettings = parseCommunitySettingsRow(existingRow);
      let isParentHQ = false;
      if (prevSettings.parent_community_id) {
        const { data: parentRow } = await supabaseAdmin
          .from('communities')
          .select('leader_id')
          .eq('id', prevSettings.parent_community_id)
          .maybeSingle();
        isParentHQ = Boolean(parentRow?.leader_id === user.id);
      }

      if (!isParentHQ) {
        const candidateRow = {
          tags: dbUpdates.tags !== undefined ? dbUpdates.tags : existingRow.tags,
          external_links: dbUpdates.external_links !== undefined ? dbUpdates.external_links : existingRow.external_links,
        };
        const lockedPatch = {
          parent_community_id: prevSettings.parent_community_id || null,
          chapter_status: prevSettings.parent_community_id ? (prevSettings.chapter_status || 'pending_approval') : 'approved',
          chapter_application_note: prevSettings.chapter_application_note || '',
        };
        if (prevSettings.parent_community_id) {
          lockedPatch.chapter_royalty = prevSettings.chapter_royalty !== undefined ? Number(prevSettings.chapter_royalty) : 5;
          lockedPatch.umbrella_pli_covers_chapters = Boolean(prevSettings.umbrella_pli_covers_chapters);
        }
        const packed = packCommunitySettingsRow(candidateRow, lockedPatch);
        if (dbUpdates.tags !== undefined) dbUpdates.tags = packed.tags;
        if (dbUpdates.external_links !== undefined) dbUpdates.external_links = packed.external_links;
      }
    }
  }
  if (updates.gallery_photos !== undefined) dbUpdates.gallery_photos = updates.gallery_photos;
  if (updates.website !== undefined) dbUpdates.website = updates.website;
  if (updates.whatsapp_group !== undefined) dbUpdates.whatsapp_group = updates.whatsapp_group;
  if (updates.instagram_handle !== undefined) dbUpdates.instagram_handle = updates.instagram_handle;
  if (updates.location_name !== undefined) dbUpdates.location_name = updates.location_name;
  if (updates.lat !== undefined) dbUpdates.lat = updates.lat;
  if (updates.lng !== undefined) dbUpdates.lng = updates.lng;
  if (updates.cost !== undefined) dbUpdates.cost = updates.cost;
  if (updates.activity_level !== undefined) dbUpdates.activity_level = updates.activity_level;
  if (updates.target_audience !== undefined) dbUpdates.target_audience = updates.target_audience;
  if (updates.guidelines !== undefined) dbUpdates.guidelines = updates.guidelines;
  if (updates.highlights !== undefined) dbUpdates.highlights = updates.highlights;
  if (updates.welcome_video_url !== undefined) dbUpdates.welcome_video_url = updates.welcome_video_url;
  if (updates.is_flagged !== undefined) dbUpdates.is_flagged = updates.is_flagged;
  if (updates.flag_reason !== undefined) dbUpdates.flag_reason = updates.flag_reason;
  if (updates.is_banned !== undefined) dbUpdates.is_banned = updates.is_banned;
  if (updates.verified !== undefined) dbUpdates.verified = updates.verified;
  if (updates.featured !== undefined) dbUpdates.featured = Boolean(updates.featured);
  
  const db = getSupabaseClient(token);
  if (isManager || isAdmin) {
    await ensureRlsManagerMembership(db, user?.id, communityId, isAdmin);
  }

  let payload = { ...dbUpdates };
  for (let attempt = 0; attempt < 5; attempt++) {
    if (Object.keys(payload).length === 0) {
      const { data: currentRow } = await db.from('communities').select('*').eq('id', communityId).maybeSingle();
      return { ...(currentRow || { id: communityId }), ...dbUpdates };
    }
    const { data, error } = await db.from('communities').update(payload).eq('id', communityId).select().maybeSingle();
    if (!error) return { ...(data || { id: communityId }), ...dbUpdates };

    // If a column has not been migrated yet in Supabase, strip that missing column and retry remaining fields
    const colMatch = error.message?.match(/column ["']?(?:communities\.)?([a-zA-Z0-9_]+)["']? does not exist/i) ||
                     error.message?.match(/Could not find the ['"]([a-zA-Z0-9_]+)['"] column/i);
    if (colMatch && colMatch[1] && payload[colMatch[1]] !== undefined) {
      console.warn(`[updateCommunityAction] Stripping unmigrated column "${colMatch[1]}" and retrying...`);
      delete payload[colMatch[1]];
      continue;
    }
    throw new Error(error.message);
  }
  return { id: communityId, ...dbUpdates };
}

export async function createChannelAction(channelData, token) {
  const authUser = await verifyUser(token);
  const communityId = channelData?.communityId;
  const cleanName = String(channelData?.name || '').trim().slice(0, 60);
  if (!communityId) throw new Error('Missing community');
  if (!cleanName) throw new Error('Please enter a chat name');

  const rawMemberIds = Array.isArray(channelData?.memberIds)
    ? Array.from(new Set(channelData.memberIds.map((id) => String(id || '').trim()).filter(Boolean)))
    : [];
  const isPrivateSideGroup = channelData?.type === 'group' && rawMemberIds.length > 0;

  let encodedType = channelData?.type || 'text';
  let finalMemberIds = null;

  if (isPrivateSideGroup) {
    // Ensure creator is always part of their own private side-group
    finalMemberIds = Array.from(new Set([authUser.id, ...rawMemberIds])).slice(0, 25);
    if (finalMemberIds.length < 2) {
      throw new Error('Pick at least one other person to start a private side-group.');
    }

    const isAdmin = isAdminUser(authUser);
    const role = isAdmin ? 'Admin' : await getCommunityRole(authUser.id, communityId);
    const isManager = isAdmin || role === 'Leader' || role === 'Co-Leader';

    if (!isManager && !role) {
      throw new Error('Join this community first to create a side-group chat.');
    }

    if (!isManager) {
      const { data: commRow } = await supabaseAdmin
        .from('communities')
        .select('tags, external_links')
        .eq('id', communityId)
        .maybeSingle();

      if (!isCommunityMemberGroupsAllowed(commRow)) {
        throw new Error('Member side-groups are currently turned off by this community leader.');
      }
    }

    encodedType = encodeChannelType('group', finalMemberIds, authUser.id);
  } else {
    // Official open community channels remain Leader / Co-Leader / Admin only
    await verifyCommunityManager(token, communityId);
    encodedType = channelData?.type === 'announcement' ? 'announcement' : 'text';
  }

  const insertPayload = {
    id: channelData.id,
    community_id: communityId,
    name: cleanName,
    type: encodedType,
  };

  const { data, error } = await supabaseAdmin
    .from('channels')
    .insert(insertPayload)
    .select()
    .single();

  if (error) throw new Error(error.message);

  // Best-effort in-app invite notification for other members of a private side-group
  if (isPrivateSideGroup && Array.isArray(finalMemberIds)) {
    try {
      const invitees = finalMemberIds.filter((uid) => uid !== authUser.id);
      if (invitees.length > 0) {
        const { data: creatorRow } = await supabaseAdmin
          .from('users')
          .select('name')
          .eq('id', authUser.id)
          .maybeSingle();
        const creatorName = creatorRow?.name || 'A member';
        const rows = invitees.map((uid) => ({
          user_id: uid,
          type: 'system',
          title: `New side-group: ${cleanName}`,
          message: `${creatorName} started a private group chat with you.`,
          link: `/chat/${communityId}/${data.id}`,
          is_read: false,
        }));
        await supabaseAdmin.from('notifications').insert(rows);
      }
    } catch (notifErr) {
      console.warn('[createChannelAction] Side-group notification warning:', notifErr?.message || notifErr);
    }
  }

  return data;
}

export async function leaveChannelAction(channelId, token) {
  const authUser = await verifyUser(token);
  if (!channelId) throw new Error('Missing channel ID');

  const { data: ch, error: fetchErr } = await supabaseAdmin
    .from('channels')
    .select('*')
    .eq('id', channelId)
    .maybeSingle();

  if (fetchErr) throw new Error(fetchErr.message);
  if (!ch) throw new Error('Group chat not found');

  const parsed = parseChannel(ch);
  if (!parsed?.isPrivateGroup || !Array.isArray(parsed.memberIds)) {
    throw new Error('You can only leave private side-group chats.');
  }
  if (!parsed.memberIds.includes(authUser.id)) {
    return { deleted: false, memberIds: parsed.memberIds, type: ch.type };
  }

  const remaining = parsed.memberIds.filter((uid) => uid !== authUser.id);
  if (remaining.length === 0) {
    const { error: delErr } = await supabaseAdmin.from('channels').delete().eq('id', channelId);
    if (delErr) throw new Error(delErr.message);
    return { deleted: true, memberIds: [], type: null };
  }

  const nextType = encodeChannelType('group', remaining, parsed.creatorId);
  const { error: updErr } = await supabaseAdmin
    .from('channels')
    .update({ type: nextType })
    .eq('id', channelId);
  if (updErr) throw new Error(updErr.message);

  return { deleted: false, memberIds: remaining, type: nextType };
}

export async function markNotificationReadAction(notificationId, token) {
  const user = await verifyUser(token);
  
  const { error } = await supabaseAdmin.from('notifications').update({ is_read: true }).eq('id', notificationId).eq('user_id', user.id);
  if (error) throw new Error(error.message);
  return true;
}

export async function markAllNotificationsReadAction(token) {
  const user = await verifyUser(token);

  const { error } = await supabaseAdmin
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', user.id)
    .eq('is_read', false);
  if (error) throw new Error(error.message);
  return true;
}

export async function deleteNotificationAction(notificationId, token) {
  const user = await verifyUser(token);
  const { error } = await supabaseAdmin
    .from('notifications')
    .delete()
    .eq('id', notificationId)
    .eq('user_id', user.id);
  if (error) throw new Error(error.message);
  return true;
}

export async function clearReadNotificationsAction(token) {
  const user = await verifyUser(token);
  const { error } = await supabaseAdmin
    .from('notifications')
    .delete()
    .eq('user_id', user.id)
    .eq('is_read', true);
  if (error) throw new Error(error.message);
  return true;
}

const USER_SELF_EDITABLE_FIELDS = new Set([
  'name',
  'bio',
  'avatar',
  'interests',
  'onboarded',
  'gender',
  'dob',
  'location',
  'privacy_visibility',
  'privacy_dms',
  'privacy_activity',
  'emergency_contact_name',
  'emergency_contact_phone',
]);

const VALID_PRIVACY_VISIBILITY = new Set(['public', 'members_only', 'private']);
const VALID_PRIVACY_DMS = new Set(['everyone', 'communities', 'nobody']);

export async function updateUserAction(userId, updates, token) {
  const user = await verifyUser(token, undefined, { allowSuspended: true });
  const isAdmin = isAdminUser(user);
  if (user.id !== userId && !isAdmin) {
    throw new Error("Unauthorized: User ID mismatch");
  }
  const db = getSupabaseClient(token);

  // Fetch existing row to enforce suspension check & preserve server-managed __profile_meta tags
  const { data: existingRow } = await supabaseAdmin
    .from('users')
    .select('role, interests, is_suspended')
    .eq('id', userId)
    .maybeSingle();

  if (!isAdmin && isUserRecordSuspended(existingRow)) {
    throw new Error("Account Suspended: Your account has been suspended by a platform administrator.");
  }

  const rawUpdates = updates && typeof updates === 'object' ? updates : {};
  const sanitized = {};

  for (const [k, v] of Object.entries(rawUpdates)) {
    if (v === undefined) continue;
    if (USER_SELF_EDITABLE_FIELDS.has(k)) {
      sanitized[k] = v;
    } else if (isAdmin && (k === 'is_suspended' || k === 'role')) {
      sanitized[k] = v;
    }
  }

  if (sanitized.privacy_visibility !== undefined && !VALID_PRIVACY_VISIBILITY.has(sanitized.privacy_visibility)) {
    throw new Error("Invalid profile visibility setting");
  }
  if (sanitized.privacy_dms !== undefined && !VALID_PRIVACY_DMS.has(sanitized.privacy_dms)) {
    throw new Error("Invalid direct message privacy setting");
  }
  if (sanitized.privacy_activity !== undefined) {
    sanitized.privacy_activity = Boolean(sanitized.privacy_activity);
  }

  // Extract existing server-managed __profile_meta so non-admins cannot wipe suspension/guest metadata
  let existingMeta = {};
  (Array.isArray(existingRow?.interests) ? existingRow.interests : []).forEach((item) => {
    if (typeof item === 'string' && item.startsWith('__profile_meta:')) {
      try {
        const parsed = JSON.parse(item.slice('__profile_meta:'.length));
        if (parsed && typeof parsed === 'object') existingMeta = { ...existingMeta, ...parsed };
      } catch {}
    }
  });

  if (Array.isArray(sanitized.interests) && sanitized.is_suspended === undefined) {
    const cleanInterests = [];
    let callerMeta = {};
    sanitized.interests.forEach((item) => {
      if (typeof item === 'string' && item.startsWith('__profile_meta:')) {
        try {
          const parsed = JSON.parse(item.slice('__profile_meta:'.length));
          if (parsed && typeof parsed === 'object') callerMeta = { ...callerMeta, ...parsed };
        } catch {}
      } else if (typeof item === 'string' && item.trim()) {
        cleanInterests.push(item.trim());
      }
    });
    if (!isAdmin) {
      delete callerMeta.is_suspended;
      delete callerMeta.previous_role;
    }
    const mergedMeta = { ...callerMeta, ...existingMeta };
    if (isAdmin && callerMeta.is_suspended !== undefined) {
      mergedMeta.is_suspended = callerMeta.is_suspended;
    }
    sanitized.interests = Object.keys(mergedMeta).length > 0
      ? [...cleanInterests, `__profile_meta:${JSON.stringify(mergedMeta)}`]
      : cleanInterests;
  }

  // Persist admin user suspension in both is_suspended column, role, and __profile_meta
  if (sanitized.is_suspended !== undefined) {
    if (!isAdmin) {
      throw new Error("Forbidden: Only administrators can suspend or unsuspend users");
    }
    const targetSuspended = Boolean(sanitized.is_suspended);
    sanitized.is_suspended = targetSuspended;

    const baseInterests = Array.isArray(sanitized.interests ?? existingRow?.interests)
      ? (sanitized.interests ?? existingRow?.interests)
      : [];
    const cleanInterests = [];
    baseInterests.forEach(item => {
      if (typeof item === 'string' && !item.startsWith('__profile_meta:') && item.trim()) {
        cleanInterests.push(item.trim());
      }
    });

    const nextMeta = { ...existingMeta, is_suspended: targetSuspended };
    sanitized.interests = [...cleanInterests, `__profile_meta:${JSON.stringify(nextMeta)}`];
    const prevRole = existingRow?.role || 'Member';
    sanitized.role = targetSuspended
      ? 'Suspended'
      : (prevRole === 'Suspended' ? (existingMeta.previous_role || 'Member') : prevRole);
  }

  let payload = { ...sanitized };
  for (let attempt = 0; attempt < 5; attempt++) {
    if (Object.keys(payload).length === 0) return true;
    const { error } = await db.from('users').update(payload).eq('id', userId);
    if (!error) return true;

    const colMatch =
      error.message?.match(/column ["']?(?:users\.)?([a-zA-Z0-9_]+)["']? does not exist/i) ||
      error.message?.match(/Could not find the ['"]([a-zA-Z0-9_]+)['"] column/i);
    if (colMatch && colMatch[1] && payload[colMatch[1]] !== undefined) {
      delete payload[colMatch[1]];
      continue;
    }
    console.error('User update failed:', error);
    throw new Error(error.message);
  }
  return true;
}

export async function adminVerifyCommunityAction(communityId, verified, token) {
  await verifyAdmin(token);
  const db = getSupabaseClient(token);
  const { error } = await db.from('communities').update({ verified }).eq('id', communityId);
  if (error) throw new Error(error.message);
  return true;
}

export async function notifyCommunityLeadersAction(communityId, { title, message, link, type = 'alert' } = {}, token) {
  const caller = await verifyUser(token);
  if (!communityId || !title) throw new Error("Missing community notification details");

  // Rate limit per user + community (max 5 alerts per 15 minutes) to prevent notification & Web Push flooding
  const rl = checkRateLimit(`notify_leaders_${caller.id}_${communityId}`, 5, 15 * 60 * 1000);
  if (!rl.success) {
    throw new Error('Too many notifications sent recently. Please wait a few minutes.');
  }

  const [{ data: comm }, { data: managers }, { data: callerMem }] = await Promise.all([
    supabaseAdmin.from('communities').select('id, name, leader_id, is_private, visibility').eq('id', communityId).maybeSingle(),
    supabaseAdmin
      .from('community_memberships')
      .select('user_id, role')
      .eq('community_id', communityId)
      .in('role', ['Leader', 'Co-Leader']),
    supabaseAdmin
      .from('community_memberships')
      .select('role')
      .match({ community_id: communityId, user_id: caller.id })
      .maybeSingle(),
  ]);

  if (!comm) throw new Error("Community not found");

  const isPrivilegedCaller =
    isAdminUser(caller) ||
    comm.leader_id === caller.id ||
    (callerMem?.role && String(callerMem.role).toLowerCase() !== 'pending');

  const safeType = String(type || 'alert').slice(0, 40);
  // Only allow non-members on public communities to send legitimate pitch/proposal notifications; block arbitrary alerts
  const isPrivateComm = Boolean(comm.is_private || comm.visibility === 'private' || comm.visibility === 'invite-only');
  const allowedNonMemberTypes = new Set(['pitch', 'service_pitch', 'sponsor_proposal', 'join_request', 'chapter']);
  if (!isPrivilegedCaller && (isPrivateComm || !allowedNonMemberTypes.has(safeType))) {
    throw new Error('Forbidden: You must be a member of this community to alert its leaders.');
  }

  const recipientIds = new Set();
  if (comm.leader_id) recipientIds.add(comm.leader_id);
  (managers || []).forEach(m => { if (m?.user_id) recipientIds.add(m.user_id); });
  if (recipientIds.size > 1) recipientIds.delete(caller.id);

  if (recipientIds.size === 0) return true;

  const rawLink = typeof link === 'string' ? link.trim() : '';
  const targetLink = rawLink.startsWith('/') && !rawLink.startsWith('//')
    ? rawLink
    : `/dashboard?tab=overview&community=${communityId}`;
  const safeTitle = String(title).slice(0, 160);
  const safeMessage = String(message || '').slice(0, 600);
  const rows = Array.from(recipientIds).map(uid => ({
    user_id: uid,
    type: String(type || 'alert').slice(0, 40),
    title: safeTitle,
    message: safeMessage,
    link: targetLink,
    is_read: false,
  }));

  const { error } = await supabaseAdmin.from('notifications').insert(rows);
  if (error) throw new Error(error.message);
  Promise.allSettled(
    rows.map((r) =>
      sendPushNotificationToUser(
        r.user_id,
        { title: r.title, body: r.message, url: r.link, tag: `leader-${communityId}` },
        'leader_alerts'
      )
    )
  ).catch(() => {});
  return true;
}

export async function broadcastNotificationAction(notifications, token, communityId = null) {
  const user = await verifyUser(token);
  if (!Array.isArray(notifications) || notifications.length === 0) return true;
  if (notifications.length > 500) {
    throw new Error("Broadcast batch limit exceeded (maximum 500 recipients per request).");
  }

  const callerIsAdmin = isAdminUser(user);
  let allowedRecipientSet = null;

  if (!callerIsAdmin) {
    let targetCommId = communityId;
    const firstLink = notifications?.[0]?.link || '';
    if (!targetCommId && firstLink) {
      const commPathMatch = firstLink.match(/\/community\/([^/?#]+)/);
      const commQueryMatch = firstLink.match(/[?&]community=([^&#]+)/);
      if (commPathMatch) targetCommId = commPathMatch[1];
      else if (commQueryMatch) targetCommId = commQueryMatch[1];
    }

    if (!targetCommId) {
      throw new Error("Forbidden: Admin access required for platform broadcast");
    }

    const role = await getCommunityRole(user.id, targetCommId);
    const isManager = role === 'Leader' || role === 'Co-Leader';
    const isMemberIdea = role === 'Member' && notifications.every(n => n.type === 'idea' || String(n.title || '').includes('💡'));

    // Also allow a parent community's Leader to notify a child chapter's leader (e.g. chapter approval/decline)
    let isParentLeaderOfChapter = false;
    if (!isManager && !isMemberIdea) {
      const { data: targetComm } = await supabaseAdmin.from('communities').select('tags, external_links').eq('id', targetCommId).maybeSingle();
      const cfgTag = (targetComm?.tags || []).find(t => typeof t === 'string' && t.startsWith('__cfg:'));
      const parentMatch = cfgTag?.match(/parent=([^,]+)/);
      const parentId = parentMatch?.[1] || (targetComm?.external_links || []).find(x => x?.__type === 'community_settings')?.parent_community_id;
      if (parentId) {
        const parentRole = await getCommunityRole(user.id, parentId);
        isParentLeaderOfChapter = parentRole === 'Leader' || parentRole === 'Co-Leader';
      }
    }

    if (!isManager && !isMemberIdea && !isParentLeaderOfChapter) {
      throw new Error("Forbidden: Only community leaders or admins can broadcast");
    }

    // Scope recipients strictly to members/leaders of targetCommId so callers cannot spam arbitrary platform users
    const [{ data: commRow }, { data: memRows }] = await Promise.all([
      supabaseAdmin.from('communities').select('leader_id').eq('id', targetCommId).maybeSingle(),
      supabaseAdmin
        .from('community_memberships')
        .select('user_id, role')
        .eq('community_id', targetCommId),
    ]);
    allowedRecipientSet = new Set();
    if (commRow?.leader_id) allowedRecipientSet.add(commRow.leader_id);
    (memRows || []).forEach((m) => {
      if (!m?.user_id || m.role === 'Pending') return;
      if (isMemberIdea) {
        if (m.role === 'Leader' || m.role === 'Co-Leader') allowedRecipientSet.add(m.user_id);
      } else {
        allowedRecipientSet.add(m.user_id);
      }
    });
  }

  const safeNotifications = notifications
    .filter((n) => n?.user_id && (!allowedRecipientSet || allowedRecipientSet.has(n.user_id)))
    .map((n) => {
      const rawLink = typeof n.link === 'string' ? n.link.trim() : '';
      const safeLink = rawLink.startsWith('/') && !rawLink.startsWith('//') ? rawLink : '/app';
      return {
        user_id: n.user_id,
        type: String(n.type || 'announcement').slice(0, 40),
        title: String(n.title || 'Community Announcement').slice(0, 160),
        message: String(n.message || '').slice(0, 600),
        link: safeLink,
        is_read: false,
      };
    });

  if (safeNotifications.length === 0) return true;

  const { error } = await supabaseAdmin.from('notifications').insert(safeNotifications);
  if (error) throw new Error(error.message);
  Promise.allSettled(
    safeNotifications.slice(0, 150).map((n) =>
      sendPushNotificationToUser(
        n.user_id,
        {
          title: n.title,
          body: n.message,
          url: n.link,
          tag: `broadcast-${communityId || n.type || 'general'}`,
        },
        'announcements'
      )
    )
  ).catch(() => {});
  return true;
}

export async function sendEventReminderAction(eventId, customMessage, token) {
  const user = await verifyUser(token);
  
  const { data: event, error: eventErr } = await supabaseAdmin
    .from('events')
    .select('*')
    .eq('id', eventId)
    .single();

  if (eventErr || !event) {
    throw new Error("Event not found");
  }
  if (event.status === 'cancelled') {
    throw new Error("This event was cancelled — reminders are disabled.");
  }

  await verifyEventManager(token, event, { allowCoHost: true });

  const { data: rsvps, error: rsvpErr } = await supabaseAdmin
    .from('event_rsvps')
    .select('user_id, status')
    .eq('event_id', eventId);

  if (rsvpErr) {
    throw new Error("Failed to load attendees: " + rsvpErr.message);
  }

  const attendees = (rsvps || []).filter(r => r.status === 'going' || r.status === 'checked_in' || !r.status);

  if (attendees.length === 0) {
    return { success: true, count: 0, message: 'No registered attendees to notify.' };
  }

  const cleanLoc = event.location ? String(event.location).replace(/\s*•\s*@-?\d+\.?\d*,-?\d+\.?\d*/g, '').replace(/\s*\[r=\d+\.?\d*km\]/gi, '').trim() : '';
  const defaultMsg = `⏰ Reminder: ${event.title} is coming up${event.date ? ' on ' + event.date : ''}${event.time ? ' at ' + event.time : ''}${cleanLoc ? ' at ' + cleanLoc : ''}! Looking forward to seeing you there.`;

  const notifications = attendees.map(r => ({
    user_id: r.user_id,
    type: 'reminder',
    title: `⏰ Reminder: ${event.title}`,
    message: customMessage?.trim() || defaultMsg,
    link: `/events/${event.id}`,
    is_read: false
  }));

  const { error: notifErr } = await supabaseAdmin.from('notifications').insert(notifications);
  if (notifErr) {
    throw new Error("Failed to create notifications: " + notifErr.message);
  }

  Promise.allSettled(
    notifications.slice(0, 150).map((n) =>
      sendPushNotificationToUser(
        n.user_id,
        {
          title: n.title,
          body: n.message,
          url: n.link,
          tag: `event-reminder-${event.id}`,
        },
        'reminders'
      )
    )
  ).catch(() => {});

  return { success: true, count: notifications.length };
}

export async function pingPendingAttendeesAction(eventId, token) {
  const { data: event, error: eventErr } = await supabaseAdmin
    .from('events')
    .select('id, title, date, time, status, community_id, cohost_community_ids')
    .eq('id', eventId)
    .single();
  if (eventErr || !event) throw new Error('Event not found');
  const { user } = await verifyEventManager(token, event, { allowCoHost: true });
  if (event.status === 'cancelled') {
    return { error: 'This event was cancelled.' };
  }
  if (event.date) {
    const dayStartUtc = new Date(`${String(event.date).slice(0, 10)}T00:00:00Z`).getTime() - 2 * 60 * 60 * 1000;
    const dayEndUtc = new Date(`${String(event.date).slice(0, 10)}T23:59:59Z`).getTime() + 4 * 60 * 60 * 1000;
    const nowMs = Date.now();
    if (nowMs < dayStartUtc) {
      return { error: 'Nudge Not Here Yet only opens on the day of the event.' };
    }
    if (nowMs > dayEndUtc) {
      return { error: 'This event has already finished.' };
    }
  }

  const { data: rsvps, error: rsvpErr } = await supabaseAdmin
    .from('event_rsvps')
    .select('user_id, status, checked_in')
    .eq('event_id', eventId);
  if (rsvpErr) throw new Error('Failed to load attendees: ' + rsvpErr.message);

  const pending = (rsvps || []).filter(
    (r) =>
      r.user_id &&
      r.user_id !== user.id &&
      (r.status === 'going' || !r.status) &&
      !r.checked_in &&
      r.status !== 'checked_in'
  );
  if (pending.length === 0) {
    return { success: true, count: 0, message: 'Everyone registered is already checked in!' };
  }

  const title = `📍 Gathering now: ${event.title}`;
  const message = `We’re gathering for ${event.title} — are you still on your way? Tap to check in or let us know in Event Q&A.`;
  const link = `/events/${event.id}?prompt=checkin`;

  const notifications = pending.map((r) => ({
    user_id: r.user_id,
    type: 'reminder',
    title,
    message,
    link,
    is_read: false,
  }));

  const { error: notifErr } = await supabaseAdmin.from('notifications').insert(notifications);
  if (notifErr) throw new Error('Failed to notify pending attendees: ' + notifErr.message);

  Promise.allSettled(
    notifications.slice(0, 150).map((n) =>
      sendPushNotificationToUser(
        n.user_id,
        {
          title: n.title,
          body: n.message,
          url: n.link,
          tag: `pending-nudge-${event.id}`,
          actions: [
            { action: 'checkin', title: '👋 Check In' },
            { action: 'open', title: 'View Event' },
          ],
          actionUrls: {
            checkin: `/events/${event.id}?prompt=checkin`,
            open: `/events/${event.id}`,
          },
        },
        'reminders'
      )
    )
  ).catch(() => {});

  return { success: true, count: notifications.length };
}

export async function nudgeNonRespondersAction(eventId, token) {
  const { data: event, error: eventErr } = await supabaseAdmin
    .from('events')
    .select('id, title, date, time, status, community_id, cohost_community_ids')
    .eq('id', eventId)
    .single();
  if (eventErr || !event) throw new Error('Event not found');
  const { user } = await verifyEventManager(token, event, { allowCoHost: true });
  if (event.status === 'cancelled') {
    return { error: 'This event was cancelled.' };
  }
  if (event.date) {
    const dayEndUtc = new Date(`${String(event.date).slice(0, 10)}T23:59:59Z`).getTime() + 2 * 60 * 60 * 1000;
    if (Date.now() > dayEndUtc) {
      return { error: 'This event has already passed.' };
    }
  }

  const commIds = [
    event.community_id,
    ...(Array.isArray(event.cohost_community_ids) ? event.cohost_community_ids : []),
  ].filter(Boolean);

  const [{ data: members }, { data: rsvps }, { data: hostRow }] = await Promise.all([
    supabaseAdmin
      .from('community_memberships')
      .select('user_id')
      .in('community_id', commIds),
    supabaseAdmin
      .from('event_rsvps')
      .select('user_id, status')
      .eq('event_id', eventId),
    supabaseAdmin
      .from('users')
      .select('name')
      .eq('id', user.id)
      .maybeSingle(),
  ]);

  const respondedIds = new Set((rsvps || []).map((r) => r.user_id).filter(Boolean));
  const goingCount = (rsvps || []).filter(
    (r) => r.status === 'going' || r.status === 'checked_in'
  ).length;

  const memberIds = Array.from(
    new Set(
      (members || [])
        .map((m) => m.user_id)
        .filter((uid) => uid && uid !== user.id && !respondedIds.has(uid))
    )
  );

  if (memberIds.length === 0) {
    return { success: true, count: 0, message: 'Everyone in the group has already replied!' };
  }

  // Dedupe: skip anyone already nudged for this event
  const { data: existingNudges } = await supabaseAdmin
    .from('notifications')
    .select('user_id')
    .ilike('link', `/events/${event.id}%`)
    .ilike('title', '%Are you free for%')
    .in('user_id', memberIds);
  const alreadyNudged = new Set((existingNudges || []).map((n) => n.user_id));

  const targetIds = memberIds.filter((uid) => !alreadyNudged.has(uid));
  if (targetIds.length === 0) {
    return { success: true, count: 0, message: 'All non-responders have already been nudged.' };
  }

  const hostFirst = String(hostRow?.name || 'the host').trim().split(/\s+/)[0];
  const title = `📅 Are you free for ${event.title}?`;
  const countStr = goingCount > 0 ? `${goingCount} ${goingCount === 1 ? 'person is' : 'people are'} going` : 'Spaces are open';
  const message = `${countStr} on ${event.date || 'this date'}${event.time ? ' at ' + event.time : ''}. Tap Going or Can't Go so ${hostFirst} knows numbers!`;
  const link = `/events/${event.id}`;

  const notifications = targetIds.map((uid) => ({
    user_id: uid,
    type: 'reminder',
    title,
    message,
    link,
    is_read: false,
  }));

  const { error: insertErr } = await supabaseAdmin.from('notifications').insert(notifications);
  if (insertErr) throw new Error('Failed to nudge non-responders: ' + insertErr.message);

  Promise.allSettled(
    notifications.slice(0, 150).map((n) =>
      sendPushNotificationToUser(
        n.user_id,
        { title: n.title, body: n.message, url: n.link, tag: `rsvp-nudge-${event.id}` },
        'reminders'
      )
    )
  ).catch(() => {});

  return { success: true, count: notifications.length };
}

export async function wrapUpEventPhotosAction(eventId, token) {
  const { data: event, error: eventErr } = await supabaseAdmin
    .from('events')
    .select('id, title, date, time, status, community_id, cohost_community_ids')
    .eq('id', eventId)
    .single();
  if (eventErr || !event) throw new Error('Event not found');
  const { user } = await verifyEventManager(token, event, { allowCoHost: true });
  if (event.status === 'cancelled') {
    return { error: 'This event was cancelled.' };
  }
  if (event.date) {
    // Strictly block asking for photos before the day of the event (with 1h BST tolerance)
    const eventDayStartUtc = new Date(`${String(event.date).slice(0, 10)}T00:00:00Z`).getTime() - 60 * 60 * 1000;
    if (Date.now() < eventDayStartUtc) {
      return { error: 'You can only ask attendees for photos & reviews starting on the day of the event.' };
    }
  }

  const { data: rsvps, error: rsvpErr } = await supabaseAdmin
    .from('event_rsvps')
    .select('user_id, status, checked_in')
    .eq('event_id', eventId);
  if (rsvpErr) throw new Error('Failed to load attendees: ' + rsvpErr.message);

  const checkedIn = (rsvps || []).filter(
    (r) => r.user_id && r.user_id !== user.id && (r.checked_in || r.status === 'checked_in')
  );
  const recipients =
    checkedIn.length > 0
      ? checkedIn
      : (rsvps || []).filter((r) => r.user_id && r.user_id !== user.id && (r.status === 'going' || !r.status));

  if (recipients.length === 0) {
    return { success: true, count: 0, message: 'No attendees to notify yet.' };
  }

  // Check who has already reviewed this group so we don't ask twice
  const recipientIds = recipients.map((r) => r.user_id);
  const { data: existingReviews } = event.community_id
    ? await supabaseAdmin
        .from('reviews')
        .select('user_id')
        .eq('target_id', event.community_id)
        .in('user_id', recipientIds)
    : { data: [] };
  const reviewedUserIds = new Set((existingReviews || []).map((r) => r.user_id));

  const notifications = recipients.map((r) => {
    const alreadyReviewed = reviewedUserIds.has(r.user_id);
    return {
      user_id: r.user_id,
      type: 'event',
      title: alreadyReviewed
        ? `📸 Thanks for coming to ${event.title}!`
        : `✨ How was ${event.title}?`,
      message: alreadyReviewed
        ? `The shared album for ${event.title} is open — add your favourite photos or videos and say hi to people you met!`
        : `Tap to leave a quick rating, add your photos or videos, and say hi to people you met!`,
      link: alreadyReviewed
        ? `/events/${event.id}?prompt=photos`
        : `/events/${event.id}?prompt=review`,
      is_read: false,
    };
  });

  const { error: notifErr } = await supabaseAdmin.from('notifications').insert(notifications);
  if (notifErr) throw new Error('Failed to send photo album prompt: ' + notifErr.message);

  Promise.allSettled(
    notifications.slice(0, 150).map((n) => {
      const alreadyReviewed = reviewedUserIds.has(n.user_id);
      return sendPushNotificationToUser(
        n.user_id,
        {
          title: n.title,
          body: n.message,
          url: n.link,
          tag: `event-wrapup-${event.id}`,
          actions: alreadyReviewed
            ? [
                { action: 'photos', title: '📸 Add Media' },
                { action: 'open', title: 'Who You Met' },
              ]
            : [
                { action: 'review', title: '⭐ Rate Meetup' },
                { action: 'photos', title: '📸 Add Media' },
              ],
          actionUrls: {
            review: `/events/${event.id}?prompt=review`,
            photos: `/events/${event.id}?prompt=photos`,
            open: `/events/${event.id}#afterglow`,
          },
        },
        'reminders'
      );
    })
  ).catch(() => {});

  return { success: true, count: notifications.length };
}

export async function createSelfNotificationAction(notification, token) {
  const user = await verifyUser(token);
  
  const payload = {
    user_id: user.id,
    type: notification.type || 'reminder',
    title: notification.title || 'Notification',
    message: notification.message || '',
    link: notification.link || '/',
    is_read: false
  };

  const { data, error } = await supabaseAdmin
    .from('notifications')
    .insert([payload])
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function promoteMemberAction(communityId, memberId, newRole, token) {
  const { user, isAdmin } = await verifyCommunityManager(token, communityId, { leaderOnly: true });
  if (!['Member', 'Co-Leader'].includes(newRole)) throw new Error("Invalid role");
  if (memberId === user.id && !isAdmin) throw new Error("You cannot change your own role");
  
  const targetRole = await getCommunityRole(memberId, communityId);
  if (targetRole === 'Leader') throw new Error("The community leader's role cannot be changed");
  
  // Check if membership row exists
  const { data: existing } = await supabaseAdmin.from('community_memberships')
    .select('id')
    .match({ community_id: communityId, user_id: memberId })
    .maybeSingle();

  if (existing) {
    const { error } = await supabaseAdmin.from('community_memberships')
      .update({ role: newRole })
      .eq('id', existing.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabaseAdmin.from('community_memberships').insert({
      community_id: communityId,
      user_id: memberId,
      role: newRole,
      joined_at: new Date().toISOString()
    });
    if (error) throw new Error(error.message);
  }
  return true;
}

export async function createPollAction(communityId, question, options, token, channel = 'general') {
  const { user: caller, isAdmin } = await verifyCommunityManager(token, communityId);
  const db = getSupabaseClient(token);
  await ensureRlsManagerMembership(db, caller.id, communityId, isAdmin);

  const cleanQuestion = String(question || '').trim();
  const cleanOptions = (Array.isArray(options) ? options : [])
    .map((o) => String(o || '').trim())
    .filter(Boolean)
    .slice(0, 8);

  if (!cleanQuestion || cleanOptions.length < 2) {
    throw new Error("A poll needs a question and at least 2 options.");
  }

  const { data, error } = await db
    .from('polls')
    .insert({
      community_id: communityId,
      channel: channel || 'general',
      question: cleanQuestion,
      options: cleanOptions,
      created_by: caller.id,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  // Notify community members so they can immediately jump to vote on the Community Page
  try {
    const [{ data: comm }, { data: members }] = await Promise.all([
      db.from('communities').select('name').eq('id', communityId).maybeSingle(),
      db.from('community_memberships').select('user_id').eq('community_id', communityId),
    ]);
    const memberIds = Array.from(new Set((members || []).map((m) => m.user_id).filter((id) => id && id !== caller.id)));
    if (memberIds.length > 0) {
      const notifs = memberIds.map((uid) => ({
        user_id: uid,
        type: 'poll',
        title: `📊 New Poll in ${comm?.name || 'your community'}`,
        message: `"${cleanQuestion}" — Tap to cast your vote!`,
        link: `/community/${communityId}?tab=feed`,
        is_read: false,
      }));
      await db.from('notifications').insert(notifs);
    }
  } catch (notifErr) {
    console.warn('Could not notify members of new poll:', notifErr?.message || notifErr);
  }

  return data;
}

export async function votePollAction(pollId, userId, optionIndex, token) {
  await verifyUser(token, userId);
  const db = getSupabaseClient(token);

  const { data, error } = await db
    .from('poll_votes')
    .upsert(
      [
        {
          poll_id: pollId,
          user_id: userId,
          option_index: Number(optionIndex),
        },
      ],
      { onConflict: 'poll_id,user_id' }
    )
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function deletePollAction(pollId, communityId, token) {
  const { user: caller, isAdmin } = await verifyCommunityManager(token, communityId);
  const db = getSupabaseClient(token);
  await ensureRlsManagerMembership(db, caller.id, communityId, isAdmin);

  const { data: pollRow } = await supabaseAdmin
    .from('polls')
    .select('id, community_id')
    .eq('id', pollId)
    .eq('community_id', communityId)
    .maybeSingle();
  if (!pollRow) {
    throw new Error('Poll not found in this community');
  }

  await db.from('poll_votes').delete().eq('poll_id', pollId);
  const { error } = await db.from('polls').delete().eq('id', pollId).eq('community_id', communityId);
  if (error) throw new Error(error.message);
  return true;
}

export async function removeMemberAction(communityId, memberId, token) {
  const { role: callerRole } = await verifyCommunityManager(token, communityId);
  const targetRole = await getCommunityRole(memberId, communityId);
  if (targetRole === 'Leader') throw new Error("The community leader cannot be removed");
  if (targetRole === 'Co-Leader' && callerRole !== 'Leader' && callerRole !== 'Admin') {
    throw new Error("Only the leader can remove a co-leader");
  }
  const { error } = await supabaseAdmin.from('community_memberships')
    .delete()
    .match({ community_id: communityId, user_id: memberId });
  if (error) throw new Error(error.message);
  return true;
}



export async function sendDirectMessageAction(senderId, receiverId, text, image, parentId, token) {
  const caller = await verifyUser(token, senderId);
  if (!receiverId || receiverId === senderId) {
    throw new Error('Invalid recipient.');
  }
  if (!isAdminUser(caller)) {
    const [{ data: receiver }, { data: blockRows }] = await Promise.all([
      supabaseAdmin
        .from('users')
        .select('privacy_dms')
        .eq('id', receiverId)
        .maybeSingle(),
      supabaseAdmin
        .from('user_blocks')
        .select('blocker_id, blocked_id')
        .or(`and(blocker_id.eq.${senderId},blocked_id.eq.${receiverId}),and(blocker_id.eq.${receiverId},blocked_id.eq.${senderId})`),
    ]);

    if (Array.isArray(blockRows) && blockRows.length > 0) {
      throw new Error('Direct messages are unavailable between these accounts.');
    }
    if (receiver?.privacy_dms === 'nobody') {
      throw new Error('This member has disabled direct messages in their privacy settings.');
    }
    if (receiver?.privacy_dms === 'communities') {
      const [{ data: senderMems }, { data: receiverMems }] = await Promise.all([
        supabaseAdmin.from('community_memberships').select('community_id, role').eq('user_id', senderId),
        supabaseAdmin.from('community_memberships').select('community_id, role').eq('user_id', receiverId),
      ]);
      const senderSet = new Set(
        (senderMems || [])
          .filter((m) => m?.community_id && !String(m.community_id).startsWith('_') && m.role !== 'Pending')
          .map((m) => m.community_id)
      );
      const sharesCommunity = (receiverMems || []).some(
        (m) => m?.community_id && !String(m.community_id).startsWith('_') && m.role !== 'Pending' && senderSet.has(m.community_id)
      );
      if (!sharesCommunity) {
        throw new Error('This member only accepts direct messages from people in shared communities.');
      }
    }
  }
  const { data, error } = await supabaseAdmin.from('direct_messages').insert([{
    sender_id: senderId, receiver_id: receiverId, text, image, parent_id: parentId || null
  }]).select().single();
  
  if (error) throw new Error(error.message);
  
  // Send push notification respecting 'messages' category preference
  const { data: sender } = await supabaseAdmin.from('users').select('name').eq('id', senderId).maybeSingle();
  sendPushNotificationToUser(
    receiverId,
    {
      title: `New message from ${sender?.name || 'someone'}`,
      body: text || (image ? 'Sent an image' : 'Sent a message'),
      url: `/chat/dm/${senderId}`,
      tag: `dm-${senderId}`,
    },
    'messages'
  ).catch(() => {});

  return data;
}

export async function deleteMessageAction(messageId, token) {
  const user = await verifyUser(token);
  const { data: msg } = await supabaseAdmin
    .from('messages')
    .select('id, author_id, community_id')
    .eq('id', messageId)
    .maybeSingle();
  if (!msg) return true;

  const isAuthor = msg.author_id === user.id;
  if (!isAuthor && !isAdminUser(user)) {
    const role = msg.community_id ? await getCommunityRole(user.id, msg.community_id) : null;
    if (role !== 'Leader' && role !== 'Co-Leader') {
      throw new Error('Forbidden: You can only delete your own messages');
    }
  }

  await supabaseAdmin.from('message_reactions').delete().eq('message_id', messageId);
  const { error } = await supabaseAdmin.from('messages').delete().eq('id', messageId);
  if (error) throw new Error(error.message);
  return true;
}

export async function deleteDirectMessageAction(messageId, token) {
  const user = await verifyUser(token);
  const { data: msg } = await supabaseAdmin
    .from('direct_messages')
    .select('id, sender_id')
    .eq('id', messageId)
    .maybeSingle();
  if (!msg) return true;

  if (msg.sender_id !== user.id && !isAdminUser(user)) {
    throw new Error('Forbidden: You can only delete your own messages');
  }

  await supabaseAdmin.from('direct_message_reactions').delete().eq('message_id', messageId);
  const { error } = await supabaseAdmin.from('direct_messages').delete().eq('id', messageId);
  if (error) throw new Error(error.message);
  return true;
}

export async function createFeedPostAction(communityId, authorId, content, mediaUrl, isAnnouncement = false, isPinned = false, token) {
  try {
    const caller = await verifyUser(token, authorId);
    const callerIsAdmin = isAdminUser(caller);
    let safeAnnouncement = Boolean(isAnnouncement);
    let safePinned = Boolean(isPinned);

    if (!callerIsAdmin && communityId) {
      const role = await getCommunityRole(caller.id, communityId);
      if (!role || role === 'Pending') {
        return { error: 'Join this community first before posting.' };
      }
      const isManager = role === 'Leader' || role === 'Co-Leader';
      if ((safeAnnouncement || safePinned) && !isManager) {
        safeAnnouncement = false;
        safePinned = false;
      }
    }

    const { data, error } = await supabaseAdmin.from('feed_posts').insert([{
      community_id: communityId,
      author_id: caller.id,
      text: content || '',
      media: mediaUrl || null,
      likes: 0,
      comments: 0,
      is_announcement: safeAnnouncement,
      is_pinned: safePinned,
    }]).select().single();
    if (error) return { error: error.message };
    return { data };
  } catch (err) {
    return { error: err.message };
  }
}

export async function toggleFeedPostLikeAction(postId, userId, desiredLikeOrIncrement, token) {
  try {
    const caller = await verifyUser(token, userId);
    const { data: post } = await supabaseAdmin
      .from('feed_posts')
      .select('id, likes, community_id')
      .eq('id', postId)
      .maybeSingle();

    if (!post) {
      return { error: 'Post not found' };
    }

    const { data: existingLike } = await supabaseAdmin
      .from('feed_post_likes')
      .select('post_id')
      .eq('post_id', postId)
      .eq('user_id', caller.id)
      .maybeSingle();

    const alreadyLiked = Boolean(existingLike);
    let shouldLike;
    if (typeof desiredLikeOrIncrement === 'boolean') {
      shouldLike = desiredLikeOrIncrement;
    } else if (typeof desiredLikeOrIncrement === 'number' && !Number.isNaN(desiredLikeOrIncrement)) {
      shouldLike = desiredLikeOrIncrement > 0;
    } else {
      shouldLike = !alreadyLiked;
    }

    if (shouldLike && !alreadyLiked) {
      const { error: insErr } = await supabaseAdmin
        .from('feed_post_likes')
        .upsert([{ post_id: postId, user_id: caller.id }], { onConflict: 'post_id,user_id', ignoreDuplicates: true });
      if (insErr) return { error: insErr.message };
    } else if (!shouldLike && alreadyLiked) {
      const { error: delErr } = await supabaseAdmin
        .from('feed_post_likes')
        .delete()
        .eq('post_id', postId)
        .eq('user_id', caller.id);
      if (delErr) return { error: delErr.message };
    }

    const { count } = await supabaseAdmin
      .from('feed_post_likes')
      .select('post_id', { count: 'exact', head: true })
      .eq('post_id', postId);

    const newLikes = typeof count === 'number'
      ? count
      : Math.max(0, (post.likes || 0) + (shouldLike ? 1 : -1));

    await supabaseAdmin.from('feed_posts').update({ likes: newLikes }).eq('id', postId);
    return { liked: shouldLike, likes: newLikes };
  } catch (err) {
    return { error: err.message };
  }
}

export async function createFeedPostCommentAction(postId, communityId, authorId, text, mediaUrl = null, token) {
  try {
    const caller = await verifyUser(token, authorId);
    const { data: post } = await supabaseAdmin
      .from('feed_posts')
      .select('id, comments, author_id, community_id')
      .eq('id', postId)
      .maybeSingle();

    if (!post) {
      return { error: 'Post not found' };
    }

    const resolvedCommunityId = post.community_id || communityId;
    if (!isAdminUser(caller) && resolvedCommunityId) {
      const { data: comm } = await supabaseAdmin
        .from('communities')
        .select('visibility, is_private')
        .eq('id', resolvedCommunityId)
        .maybeSingle();
      if (comm && (comm.visibility === 'private' || comm.visibility === 'invite-only' || comm.is_private)) {
        const role = await getCommunityRole(caller.id, resolvedCommunityId);
        if (!role || role === 'Pending') {
          return { error: 'Join this private community first before commenting.' };
        }
      }
    }

    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const { data, error } = await supabaseAdmin.from('messages').insert([{
      community_id: resolvedCommunityId,
      channel: post.id,
      author_id: authorId,
      text: text,
      timestamp: timestamp,
      image: mediaUrl
    }]).select().single();
    
    if (error) {
      return { error: error.message };
    }
    
    await supabaseAdmin.from('feed_posts').update({ comments: (post.comments || 0) + 1 }).eq('id', post.id);
      
    if (post.author_id && post.author_id !== authorId) {
      const { data: author } = await supabaseAdmin.from('users').select('name').eq('id', authorId).single();
      const targetUrl = resolvedCommunityId ? `/community/${resolvedCommunityId}` : '/app';
      const authorName = author?.name || 'A member';

      try {
        await supabaseAdmin.from('notifications').insert({
          user_id: post.author_id,
          type: 'comment',
          title: `💬 New comment from ${authorName}`,
          message: text,
          link: targetUrl,
          is_read: false,
        });
      } catch (e) {}

      await sendPushNotificationToUser(post.author_id, {
        title: `New comment from ${authorName}`,
        body: text,
        url: targetUrl
      });
    }
    
    return { data };
  } catch (err) {
    return { error: err.message };
  }
}

export async function subscribeToPushNotificationsAction(userId, subscription, token) {
  await verifyUser(token, userId);
  if (!subscription?.endpoint) return false;

  const cleanSub = {
    endpoint: String(subscription.endpoint),
    expirationTime: subscription.expirationTime ?? null,
    keys: subscription.keys && typeof subscription.keys === 'object'
      ? {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
        }
      : undefined,
  };

  const record = await loadPushRecord(userId);
  const filtered = record.subscriptions.filter((s) => s.endpoint !== cleanSub.endpoint);
  record.subscriptions = [...filtered, cleanSub].slice(-6);
  await savePushRecord(userId, record);
  return true;
}

export async function unsubscribeFromPushNotificationsAction(userId, endpoint, token) {
  await verifyUser(token, userId);
  const record = await loadPushRecord(userId);
  record.subscriptions = endpoint
    ? record.subscriptions.filter((s) => s.endpoint !== endpoint)
    : [];
  await savePushRecord(userId, record);
  return true;
}

export async function getNotificationPrefsAction(userId, token) {
  await verifyUser(token, userId);
  const record = await loadPushRecord(userId);
  return {
    prefs: record.prefs || { ...DEFAULT_NOTIFICATION_PREFS },
    deviceCount: record.subscriptions.length,
  };
}

export async function updateNotificationPrefsAction(userId, prefs, token) {
  await verifyUser(token, userId);
  const record = await loadPushRecord(userId);
  record.prefs = { ...DEFAULT_NOTIFICATION_PREFS, ...(record.prefs || {}), ...(prefs || {}) };
  await savePushRecord(userId, record);
  return record.prefs;
}

export async function sendTestPushAction(token) {
  const user = await verifyUser(token);
  return await sendPushNotificationToUser(user.id, {
    title: 'More Community 🔔',
    body: 'Push notifications are live on this device! Tap to open the app.',
    url: '/app',
    tag: 'more-test-push',
  });
}

export async function deleteFeedPostAction(postId, token) {
  const user = await verifyUser(token);
  const { data: post } = await supabaseAdmin.from('feed_posts').select('author_id, community_id').eq('id', postId).maybeSingle();
  if (!post) throw new Error("Post not found");
  if (post.author_id !== user.id && !isAdminUser(user)) {
    const role = await getCommunityRole(user.id, post.community_id);
    if (role !== 'Leader' && role !== 'Co-Leader') throw new Error("Forbidden: You can't delete this post");
  }
  
  // First, delete any comments associated with this post (messages table)
  await supabaseAdmin.from('messages').delete().eq('channel', postId);
  
  // Then, delete the post itself
  const { error } = await supabaseAdmin.from('feed_posts').delete().eq('id', postId);
  if (error) throw new Error(error.message);
  return true;
}

export async function deleteCommentAction(commentId, postId, token) {
  const user = await verifyUser(token);
  const { data: comment } = await supabaseAdmin.from('messages').select('author_id, community_id, channel').eq('id', commentId).maybeSingle();
  if (!comment) throw new Error("Comment not found");
  if (comment.author_id !== user.id && !isAdminUser(user)) {
    const role = await getCommunityRole(user.id, comment.community_id);
    if (role !== 'Leader' && role !== 'Co-Leader') throw new Error("Forbidden: You can't delete this comment");
  }
  
  const { error } = await supabaseAdmin.from('messages').delete().eq('id', commentId);
  if (error) throw new Error(error.message);
  
  const resolvedPostId = comment.channel || postId;
  if (resolvedPostId) {
    const { data: post } = await supabaseAdmin.from('feed_posts').select('comments').eq('id', resolvedPostId).maybeSingle();
    if (post && post.comments > 0) {
      await supabaseAdmin.from('feed_posts').update({ comments: post.comments - 1 }).eq('id', resolvedPostId);
    }
  }
  return true;
}

export async function reportMemberAction(reportedUserId, communityId, reason, token) {
  const reporter = await verifyUser(token);
  const [{ data: targetUser }, { data: reporterRow }, { data: commRow }] = await Promise.all([
    supabaseAdmin.from('users').select('id, name').eq('id', reportedUserId).maybeSingle(),
    supabaseAdmin.from('users').select('id, name').eq('id', reporter.id).maybeSingle(),
    communityId && communityId !== 'dm'
      ? supabaseAdmin.from('communities').select('id, name').eq('id', communityId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  await appendSafetyReport(
    {
      targetType: 'member',
      targetId: reportedUserId,
      targetName: targetUser?.name || 'Member',
      communityId: communityId || 'dm',
      communityName: commRow?.name || (communityId === 'dm' ? 'Direct Message' : ''),
      reporterId: reporter.id,
      reporterName: reporterRow?.name || reporter.email || 'Member',
      reason: reason || 'Reported by member',
    },
    reporter.id
  );
  return true;
}

export async function getUserLikesAction(postIds, userId, token) {
  try {
    if (!token) return [];
    const caller = await verifyUser(token, userId);
    let query = supabaseAdmin
      .from('feed_post_likes')
      .select('post_id')
      .eq('user_id', caller.id);

    if (Array.isArray(postIds) && postIds.length > 0) {
      query = query.in('post_id', postIds);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) return [];
    return data.map((row) => row.post_id);
  } catch {
    return [];
  }
}

export async function getCommentsAction(postId, communityIdOrToken, maybeToken) {
  if (!postId) return [];
  const token = maybeToken !== undefined ? maybeToken : communityIdOrToken;

  // Verify postId is a real feed_post (never allow reading chat channels like 'general' or side-groups)
  const { data: post } = await supabaseAdmin
    .from('feed_posts')
    .select('id, community_id')
    .eq('id', postId)
    .maybeSingle();

  if (!post) return [];

  if (post.community_id) {
    const { data: comm } = await supabaseAdmin
      .from('communities')
      .select('visibility, is_private')
      .eq('id', post.community_id)
      .maybeSingle();
    if (comm && (comm.visibility === 'private' || comm.visibility === 'invite-only' || comm.is_private)) {
      if (!token) return [];
      try {
        const caller = await verifyUser(token);
        if (!isAdminUser(caller)) {
          const role = await getCommunityRole(caller.id, post.community_id);
          if (!role || role === 'Pending') return [];
        }
      } catch {
        return [];
      }
    }
  }

  const { data, error } = await supabaseAdmin.from('messages')
    .select('*')
    .eq('channel', post.id)
    .order('created_at', { ascending: true });
  if (error) {
    console.warn('getCommentsAction error:', error.message);
    return [];
  }
  return data || [];
}

export async function updateMessageAction(messageId, updates, token) {
  const user = await verifyUser(token);
  const { data: message } = await supabaseAdmin.from('messages').select('author_id, community_id').eq('id', messageId).maybeSingle();
  if (!message) throw new Error("Message not found");
  if (message.author_id !== user.id && !isAdminUser(user)) {
    const role = await getCommunityRole(user.id, message.community_id);
    if (role !== 'Leader' && role !== 'Co-Leader') throw new Error("Forbidden: You can't edit this message");
  }
  const safeUpdates = {};
  if (updates?.text !== undefined) safeUpdates.text = String(updates.text);
  if (updates?.image !== undefined) safeUpdates.image = updates.image || null;
  if (Object.keys(safeUpdates).length === 0) {
    throw new Error("No editable message fields provided");
  }
  const { data, error } = await supabaseAdmin
    .from('messages')
    .update(safeUpdates)
    .eq('id', messageId)
    .select()
    .single();
    
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

// Postgres/PostgREST codes meaning "this optional table doesn't exist in this deployment".
const MISSING_TABLE_CODES = ['42P01', 'PGRST205', 'PGRST200'];

export async function deleteCommunityAction(communityId, token, confirmName) {
  try {
    const { data: community } = await supabaseAdmin
      .from('communities')
      .select('id, name, tags, external_links')
      .eq('id', communityId)
      .maybeSingle();
    if (!community) throw new Error("Community not found");
    if (community.id === 'more-leaders-network') throw new Error("This community cannot be deleted");

    // Official network chapters can ONLY be permanently deleted by Founding Parent HQ or Platform Admin.
    // Local chapter leads must use "Step Down & Return to HQ" so members & history aren't wiped out.
    const caller = await verifyUser(token);
    const chSettings = parseCommunitySettingsRow(community);
    const parentId = chSettings.parent_community_id || null;
    if (parentId && !isAdminUser(caller)) {
      const { data: parentRow } = await supabaseAdmin
        .from('communities')
        .select('id, name, leader_id')
        .eq('id', parentId)
        .maybeSingle();
      if (parentRow) {
        if (parentRow.leader_id !== caller.id) {
          throw new Error(
            `Official chapters of ${parentRow.name || 'this network'} can only be deleted by Founding HQ. Use "Step Down & Return to HQ" in Settings instead.`
          );
        }
      } else {
        // Orphaned chapter whose parent HQ no longer exists: fall back to chapter leader authorization
        await verifyCommunityManager(token, communityId, { leaderOnly: true });
      }
    } else {
      // Standalone community: only the Leader (or a platform admin) may delete; Co-Leaders may not.
      await verifyCommunityManager(token, communityId, { leaderOnly: true });
    }

    // Server-side repeat of the UI safeguard: caller must supply the exact community name.
    if (!confirmName || confirmName !== community.name) {
      throw new Error("Confirmation name does not match the community name");
    }

    // Fail-fast, ordered cleanup: children first, the community row LAST.
    // If any step fails we abort BEFORE the community is removed, so the group is never left half-deleted
    // without a parent (the operation can simply be retried).
    const run = async (label, promise, { optional = false } = {}) => {
      const { error } = await promise;
      if (error && !(optional && MISSING_TABLE_CODES.includes(error.code))) {
        throw new Error(`Failed while deleting ${label}: ${error.message}`);
      }
    };

    const { data: eventRows } = await supabaseAdmin.from('events').select('id').eq('community_id', communityId);
    const eventIds = (eventRows || []).map(e => e.id);
    if (eventIds.length > 0) {
      await run('event RSVPs', supabaseAdmin.from('event_rsvps').delete().in('event_id', eventIds), { optional: true });
    }

    const { data: pollRows } = await supabaseAdmin.from('polls').select('id').eq('community_id', communityId);
    const pollIds = (pollRows || []).map(p => p.id);
    if (pollIds.length > 0) {
      await run('poll votes', supabaseAdmin.from('poll_votes').delete().in('poll_id', pollIds), { optional: true });
    }
    await run('polls', supabaseAdmin.from('polls').delete().eq('community_id', communityId), { optional: true });

    await run('messages', supabaseAdmin.from('messages').delete().eq('community_id', communityId));
    await run('feed posts', supabaseAdmin.from('feed_posts').delete().eq('community_id', communityId));
    await run('channels', supabaseAdmin.from('channels').delete().eq('community_id', communityId));
    await run('events', supabaseAdmin.from('events').delete().eq('community_id', communityId));
    await run('memberships', supabaseAdmin.from('community_memberships').delete().eq('community_id', communityId));

    const { error } = await supabaseAdmin.from('communities').delete().eq('id', communityId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
}

export async function deleteUserAction(userId, token) {
  try {
    const caller = await verifyUser(token, undefined, { allowSuspended: true });
    // Users may delete only their own account; platform admins may delete any non-admin account.
    if (caller.id !== userId && !isAdminUser(caller)) {
      throw new Error("Unauthorized: You can only delete your own account");
    }
    const db = hasValidServiceKey ? supabaseAdmin : getSupabaseClient(token);

    if (caller.id !== userId && hasValidServiceKey) {
      const { data: authTarget } = await supabaseAdmin.auth.admin.getUserById(userId);
      const targetEmail = authTarget?.user?.email?.toLowerCase() || '';
      if (targetEmail && ADMIN_EMAILS.includes(targetEmail)) {
        throw new Error("Protected account: Platform administrator accounts cannot be removed.");
      }
    }

    // Collect going RSVPs so freed spots can backfill waitlists
    const { data: goingRsvps } = await db
      .from('event_rsvps')
      .select('event_id')
      .eq('user_id', userId)
      .in('status', ['going', 'checked_in']);

    // Clean up all related records across child tables safely
    const safeCleanup = async (promise) => {
      try { await promise; } catch (e) {}
    };

    await Promise.all([
      safeCleanup(db.from('community_memberships').delete().eq('user_id', userId)),
      safeCleanup(db.from('event_rsvps').delete().eq('user_id', userId)),
      safeCleanup(db.from('notifications').delete().eq('user_id', userId)),
      safeCleanup(db.from('chat_read_receipts').delete().eq('user_id', userId)),
      safeCleanup(db.from('event_carpool_passengers').delete().eq('user_id', userId)),
      safeCleanup(db.from('event_carpools').delete().eq('driver_id', userId)),
      safeCleanup(db.from('event_comments').delete().eq('author_id', userId)),
      safeCleanup(db.from('poll_votes').delete().eq('user_id', userId)),
      safeCleanup(db.from('polls').update({ created_by: null }).eq('created_by', userId)),
      safeCleanup(db.from('community_photos').update({ uploaded_by: null }).eq('uploaded_by', userId)),
      safeCleanup(db.from('reviews').delete().eq('user_id', userId)),
      safeCleanup(db.from('message_reactions').delete().eq('user_id', userId)),
      safeCleanup(db.from('direct_message_reactions').delete().eq('user_id', userId)),
      safeCleanup(db.from('feed_post_likes').delete().eq('user_id', userId)),
      safeCleanup(db.from('feed_post_comments').delete().eq('author_id', userId)),
      safeCleanup(db.from('feed_posts').delete().eq('author_id', userId)),
      safeCleanup(db.from('messages').delete().eq('author_id', userId)),
      safeCleanup(db.from('direct_messages').delete().or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)),
      safeCleanup(db.from('user_blocks').delete().or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`)),
      safeCleanup(db.from('event_rsvp_emergency_contacts').delete().eq('user_id', userId)),
      safeCleanup(db.from('community_waiver_signatures').delete().eq('user_id', userId)),
      safeCleanup(db.from('event_crew_signups').delete().eq('user_id', userId)),
      safeCleanup(db.from('user_email_preferences').delete().eq('user_id', userId)),
      safeCleanup(db.from('user_push_subscriptions').delete().eq('user_id', userId)),
      safeCleanup(db.from('partner_proposals').delete().eq('proposer_user_id', userId)),
      safeCleanup(db.from('community_pitch_backers').delete().eq('user_id', userId)),
      safeCleanup(db.from('community_dues_records').delete().eq('user_id', userId)),
      safeCleanup(db.from('communities').update({ leader_id: null }).eq('leader_id', userId)),
    ]);

    // Clean up uploaded files in user's storage folder (best-effort)
    try {
      const { data: rootFiles } = await db.storage.from('uploads').list(userId, { limit: 100 });
      const paths = (rootFiles || []).filter((f) => f?.name && f.id).map((f) => `${userId}/${f.name}`);
      if (paths.length > 0) {
        await db.storage.from('uploads').remove(paths);
      }
    } catch {}

    const { error: dbError } = await db.from('users').delete().eq('id', userId);
    if (dbError) throw new Error(dbError.message);

    // Backfill waitlists for any freed event spots
    if (Array.isArray(goingRsvps) && goingRsvps.length > 0) {
      await Promise.allSettled(goingRsvps.map((r) => handleWaitlistBackfillAfterSpotFreed(r.event_id)));
    }

    if (hasValidServiceKey) {
      const { error: authErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
      if (authErr && !String(authErr.message || '').toLowerCase().includes('not found')) {
        throw new Error(`Profile removed, but login deletion failed: ${authErr.message}`);
      }
    }

    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
}


export async function submitReviewAction(userId, targetId, targetType, rating, content, token) {
  const caller = await verifyUser(token, userId);
  
  if (!userId || !targetId || !targetType || !rating) {
    throw new Error("Missing required fields for review");
  }
  if (rating < 1 || rating > 5) {
    throw new Error("Rating must be between 1 and 5");
  }

  // Airbnb-style Verified Attendance Enforcement:
  // On hosted communities, ONLY people who checked in or held a confirmed RSVP to a started/past session
  // (or site admins) can submit a review. Unclaimed public directory listings remain open to signed-in users.
  if (targetType === 'community' && !isAdminUser(caller)) {
    const { data: commRow } = await supabaseAdmin
      .from('communities')
      .select('id, external_links, tags')
      .eq('id', targetId)
      .maybeSingle();
    const rawLinks = Array.isArray(commRow?.external_links) ? commRow.external_links : [];
    const settingsObj = rawLinks.find((item) => item && item.__type === 'community_settings') || {};
    const isDirectory = settingsObj.listing_mode === 'directory';

    if (!isDirectory) {
      const { data: commEvents } = await supabaseAdmin
        .from('events')
        .select('id, date')
        .eq('community_id', targetId);
      const eventIds = (commEvents || []).map((e) => e.id).filter(Boolean);
      const eventDateById = new Map((commEvents || []).map((e) => [e.id, e.date]));
      const todayIso = new Date().toISOString().split('T')[0];

      let hasAttended = false;
      if (eventIds.length > 0) {
        const { data: userRsvps } = await supabaseAdmin
          .from('event_rsvps')
          .select('event_id, status, checked_in')
          .eq('user_id', userId)
          .in('event_id', eventIds)
          .neq('status', 'declined');
        hasAttended = (userRsvps || []).some((r) => {
          if (r.checked_in || r.status === 'checked_in') return true;
          const evDate = String(eventDateById.get(r.event_id) || '').slice(0, 10);
          return Boolean(evDate && evDate <= todayIso);
        });
      }

      if (!hasAttended) {
        throw new Error('Only attendees who have been to a session can leave a review for this community.');
      }
    }
  }

  const reviewId = crypto.randomUUID();
  const { data, error } = await supabaseAdmin
    .from("reviews")
    .insert([
      {
        id: reviewId,
        user_id: userId,
        target_id: targetId,
        target_type: targetType,
        rating,
        content
      }
    ])
    .select()
    .single();

  if (error) {
    console.error("Error submitting review:", error);
    // The insert may have succeeded but select failed (RLS), return constructed review
    return {
      id: reviewId,
      user_id: userId,
      target_id: targetId,
      target_type: targetType,
      rating,
      content,
      created_at: new Date().toISOString()
    };
  }

  return data;
}

// ─── Admin Moderation Actions ─────────────────────────────
export async function dismissFlagAction(communityId, token) {
  await verifyAdmin(token);
  const { error } = await supabaseAdmin.from('communities').update({ is_flagged: false, flag_reason: null }).eq('id', communityId);
  if (error) throw new Error(error.message);
  return true;
}

export async function banCommunityAction(communityId, token) {
  await verifyAdmin(token);
  const { error } = await supabaseAdmin.from('communities').update({ is_banned: true, is_flagged: false, flag_reason: null }).eq('id', communityId);
  if (error) throw new Error(error.message);
  return true;
}

export async function unbanCommunityAction(communityId, token) {
  await verifyAdmin(token);
  const { error } = await supabaseAdmin.from('communities').update({ is_banned: false }).eq('id', communityId);
  if (error) throw new Error(error.message);
  return true;
}

export async function addReactionAction(messageId, isDirectMessage, emoji, userId, token) {
  await verifyUser(token, userId);
  const table = isDirectMessage ? 'direct_message_reactions' : 'message_reactions';
  
  const { data, error } = await supabaseAdmin.from(table).insert({
    message_id: messageId,
    user_id: userId,
    emoji: emoji
  }).select().single();
  
  if (error) {
    if (error.code === '23505') return { success: true }; // already reacted
    throw new Error(error.message);
  }
  return data;
}

export async function removeReactionAction(messageId, isDirectMessage, emoji, userId, token) {
  await verifyUser(token, userId);
  const table = isDirectMessage ? 'direct_message_reactions' : 'message_reactions';
  
  const { error } = await supabaseAdmin.from(table)
    .delete()
    .eq('message_id', messageId)
    .eq('user_id', userId)
    .eq('emoji', emoji);
    
  if (error) throw new Error(error.message);
  return true;
}

// ─── Event Carpools & Discussion ─────────────────────────
function isMissingOptionalTable(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return MISSING_TABLE_CODES.includes(code) || msg.includes('schema cache') || msg.includes('does not exist');
}

const isMissingCarpoolRelation = isMissingOptionalTable;

export async function offerCarpoolAction(eventId, offerData, token) {
  const authUser = await verifyUser(token);
  const db = getSupabaseClient(token);

  // Safety & Trust Gate: Only members who have attended at least 1 in-person meetup (or Leaders/Co-Leaders/Admins) can offer a ride share
  if (!isAdminUser(authUser)) {
    const { data: ev } = await supabaseAdmin.from('events').select('community_id, cohost_community_ids').eq('id', eventId).maybeSingle();
    const commIds = [ev?.community_id, ...(Array.isArray(ev?.cohost_community_ids) ? ev.cohost_community_ids : [])].filter(Boolean);
    const roles = await Promise.all(commIds.map(cid => getCommunityRole(authUser.id, cid, supabaseAdmin)));
    const isManager = roles.some(r => r === 'Leader' || r === 'Co-Leader');

    if (!isManager) {
      const todayIso = new Date().toISOString().split('T')[0];
      const { data: myRsvps } = await supabaseAdmin
        .from('event_rsvps')
        .select('event_id, status, checked_in')
        .eq('user_id', authUser.id);
      const goingEventIds = (myRsvps || [])
        .filter(r => r.status === 'going' || r.status === 'checked_in' || r.checked_in)
        .map(r => r.event_id);
      const hasCheckedInAny = (myRsvps || []).some(r => r.checked_in || r.status === 'checked_in');
      let hasAttendedPastMeetup = hasCheckedInAny;

      if (!hasAttendedPastMeetup && goingEventIds.length > 0) {
        const { data: pastEvents } = await supabaseAdmin
          .from('events')
          .select('id, date')
          .in('id', goingEventIds)
          .lt('date', todayIso)
          .limit(1);
        hasAttendedPastMeetup = Boolean(pastEvents && pastEvents.length > 0);
      }

      if (!hasAttendedPastMeetup) {
        throw new Error('For community safety, offering a carpool ride unlocks after you have attended your first in-person meetup.');
      }
    }
  }

  const payload = {
    id: offerData.id || `cp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    event_id: eventId,
    driver_id: authUser.id,
    origin: String(offerData.origin || '').trim(),
    departure_time: String(offerData.time || '').trim(),
    seats_total: Math.max(1, Math.min(12, Number(offerData.seatsTotal) || 3)),
    flexible_on_route: Boolean(offerData.flexibleOnRoute),
    notes: String(offerData.notes || '').trim(),
    chip_in: String(offerData.chipIn || 'Free').trim(),
  };

  // Replace existing offer from the same driver for this event cleanly
  await db.from('event_carpools')
    .delete()
    .match({ event_id: eventId, driver_id: authUser.id });

  const { data, error } = await db.from('event_carpools')
    .insert(payload)
    .select()
    .single();

  if (error) {
    if (isMissingCarpoolRelation(error)) {
      return { localOnly: true };
    }
    throw new Error(error.message);
  }
  return { carpool: data };
}

export async function reserveCarpoolSeatAction(eventId, carpoolId, token) {
  const authUser = await verifyUser(token);
  const db = getSupabaseClient(token);

  const { data: pool, error: poolErr } = await db.from('event_carpools')
    .select('id, seats_total, driver_id, origin')
    .eq('id', carpoolId)
    .maybeSingle();

  if (poolErr) {
    if (isMissingCarpoolRelation(poolErr)) return { localOnly: true };
    throw new Error(poolErr.message);
  }
  if (!pool) {
    return { localOnly: true };
  }

  const { data: currentPassengers, error: passErr } = await db.from('event_carpool_passengers')
    .select('user_id')
    .eq('carpool_id', carpoolId);

  if (passErr) {
    if (isMissingCarpoolRelation(passErr)) return { localOnly: true };
    throw new Error(passErr.message);
  }

  if ((currentPassengers || []).some(r => r.user_id === authUser.id)) {
    return { alreadyReserved: true };
  }
  if ((currentPassengers || []).length >= (Number(pool.seats_total) || 0)) {
    throw new Error('Sorry, this lift just filled up!');
  }

  const { error: insErr } = await db.from('event_carpool_passengers').insert({
    carpool_id: carpoolId,
    event_id: eventId,
    user_id: authUser.id,
  });

  if (insErr) {
    if (insErr.code === '23505') return { alreadyReserved: true };
    if (isMissingCarpoolRelation(insErr)) return { localOnly: true };
    throw new Error(insErr.message);
  }

  // Notify carpool driver when a seat is reserved
  if (pool.driver_id && pool.driver_id !== authUser.id) {
    try {
      const [{ data: passenger }, { data: ev }] = await Promise.all([
        supabaseAdmin.from('users').select('name').eq('id', authUser.id).maybeSingle(),
        supabaseAdmin.from('events').select('title').eq('id', eventId).maybeSingle(),
      ]);
      const passengerName = passenger?.name || 'A member';
      const eventTitle = ev?.title || 'the event';
      const link = `/events/${eventId}#carpool`;
      await supabaseAdmin.from('notifications').insert({
        user_id: pool.driver_id,
        type: 'carpool',
        title: `🚗 Carpool Seat Reserved`,
        message: `${passengerName} reserved a seat in your lift${pool.origin ? ` from ${pool.origin}` : ''} for "${eventTitle}".`,
        link,
        is_read: false,
      });
      await sendPushNotificationToUser(pool.driver_id, {
        title: '🚗 Carpool Seat Reserved',
        body: `${passengerName} reserved a seat in your lift for "${eventTitle}".`,
        url: link,
      }).catch(() => {});
    } catch (e) {}
  }

  return { reserved: true };
}

export async function cancelCarpoolSeatAction(carpoolId, token) {
  const authUser = await verifyUser(token);
  const db = getSupabaseClient(token);

  const { error } = await db.from('event_carpool_passengers')
    .delete()
    .match({ carpool_id: carpoolId, user_id: authUser.id });

  if (error && !isMissingCarpoolRelation(error)) {
    throw new Error(error.message);
  }
  return { cancelled: true };
}

export async function deleteCarpoolOfferAction(carpoolId, token) {
  const authUser = await verifyUser(token);
  const db = getSupabaseClient(token);

  const { error } = await db.from('event_carpools')
    .delete()
    .match({ id: carpoolId, driver_id: authUser.id });

  if (error && !isMissingCarpoolRelation(error)) {
    throw new Error(error.message);
  }
  return { deleted: true };
}

export async function createEventCommentAction(eventId, text, token, clientCommentId = null) {
  const authUser = await verifyUser(token);
  const cleanedText = String(text || '').trim();
  if (!cleanedText) throw new Error('Please write a message first.');
  if (cleanedText.length > 1000) throw new Error('Messages must be 1,000 characters or fewer.');

  const db = getSupabaseClient(token);
  const id = clientCommentId || `ec_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const payload = {
    id,
    event_id: eventId,
    author_id: authUser.id,
    text: cleanedText,
  };

  const { data, error } = await db.from('event_comments')
    .insert(payload)
    .select()
    .single();

  if (error) {
    if (isMissingOptionalTable(error)) return { localOnly: true };
    throw new Error(error.message);
  }

  // Non-blocking notifications for hosts, co-leaders, co-hosts, and previous thread participants
  if (hasValidServiceKey) {
    try {
      const [{ data: ev }, { data: author }, { data: prevComments }] = await Promise.all([
        supabaseAdmin.from('events').select('title, community_id, cohost_community_ids').eq('id', eventId).maybeSingle(),
        supabaseAdmin.from('users').select('name').eq('id', authUser.id).maybeSingle(),
        supabaseAdmin.from('event_comments').select('author_id').eq('event_id', eventId),
      ]);

      const commIds = new Set();
      if (ev?.community_id) commIds.add(ev.community_id);
      if (Array.isArray(ev?.cohost_community_ids)) {
        ev.cohost_community_ids.filter(Boolean).forEach((cid) => commIds.add(cid));
      }

      const leaderIds = new Set();
      if (commIds.size > 0) {
        const commIdList = Array.from(commIds);
        const [{ data: comms }, { data: coLeaderRows }] = await Promise.all([
          supabaseAdmin.from('communities').select('leader_id').in('id', commIdList),
          supabaseAdmin
            .from('community_memberships')
            .select('user_id, role')
            .in('community_id', commIdList)
            .in('role', ['Leader', 'Co-Leader']),
        ]);
        (comms || []).forEach((c) => { if (c?.leader_id) leaderIds.add(c.leader_id); });
        (coLeaderRows || []).forEach((m) => { if (m?.user_id) leaderIds.add(m.user_id); });
      }

      const recipientIds = new Set();
      leaderIds.forEach((uid) => { if (uid && uid !== authUser.id) recipientIds.add(uid); });
      (prevComments || []).forEach((pc) => {
        if (pc?.author_id && pc.author_id !== authUser.id) recipientIds.add(pc.author_id);
      });

      if (recipientIds.size > 0) {
        const senderName = author?.name || 'Someone';
        const isAuthorHost = leaderIds.has(authUser.id);
        const preview = cleanedText.length > 120 ? `${cleanedText.slice(0, 117)}...` : cleanedText;
        const notifTitle = isAuthorHost
          ? `💬 Host replied on ${ev?.title || 'an event'}`
          : `💬 Event Q&A: ${ev?.title || 'Event discussion'}`;
        const link = `/events/${eventId}#discussion`;

        const rows = Array.from(recipientIds).map((uid) => ({
          user_id: uid,
          title: notifTitle,
          message: `${senderName}: "${preview}"`,
          type: 'event',
          link,
        }));
        await supabaseAdmin.from('notifications').insert(rows);

        await Promise.all(
          Array.from(recipientIds).map((uid) =>
            sendPushNotificationToUser(uid, {
              title: `${senderName} in ${ev?.title || 'Event Q&A'}`,
              body: preview,
              url: link,
            }).catch(() => {})
          )
        );
      }
    } catch {}
  }

  return { comment: data };
}

export async function deleteEventCommentAction(commentId, token) {
  const authUser = await verifyUser(token);
  const db = hasValidServiceKey ? supabaseAdmin : getSupabaseClient(token);

  const { data: comment, error: fetchErr } = await db.from('event_comments')
    .select('id, event_id, author_id')
    .eq('id', commentId)
    .maybeSingle();

  if (fetchErr) {
    if (isMissingOptionalTable(fetchErr)) return { deleted: true, localOnly: true };
    throw new Error(fetchErr.message);
  }
  if (!comment) return { deleted: true };

  if (comment.author_id !== authUser.id && !isAdminUser(authUser)) {
    const { data: ev } = await db.from('events')
      .select('community_id, cohost_community_ids')
      .eq('id', comment.event_id)
      .maybeSingle();
    const communityIds = [
      ev?.community_id,
      ...(Array.isArray(ev?.cohost_community_ids) ? ev.cohost_community_ids : []),
    ].filter(Boolean);
    const roles = await Promise.all(communityIds.map(cid => getCommunityRole(authUser.id, cid, db)));
    if (!roles.some(role => role === 'Leader' || role === 'Co-Leader')) {
      throw new Error('Forbidden: You can only delete your own comments.');
    }
  }

  const { error } = await db.from('event_comments')
    .delete()
    .eq('id', commentId);

  if (error && !isMissingOptionalTable(error)) {
    throw new Error(error.message);
  }
  return { deleted: true };
}

export async function getAdminUserEmailsAction(token) {
  try {
    const caller = await verifyUser(token);
    if (!isAdminUser(caller)) {
      throw new Error('Forbidden: Platform admin privileges required.');
    }
    if (!hasValidServiceKey) {
      return { emails: {}, error: 'Service role key not configured on server.' };
    }

    const emails = {};
    let page = 1;
    const perPage = 1000;
    while (page <= 10) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
      if (error) throw new Error(error.message);
      const batch = data?.users || [];
      batch.forEach((au) => {
        if (au?.id && au?.email) {
          emails[au.id] = au.email;
        }
      });
      if (batch.length < perPage) break;
      page += 1;
    }

    // Also include guest & subscriber emails from private.user_email_index for admin visibility
    try {
      const { data: indexedRows } = await supabaseAdmin.rpc('get_indexed_user_emails');
      if (Array.isArray(indexedRows)) {
        indexedRows.forEach((row) => {
          if (row?.user_id && row?.email && !emails[row.user_id]) {
            emails[row.user_id] = row.email;
          }
        });
      }
    } catch {}

    return { emails };
  } catch (err) {
    return { emails: {}, error: err?.message || 'Failed to load user emails' };
  }
}

// ─── Shared Admin Store & Safety Reports Pipeline ─────────────────────────
async function getPlatformAdminUserIds() {
  const ids = new Set();
  try {
    if (hasValidServiceKey) {
      let page = 1;
      while (page <= 5) {
        const { data } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 500 });
        const batch = data?.users || [];
        batch.forEach((au) => {
          if (au?.id && au?.email && ADMIN_EMAILS.includes(au.email.toLowerCase())) {
            ids.add(au.id);
          }
        });
        if (batch.length < 500) break;
        page += 1;
      }
    }
  } catch (e) {
    console.warn('getPlatformAdminUserIds fallback:', e?.message);
  }
  return Array.from(ids);
}

async function notifyPlatformAdmins({ type = 'alert', title, message, link = '/admin', tag = 'admin-alert' }) {
  const adminIds = await getPlatformAdminUserIds();
  if (adminIds.length === 0) return;

  const rows = adminIds.map((uid) => ({
    user_id: uid,
    type,
    title,
    message,
    link,
    is_read: false,
  }));
  await supabaseAdmin.from('notifications').insert(rows);
  Promise.allSettled(
    adminIds.map((uid) =>
      sendPushNotificationToUser(uid, { title, body: message, url: link, tag }, 'leader_alerts')
    )
  ).catch(() => {});
}

async function getAdminStoreRecord(storeKey, defaultValue) {
  const { data } = await supabaseAdmin
    .from('admin_kv_store')
    .select('key, value')
    .eq('key', storeKey)
    .maybeSingle();
  if (!data || data.value === undefined || data.value === null) {
    return { rowId: null, value: defaultValue };
  }
  return { rowId: data.key, value: data.value };
}

async function saveAdminStoreRecord(storeKey, value, actorUserId) {
  const { error } = await supabaseAdmin
    .from('admin_kv_store')
    .upsert(
      [
        {
          key: storeKey,
          value,
          updated_by: actorUserId || null,
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'key' }
    );
  if (error) throw new Error(error.message);
}

function mapSafetyReportRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    targetName: row.target_name,
    communityId: row.community_id,
    communityName: row.community_name,
    reporterId: row.reporter_id,
    reporterName: row.reporter_name,
    reason: row.reason,
    status: row.status || 'open',
    resolutionNote: row.resolution_note || null,
    resolvedAt: row.resolved_at || null,
    resolvedBy: row.resolved_by || null,
    createdAt: row.created_at,
  };
}

async function appendSafetyReport(reportData, reporterUserId) {
  const reportId = `rpt_${Date.now()}_${randomBytes(3).toString('hex')}`;
  const insertRow = {
    id: reportId,
    target_type: reportData.targetType || 'member',
    target_id: reportData.targetId || null,
    target_name: reportData.targetName || '',
    community_id: reportData.communityId || null,
    community_name: reportData.communityName || '',
    reporter_id: reportData.reporterId || reporterUserId || null,
    reporter_name: reportData.reporterName || 'Member',
    reason: String(reportData.reason || '').slice(0, 1000),
    status: 'open',
  };
  const { data: inserted, error } = await supabaseAdmin
    .from('safety_reports')
    .insert(insertRow)
    .select('*')
    .single();
  if (error) throw new Error(error.message);

  const report = mapSafetyReportRow(inserted);
  const kindLabel = report.targetType === 'community' ? 'Group' : 'Member';
  await notifyPlatformAdmins({
    type: 'alert',
    title: `🚩 Safety Report: ${kindLabel} Flagged`,
    message: `${report.reporterName} reported ${report.targetName}${report.reason ? ` — "${report.reason}"` : ''}. Tap to review in Moderation.`,
    link: '/admin?tab=moderation',
    tag: `safety-report-${report.id}`,
  });

  return report;
}

export async function getSafetyReportsAction(token) {
  await verifyAdmin(token);
  const { data, error } = await supabaseAdmin
    .from('safety_reports')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  return { reports: (data || []).map(mapSafetyReportRow) };
}

export async function resolveSafetyReportAction(reportId, resolutionNote, token) {
  const admin = await verifyAdmin(token);
  const { error } = await supabaseAdmin
    .from('safety_reports')
    .update({
      status: 'resolved',
      resolution_note: resolutionNote || 'Reviewed by admin',
      resolved_at: new Date().toISOString(),
      resolved_by: admin.email || admin.id,
    })
    .eq('id', reportId);
  if (error) throw new Error(error.message);
  return await getSafetyReportsAction(token);
}

export async function getLeaderCrmAction(token) {
  await verifyAdmin(token);
  const { value } = await getAdminStoreRecord('leader_crm', []);
  return { leads: Array.isArray(value) ? value : [] };
}

export async function saveLeaderCrmAction(leads, token) {
  const admin = await verifyAdmin(token);
  const safeLeads = Array.isArray(leads) ? leads.slice(0, 500) : [];
  await saveAdminStoreRecord('leader_crm', safeLeads, admin.id);
  return { leads: safeLeads };
}

export async function getErrorLogsAction(token) {
  await verifyAdmin(token);
  const { data, error } = await supabaseAdmin
    .from('app_error_logs')
    .select('id, created_at, source, severity, route, message, stack, user_id, meta, resolved, resolved_at, resolved_by')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return { logs: data || [] };
}

export async function resolveErrorLogAction(errorId, token) {
  const admin = await verifyAdmin(token);
  const { error } = await supabaseAdmin
    .from('app_error_logs')
    .update({
      resolved: true,
      resolved_at: new Date().toISOString(),
      resolved_by: admin.email || admin.id,
    })
    .eq('id', errorId);
  if (error) throw new Error(error.message);
  return await getErrorLogsAction(token);
}

export async function resolveAllErrorLogsAction(token) {
  const admin = await verifyAdmin(token);
  const { error } = await supabaseAdmin
    .from('app_error_logs')
    .update({
      resolved: true,
      resolved_at: new Date().toISOString(),
      resolved_by: admin.email || admin.id,
    })
    .eq('resolved', false);
  if (error) throw new Error(error.message);
  return await getErrorLogsAction(token);
}

/**
 * Admin-only action triggered from /admin Error Monitor (including on mobile)
 * to dispatch the locked-down GitHub Actions Draft Fix PR workflow for a
 * specific logged production error. Never merges to master and never runs SQL.
 */
export async function requestErrorFixPrAction(errorId, adminNote = '', token, options = {}) {
  const admin = await verifyAdmin(token);

  const rl = checkRateLimit(`autofix:${admin.id}`, 6, 10 * 60 * 1000);
  if (!rl.success) {
    return {
      ok: false,
      error: 'Too many auto-fix requests in a short window. Please wait a few minutes and try again.',
    };
  }

  const safeId = String(errorId || '').trim();
  if (!safeId || safeId.length > 128) {
    return { ok: false, error: 'Invalid error log ID.' };
  }

  const { data: row, error: fetchErr } = await supabaseAdmin
    .from('app_error_logs')
    .select('id, created_at, source, severity, route, message, stack, user_id, meta, resolved')
    .eq('id', safeId)
    .maybeSingle();

  if (fetchErr || !row) {
    return { ok: false, error: fetchErr?.message || 'Error log not found.' };
  }

  const prevMeta = row.meta && typeof row.meta === 'object' ? row.meta : {};
  const prevFix = prevMeta.auto_fix && typeof prevMeta.auto_fix === 'object' ? prevMeta.auto_fix : null;
  const forceRetry = Boolean(options?.forceRetry);
  const autoMerge = options?.autoMerge !== false; // Default true: Smart Auto-Ship

  if (!forceRetry && prevFix) {
    const prevAgeMs = prevFix.requested_at ? Date.now() - new Date(prevFix.requested_at).getTime() : Infinity;
    if ((prevFix.status === 'queued' || prevFix.status === 'running') && prevAgeMs < 10 * 60 * 1000) {
      const fresh = await getErrorLogsAction(token);
      return {
        ok: true,
        alreadyRunning: true,
        actionsUrl: prevFix.run_url || prevFix.actions_url || null,
        message: 'An auto-fix run is already in progress for this error.',
        logs: fresh.logs,
      };
    }
    if (prevFix.status === 'pr_opened' && prevFix.pr_url) {
      const fresh = await getErrorLogsAction(token);
      return {
        ok: true,
        alreadyOpened: true,
        prUrl: prevFix.pr_url,
        message: 'A Draft Fix PR is already open for this error.',
        logs: fresh.logs,
      };
    }
    if (prevFix.status === 'merged' && prevFix.pr_url) {
      const fresh = await getErrorLogsAction(token);
      return {
        ok: true,
        alreadyMerged: true,
        prUrl: prevFix.pr_url,
        message: 'A fix for this error was already shipped live.',
        logs: fresh.logs,
      };
    }
  }

  const ghToken = (process.env.GITHUB_FIX_DISPATCH_TOKEN || process.env.GITHUB_ACTIONS_TOKEN || '').trim();
  const repo = (process.env.GITHUB_AUTOFIX_REPO || 'mattfenton123/more-community').trim();
  const baseBranch = (process.env.GITHUB_AUTOFIX_BASE_BRANCH || 'master').trim();

  if (!ghToken) {
    return {
      ok: false,
      configMissing: true,
      error:
        'Add GITHUB_FIX_DISPATCH_TOKEN (fine-grained GitHub PAT with Actions: Read & write on ' +
        repo +
        ') in Vercel Environment Variables to trigger fixes from your phone.',
    };
  }

  const cleanNote = String(adminNote || '').trim().slice(0, 400);
  const clientPublicSources = new Set([
    'window_error',
    'unhandled_rejection',
    'client_boundary',
    'global_boundary',
  ]);
  const isAnonymousClientError = clientPublicSources.has(row.source) && !row.user_id;
  const errorOrigin = isAnonymousClientError
    ? 'anonymous_client'
    : row.user_id
    ? 'authenticated_user'
    : 'server';

  const dispatchUrl = `https://api.github.com/repos/${repo}/actions/workflows/auto-fix-error.yml/dispatches`;

  let dispatchRes;
  try {
    dispatchRes = await fetch(dispatchUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ghToken}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
        'User-Agent': 'more-community-admin-autofix',
      },
      body: JSON.stringify({
        ref: baseBranch,
        inputs: {
          error_id: String(row.id),
          source: String(row.source || 'unknown').slice(0, 64),
          severity: String(row.severity || 'error').slice(0, 16),
          route: String(row.route || '').slice(0, 200),
          message: String(row.message || '').slice(0, 600),
          stack: String(row.stack || '').slice(0, 2500),
          admin_note: cleanNote,
          requested_by: String(admin.email || admin.id).slice(0, 120),
          auto_merge: autoMerge ? 'true' : 'false',
          error_origin: errorOrigin,
        },
      }),
    });
  } catch (networkErr) {
    return {
      ok: false,
      error: `Could not reach GitHub Actions: ${networkErr?.message || 'network error'}`,
    };
  }

  if (!dispatchRes.ok) {
    const errText = await dispatchRes.text().catch(() => '');
    let detail = `GitHub returned HTTP ${dispatchRes.status}`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.message) detail = `GitHub: ${parsed.message}`;
    } catch {}
    return { ok: false, error: detail };
  }

  const nowIso = new Date().toISOString();
  const actionsUrl = `https://github.com/${repo}/actions/workflows/auto-fix-error.yml`;

  await supabaseAdmin
    .from('app_error_logs')
    .update({
      meta: {
        ...prevMeta,
        auto_fix: {
          status: 'queued',
          mode: autoMerge ? 'smart_auto_ship' : 'draft_pr',
          requested_at: nowIso,
          updated_at: nowIso,
          requested_by: admin.email || admin.id,
          note: cleanNote || null,
          actions_url: actionsUrl,
          run_url: null,
          pr_url: null,
          pr_number: null,
          branch: null,
          summary: null,
          hold_reason: null,
          files_changed: [],
          sensitive_touched: false,
        },
      },
    })
    .eq('id', row.id);

  const fresh = await getErrorLogsAction(token);
  return {
    ok: true,
    actionsUrl,
    message: !autoMerge
      ? 'Draft Fix PR started — we will email you as soon as the PR & Preview link are ready.'
      : isAnonymousClientError
      ? 'Fix started — because this came from an anonymous browser, it will build & test cleanly and hold as a Draft PR for your 1-tap Merge.'
      : 'Smart Auto-Ship started — low-risk verified fixes will ship live automatically (sensitive changes hold as a Draft PR).',
    logs: fresh.logs,
  };
}

export async function getEmailPreferencesAction(token) {
  const caller = await verifyUser(token);
  const db = hasValidServiceKey ? supabaseAdmin : getSupabaseClient(token);
  const { data, error } = await db
    .from('user_email_preferences')
    .select('weekly_digest_opt_in, weekly_digest_last_sent_at')
    .eq('user_id', caller.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return {
    weeklyDigestOptIn: data ? Boolean(data.weekly_digest_opt_in) : true,
    lastSentAt: data?.weekly_digest_last_sent_at || null,
  };
}

export async function updateEmailPreferencesAction(weeklyDigestOptIn, token) {
  const caller = await verifyUser(token);
  const db = hasValidServiceKey ? supabaseAdmin : getSupabaseClient(token);
  const nextVal = Boolean(weeklyDigestOptIn);
  const { error } = await db
    .from('user_email_preferences')
    .upsert(
      {
        user_id: caller.id,
        weekly_digest_opt_in: nextVal,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  if (error) throw new Error(error.message);
  return { weeklyDigestOptIn: nextVal };
}

export async function getWeeklyDigestConfigAction(token) {
  await verifyAdmin(token);
  const { value } = await getAdminStoreRecord(WEEKLY_DIGEST_STORE_KEY, DEFAULT_WEEKLY_DIGEST_CONFIG);
  return { config: normalizeWeeklyDigestConfig(value) };
}

export async function saveWeeklyDigestConfigAction(rawConfig, token) {
  const admin = await verifyAdmin(token);
  const config = normalizeWeeklyDigestConfig(rawConfig);
  await saveAdminStoreRecord(WEEKLY_DIGEST_STORE_KEY, config, admin.id);
  return { config };
}

export async function sendTestWeeklyDigestAction(rawConfig, token) {
  const admin = await verifyAdmin(token);
  const config = normalizeWeeklyDigestConfig(rawConfig);

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const nextWeekStr = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [{ data: profile }, { data: rawEvents }, { data: rawCommunities }] = await Promise.all([
    supabaseAdmin.from('users').select('name').eq('id', admin.id).maybeSingle(),
    supabaseAdmin
      .from('events')
      .select('id, title, date, time, location, description, ticket_price, community_id, status')
      .gte('date', todayStr)
      .lte('date', nextWeekStr)
      .order('date', { ascending: true })
      .limit(20),
    supabaseAdmin.from('communities').select('id, name, is_private, visibility'),
  ]);

  const commById = new Map((rawCommunities || []).map((c) => [c.id, c]));
  const liveUpcoming = (rawEvents || [])
    .filter((ev) => {
      if (!ev?.title || ev.status === 'cancelled' || ev.status === 'draft' || ev.status === 'proposed') return false;
      const comm = commById.get(ev.community_id);
      if (comm && (comm.is_private || comm.visibility === 'private' || comm.visibility === 'invite-only')) return false;
      return true;
    })
    .slice(0, 5)
    .map((ev) => ({
      ...ev,
      communityName: commById.get(ev.community_id)?.name || 'More Community',
    }));

  const joinedEvents = liveUpcoming.length > 0 ? liveUpcoming.slice(0, 2) : SAMPLE_WEEKLY_DIGEST_JOINED;
  const localPicks = liveUpcoming.length > 0 ? liveUpcoming.slice(2, 5) : SAMPLE_WEEKLY_DIGEST_LOCAL;

  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
  const adminName = profile?.name || admin.user_metadata?.name || 'Matt';

  const result = await sendWeeklyDigestEmail({
    to: admin.email,
    name: adminName,
    joinedEvents,
    localPicks,
    unsubscribeUrl: `${baseUrl}/settings`,
    config,
  });

  if (!result?.success) {
    throw new Error(result?.error || 'Could not send test digest email.');
  }

  return {
    sentTo: admin.email,
    simulated: Boolean(result.simulated),
    eventCount: joinedEvents.length + localPicks.length,
  };
}

// ===== LEADER COMMUNITY EMAIL STUDIO ACTIONS =====

async function verifyCommunityEmailManager(communityId, token) {
  if (!communityId) throw new Error('Community ID is required.');
  const caller = await verifyUser(token);
  const role = await getCommunityRole(caller.id, communityId, supabaseAdmin);
  if (role !== 'Leader' && role !== 'Co-Leader' && !isAdminUser(caller)) {
    throw new Error('Forbidden: Only community leaders or co-leaders can manage community emails.');
  }
  return caller;
}

export async function getCommunityEmailSettingsAction(communityId, token) {
  await verifyCommunityEmailManager(communityId, token);
  const { data, error } = await supabaseAdmin
    .from('community_email_settings')
    .select('weekly_enabled, config, last_manual_sent_at, last_weekly_sent_at')
    .eq('community_id', communityId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const merged = normalizeCommunityEmailConfig({
    ...(data?.config || DEFAULT_COMMUNITY_EMAIL_CONFIG),
    weeklyEnabled: Boolean(data?.weekly_enabled),
  });
  return {
    config: merged,
    lastManualSentAt: data?.last_manual_sent_at || null,
    lastWeeklySentAt: data?.last_weekly_sent_at || null,
  };
}

export async function saveCommunityEmailSettingsAction(communityId, rawConfig, token) {
  const caller = await verifyCommunityEmailManager(communityId, token);
  const config = normalizeCommunityEmailConfig(rawConfig);
  const nowIso = new Date().toISOString();
  const { error } = await supabaseAdmin
    .from('community_email_settings')
    .upsert(
      {
        community_id: communityId,
        weekly_enabled: Boolean(config.weeklyEnabled),
        config,
        updated_by: caller.id,
        updated_at: nowIso,
      },
      { onConflict: 'community_id' }
    );
  if (error) throw new Error(error.message);
  return { config };
}

export async function sendTestCommunityEmailAction(communityId, rawConfig, token) {
  const caller = await verifyCommunityEmailManager(communityId, token);
  if (!caller.email) throw new Error('No email address found on your account.');
  const config = normalizeCommunityEmailConfig(rawConfig);

  const todayStr = new Date().toISOString().slice(0, 10);
  const nextMonthStr = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [{ data: community }, { data: profile }, { data: rawEvents }] = await Promise.all([
    supabaseAdmin
      .from('communities')
      .select('id, name, location_name')
      .eq('id', communityId)
      .maybeSingle(),
    supabaseAdmin.from('users').select('name').eq('id', caller.id).maybeSingle(),
    supabaseAdmin
      .from('events')
      .select('id, title, date, time, location, description, ticket_price, status')
      .eq('community_id', communityId)
      .gte('date', todayStr)
      .lte('date', nextMonthStr)
      .order('date', { ascending: true })
      .limit(6),
  ]);

  if (!community) throw new Error('Community not found.');

  const liveEvents = (rawEvents || []).filter(
    (ev) => ev?.title && ev.status !== 'cancelled' && ev.status !== 'draft' && ev.status !== 'proposed'
  );
  const eventsForEmail = liveEvents.length > 0 ? liveEvents : SAMPLE_COMMUNITY_EVENTS;
  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
  const primarySponsor = await getCommunityPrimarySponsor(supabaseAdmin, communityId);

  const res = await sendCommunityRoundupEmail({
    to: caller.email,
    name: profile?.name || caller.user_metadata?.name || 'Leader',
    community,
    events: eventsForEmail,
    unsubscribeUrl: `${baseUrl}/settings`,
    config,
    sponsor: primarySponsor,
  });

  if (!res?.success) {
    throw new Error(res?.error || 'Could not send test email.');
  }

  return {
    sentTo: caller.email,
    simulated: Boolean(res.simulated),
    eventCount: eventsForEmail.length,
  };
}

export async function sendCommunityRoundupNowAction(communityId, rawConfig, token) {
  const caller = await verifyCommunityEmailManager(communityId, token);
  const config = normalizeCommunityEmailConfig(rawConfig);

  // Enforce max 1 manual send per 24 hours per community
  const { data: existingRow } = await supabaseAdmin
    .from('community_email_settings')
    .select('last_manual_sent_at')
    .eq('community_id', communityId)
    .maybeSingle();

  const cooldownMs = 24 * 60 * 60 * 1000;
  if (existingRow?.last_manual_sent_at) {
    const lastTs = new Date(existingRow.last_manual_sent_at).getTime();
    if (!Number.isNaN(lastTs) && Date.now() - lastTs < cooldownMs) {
      const hoursLeft = Math.max(1, Math.ceil((cooldownMs - (Date.now() - lastTs)) / (60 * 60 * 1000)));
      throw new Error(`A community email was already sent recently. You can send another update in about ${hoursLeft} hour${hoursLeft === 1 ? '' : 's'}.`);
    }
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const next14DaysStr = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [{ data: community }, { data: rawEvents }, { data: memberships }] = await Promise.all([
    supabaseAdmin
      .from('communities')
      .select('id, name, location_name')
      .eq('id', communityId)
      .maybeSingle(),
    supabaseAdmin
      .from('events')
      .select('id, title, date, time, location, description, ticket_price, status')
      .eq('community_id', communityId)
      .gte('date', todayStr)
      .lte('date', next14DaysStr)
      .order('date', { ascending: true })
      .limit(6),
    supabaseAdmin
      .from('community_memberships')
      .select('user_id, role')
      .eq('community_id', communityId),
  ]);

  if (!community) throw new Error('Community not found.');

  const upcomingEvents = (rawEvents || []).filter(
    (ev) => ev?.title && ev.status !== 'cancelled' && ev.status !== 'draft' && ev.status !== 'proposed'
  );

  if (upcomingEvents.length === 0 && !config.leaderNoteBody) {
    throw new Error('Add an upcoming event or write a Leader Note before sending an email to members.');
  }

  const memberIds = Array.from(
    new Set(
      (memberships || [])
        .filter((m) => String(m.role || '').toLowerCase() !== 'pending')
        .map((m) => m.user_id)
        .filter((id) => id && !String(id).startsWith('guest_'))
    )
  );
  if (memberIds.length === 0) {
    throw new Error('No registered members in this community to email yet.');
  }

  const [{ data: profiles }, { data: prefs }] = await Promise.all([
    supabaseAdmin.from('users').select('id, name, is_suspended').in('id', memberIds),
    supabaseAdmin
      .from('user_email_preferences')
      .select('user_id, weekly_digest_opt_in, unsubscribe_token')
      .in('user_id', memberIds),
  ]);

  const profileById = new Map((profiles || []).map((p) => [p.id, p]));
  const prefById = new Map((prefs || []).map((p) => [p.user_id, p]));

  // Resolve verified member emails from Supabase Auth
  const authEmailById = new Map();
  let page = 1;
  while (page <= 10) {
    const { data: authPage, error: authErr } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (authErr) throw new Error(authErr.message);
    const batch = authPage?.users || [];
    for (const u of batch) {
      if (u?.id && u?.email) authEmailById.set(u.id, u.email);
    }
    if (batch.length < 200) break;
    page += 1;
  }

  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.morecommunity.app').replace(/\/$/, '');
  const primarySponsor = await getCommunityPrimarySponsor(supabaseAdmin, communityId);
  let sentCount = 0;
  let skippedOptOut = 0;
  let simulated = false;

  for (const uid of memberIds) {
    const email = authEmailById.get(uid);
    const profile = profileById.get(uid);
    if (!email || !profile || profile.is_suspended) continue;

    const pref = prefById.get(uid);
    if (pref && pref.weekly_digest_opt_in === false) {
      skippedOptOut += 1;
      continue;
    }

    let unsubToken = pref?.unsubscribe_token;
    if (!unsubToken) {
      unsubToken = randomBytes(24).toString('hex');
      await supabaseAdmin.from('user_email_preferences').upsert(
        {
          user_id: uid,
          weekly_digest_opt_in: true,
          unsubscribe_token: unsubToken,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
    }

    const unsubscribeUrl = `${baseUrl}/api/email/unsubscribe?token=${encodeURIComponent(unsubToken)}`;
    const res = await sendCommunityRoundupEmail({
      to: email,
      name: profile.name || 'friend',
      community,
      events: upcomingEvents,
      unsubscribeUrl,
      config,
      sponsor: primarySponsor,
    });
    if (res?.success) {
      sentCount += 1;
      if (res.simulated) simulated = true;
    }
  }

  const sentAtIso = new Date().toISOString();
  await supabaseAdmin.from('community_email_settings').upsert(
    {
      community_id: communityId,
      weekly_enabled: Boolean(config.weeklyEnabled),
      config,
      last_manual_sent_at: sentAtIso,
      updated_by: caller.id,
      updated_at: sentAtIso,
    },
    { onConflict: 'community_id' }
  );

  return {
    sentCount,
    skippedOptOut,
    totalMembers: memberIds.length,
    simulated,
    lastManualSentAt: sentAtIso,
  };
}

// ===== USER BLOCKING & GDPR DATA EXPORT ACTIONS =====

export async function getBlockedUsersAction(token) {
  const caller = await verifyUser(token);
  const db = hasValidServiceKey ? supabaseAdmin : getSupabaseClient(token);

  const { data: rows, error } = await db
    .from('user_blocks')
    .select('blocker_id, blocked_id, created_at')
    .or(`blocker_id.eq.${caller.id},blocked_id.eq.${caller.id}`);

  if (error) throw new Error(error.message);

  const blockedRows = (rows || []).filter((r) => r.blocker_id === caller.id);
  const blockedIds = blockedRows.map((r) => r.blocked_id);
  const blockedByIds = (rows || []).filter((r) => r.blocked_id === caller.id).map((r) => r.blocker_id);

  let blockedUsers = [];
  if (blockedIds.length > 0) {
    const { data: profiles } = await supabaseAdmin
      .from('users')
      .select('id, name, avatar')
      .in('id', blockedIds);
    const createdAtMap = new Map(blockedRows.map((r) => [r.blocked_id, r.created_at]));
    blockedUsers = (profiles || []).map((p) => ({
      id: p.id,
      name: p.name || 'Community Member',
      avatar: p.avatar || '',
      blockedAt: createdAtMap.get(p.id) || null,
    }));
  }

  return { blockedIds, blockedByIds, blockedUsers };
}

export async function blockUserAction(targetUserId, token) {
  const caller = await verifyUser(token);
  if (!targetUserId || targetUserId === caller.id) {
    throw new Error('Cannot block this account.');
  }
  const db = hasValidServiceKey ? supabaseAdmin : getSupabaseClient(token);
  const { error } = await db
    .from('user_blocks')
    .upsert(
      [{ blocker_id: caller.id, blocked_id: targetUserId }],
      { onConflict: 'blocker_id,blocked_id' }
    );
  if (error) throw new Error(error.message);
  return { success: true, blockedId: targetUserId };
}

export async function unblockUserAction(targetUserId, token) {
  const caller = await verifyUser(token);
  if (!targetUserId) throw new Error('Missing user ID.');
  const db = hasValidServiceKey ? supabaseAdmin : getSupabaseClient(token);
  const { error } = await db
    .from('user_blocks')
    .delete()
    .match({ blocker_id: caller.id, blocked_id: targetUserId });
  if (error) throw new Error(error.message);
  return { success: true, unblockedId: targetUserId };
}

export async function exportMyDataAction(token) {
  const caller = await verifyUser(token, undefined, { allowSuspended: true });
  const uid = caller.id;

  const [
    profileRes,
    membershipsRes,
    rsvpsRes,
    messagesRes,
    dmsRes,
    feedPostsRes,
    eventCommentsRes,
    reviewsRes,
    notificationsRes,
    blocksRes,
  ] = await Promise.all([
    supabaseAdmin.from('users').select('id, name, role, joined, bio, avatar, interests, onboarded, gender, dob, location, privacy_visibility, privacy_dms, privacy_activity').eq('id', uid).maybeSingle(),
    supabaseAdmin.from('community_memberships').select('community_id, role, joined_at').eq('user_id', uid),
    supabaseAdmin.from('event_rsvps').select('event_id, status, ticket_type, payment_status, checked_in, guest_name, answer, created_at').eq('user_id', uid),
    supabaseAdmin.from('messages').select('id, community_id, channel, text, image, created_at').eq('author_id', uid).order('created_at', { ascending: false }).limit(1000),
    supabaseAdmin.from('direct_messages').select('id, sender_id, receiver_id, text, image, created_at').or(`sender_id.eq.${uid},receiver_id.eq.${uid}`).order('created_at', { ascending: false }).limit(1000),
    supabaseAdmin.from('feed_posts').select('id, community_id, text, media, created_at').eq('author_id', uid).order('created_at', { ascending: false }).limit(500),
    supabaseAdmin.from('event_comments').select('id, event_id, text, created_at').eq('author_id', uid).order('created_at', { ascending: false }).limit(500),
    supabaseAdmin.from('reviews').select('id, target_id, target_type, rating, content, created_at').eq('user_id', uid),
    supabaseAdmin.from('notifications').select('id, type, title, message, link, is_read, created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(500),
    supabaseAdmin.from('user_blocks').select('blocked_id, created_at').eq('blocker_id', uid),
  ]);

  const cleanMemberships = (membershipsRes.data || []).filter(
    (m) => m.community_id && !String(m.community_id).startsWith('_')
  );
  const cleanInterests = Array.isArray(profileRes.data?.interests)
    ? profileRes.data.interests.filter((i) => typeof i === 'string' && !i.startsWith('__profile_meta:'))
    : [];

  return {
    exportedAt: new Date().toISOString(),
    account: {
      id: uid,
      email: caller.email || null,
      createdAt: caller.created_at || null,
    },
    profile: profileRes.data ? { ...profileRes.data, interests: cleanInterests } : null,
    memberships: cleanMemberships,
    eventRsvps: rsvpsRes.data || [],
    feedPosts: feedPostsRes.data || [],
    communityMessages: messagesRes.data || [],
    directMessages: dmsRes.data || [],
    eventComments: eventCommentsRes.data || [],
    reviews: reviewsRes.data || [],
    notifications: notificationsRes.data || [],
    blockedUsers: blocksRes.data || [],
  };
}

export async function getMyEmergencyContactAction(token) {
  const caller = await verifyUser(token);
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('emergency_contact_name, emergency_contact_phone')
    .eq('id', caller.id)
    .maybeSingle();
  if (error) {
    if (error.code === '42703' || error.message?.includes('emergency_contact')) {
      return { contactName: '', contactPhone: '' };
    }
    throw new Error(error.message);
  }
  return {
    contactName: data?.emergency_contact_name || '',
    contactPhone: data?.emergency_contact_phone || '',
  };
}

export async function saveEventEmergencyContactAction(eventId, contactName, contactPhone, saveToProfile = true, token) {
  const caller = await verifyUser(token);
  const cleanName = String(contactName || '').trim().slice(0, 120);
  const cleanPhone = String(contactPhone || '').trim().slice(0, 40);
  if (!eventId || !cleanName || cleanPhone.replace(/[^0-9+]/g, '').length < 6) {
    throw new Error('Please provide a valid emergency contact name and phone number.');
  }
  const { error } = await supabaseAdmin
    .from('event_rsvp_emergency_contacts')
    .upsert(
      {
        event_id: eventId,
        user_id: caller.id,
        contact_name: cleanName,
        contact_phone: cleanPhone,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'event_id,user_id' }
    );
  if (error) {
    console.error('[saveEventEmergencyContactAction] Upsert failed:', error.message);
    throw new Error('Could not save emergency contact. Please try again.');
  }
  if (saveToProfile) {
    await supabaseAdmin
      .from('users')
      .update({
        emergency_contact_name: cleanName,
        emergency_contact_phone: cleanPhone,
      })
      .eq('id', caller.id);
  }
  return { contactName: cleanName, contactPhone: cleanPhone };
}

export async function getEventEmergencyContactsAction(eventId, token) {
  if (!eventId) return { contacts: {} };
  const { data: ev, error: evErr } = await supabaseAdmin
    .from('events')
    .select('id, community_id, cohost_community_ids')
    .eq('id', eventId)
    .maybeSingle();
  if (evErr || !ev) return { contacts: {} };

  await verifyEventManager(token, ev, { allowCoHost: true });

  const { data, error } = await supabaseAdmin
    .from('event_rsvp_emergency_contacts')
    .select('user_id, contact_name, contact_phone, updated_at')
    .eq('event_id', eventId);

  if (error) {
    if (error.code === '42P01' || error.message?.includes('event_rsvp_emergency_contacts')) {
      return { contacts: {} };
    }
    throw new Error(error.message);
  }

  const contacts = {};
  (data || []).forEach((row) => {
    if (row?.user_id && row.contact_name && row.contact_phone) {
      contacts[row.user_id] = {
        contactName: row.contact_name,
        contactPhone: row.contact_phone,
        updatedAt: row.updated_at || null,
      };
    }
  });

  // Also privately pull profile-saved ICE (e.g. captured via Digital Club Waiver) for RSVPed attendees
  // who do not yet have an event-specific override row. Strictly leader-gated above.
  try {
    const { data: rsvpRows } = await supabaseAdmin
      .from('event_rsvps')
      .select('user_id')
      .eq('event_id', eventId)
      .neq('status', 'declined');
    const missingUserIds = (rsvpRows || [])
      .map((r) => r.user_id)
      .filter((uid) => uid && !contacts[uid]);
    if (missingUserIds.length > 0) {
      const { data: userRows } = await supabaseAdmin
        .from('users')
        .select('id, emergency_contact_name, emergency_contact_phone')
        .in('id', missingUserIds);
      (userRows || []).forEach((u) => {
        if (u?.id && u.emergency_contact_name && u.emergency_contact_phone && !contacts[u.id]) {
          contacts[u.id] = {
            contactName: u.emergency_contact_name,
            contactPhone: u.emergency_contact_phone,
            updatedAt: null,
            source: 'profile',
          };
        }
      });
    }
  } catch {
    // Non-fatal if emergency_contact columns aren't present
  }

  return { contacts };
}



// =============================================================================
// PERMISSIONS (PROPOSER DELETE, CONTENT REMOVAL) & MULTI-CHAPTER HQ ACTIONS
// =============================================================================

function parseCommunitySettingsRow(commRow) {
  const rawTags = Array.isArray(commRow?.tags) ? commRow.tags : [];
  const rawLinks = Array.isArray(commRow?.external_links) ? commRow.external_links : [];
  const cfgTag = rawTags.find((t) => typeof t === 'string' && t.startsWith('__cfg:'));
  const tagObj = {};
  if (cfgTag) {
    cfgTag.replace('__cfg:', '').split(',').forEach((pair) => {
      const [k, v] = pair.split('=');
      if (k === 'chapters') tagObj.allow_chapters = v === '1' || v === 'true';
      if (k === 'pitches') tagObj.accepts_pitches = v === '1' || v === 'true';
      if (k === 'carpool') tagObj.allow_carpool = v === '1' || v === 'true';
      if (k === 'guests') tagObj.allow_guests = v === '1' || v === 'true';
      if (k === 'member_groups') tagObj.allow_member_groups = v === '1' || v === 'true';
      if (k === 'parent') tagObj.parent_community_id = v || null;
      if (k === 'status') tagObj.chapter_status = v;
      if (k === 'royalty') tagObj.chapter_royalty = Number(v);
      if (k === 'umbrella_pli') tagObj.umbrella_pli_covers_chapters = v === '1' || v === 'true';
      if (k === 'mode' && (v === 'hosted' || v === 'directory' || v === 'draft')) tagObj.listing_mode = v;
    });
  }
  const linkObj = rawLinks.find((item) => item && item.__type === 'community_settings') || {};
  return { ...linkObj, ...tagObj };
}

function packCommunitySettingsRow(commRow, patch = {}) {
  const current = parseCommunitySettingsRow(commRow);
  const rawMode = patch.listing_mode !== undefined ? patch.listing_mode : (current.listing_mode || 'hosted');
  const safeMode = rawMode === 'draft' || rawMode === 'directory' ? rawMode : 'hosted';
  const next = {
    __type: 'community_settings',
    allow_chapters: patch.allow_chapters ?? current.allow_chapters ?? true,
    chapters_invite_only: patch.chapters_invite_only !== undefined ? Boolean(patch.chapters_invite_only) : Boolean(current.chapters_invite_only),
    accepts_pitches: patch.accepts_pitches ?? current.accepts_pitches ?? true,
    allow_carpool: patch.allow_carpool ?? current.allow_carpool ?? true,
    allow_guests: patch.allow_guests ?? current.allow_guests ?? true,
    allow_member_groups: patch.allow_member_groups ?? current.allow_member_groups ?? true,
    parent_community_id: patch.parent_community_id !== undefined ? patch.parent_community_id : (current.parent_community_id || null),
    chapter_status: patch.chapter_status !== undefined ? patch.chapter_status : (current.chapter_status || 'approved'),
    chapter_royalty: patch.chapter_royalty !== undefined ? Number(patch.chapter_royalty) : (current.chapter_royalty !== undefined ? Number(current.chapter_royalty) : 5),
    umbrella_pli_covers_chapters: patch.umbrella_pli_covers_chapters !== undefined ? Boolean(patch.umbrella_pli_covers_chapters) : Boolean(current.umbrella_pli_covers_chapters),
    chapter_application_note: patch.chapter_application_note !== undefined ? String(patch.chapter_application_note || '').trim().slice(0, 500) : (current.chapter_application_note || ''),
    listing_mode: safeMode,
    organiser_display_label: patch.organiser_display_label !== undefined ? String(patch.organiser_display_label || '').trim().slice(0, 80) : (current.organiser_display_label || ''),
    external_join_url: patch.external_join_url !== undefined ? String(patch.external_join_url || '').trim().slice(0, 400) : (current.external_join_url || ''),
    directory_click_count: patch.directory_click_count !== undefined ? Math.max(0, Number(patch.directory_click_count) || 0) : Math.max(0, Number(current.directory_click_count) || 0),
    enabled_modules: Array.isArray(patch.enabled_modules) ? patch.enabled_modules : (Array.isArray(current.enabled_modules) ? current.enabled_modules : []),
    require_waiver: patch.require_waiver !== undefined ? Boolean(patch.require_waiver) : Boolean(current.require_waiver),
    waiver_text: patch.waiver_text !== undefined ? String(patch.waiver_text || '').trim().slice(0, 4000) : (current.waiver_text || ''),
    safeguarding_enabled: patch.safeguarding_enabled !== undefined ? Boolean(patch.safeguarding_enabled) : Boolean(current.safeguarding_enabled),
    safeguarding_lead_name: patch.safeguarding_lead_name !== undefined ? String(patch.safeguarding_lead_name || '').trim().slice(0, 80) : (current.safeguarding_lead_name || ''),
    show_helpline_footer: patch.show_helpline_footer !== undefined ? Boolean(patch.show_helpline_footer) : Boolean(current.show_helpline_footer),
    first_timer_rhythm: Array.isArray(patch.first_timer_rhythm) ? patch.first_timer_rhythm.slice(0, 10) : (Array.isArray(current.first_timer_rhythm) ? current.first_timer_rhythm : []),
    first_timer_kit: Array.isArray(patch.first_timer_kit) ? patch.first_timer_kit.slice(0, 16) : (Array.isArray(current.first_timer_kit) ? current.first_timer_kit : []),
    support_enabled: patch.support_enabled !== undefined ? Boolean(patch.support_enabled) : Boolean(current.support_enabled),
    donate_url: patch.donate_url !== undefined ? String(patch.donate_url || '').trim().slice(0, 400) : (current.donate_url || ''),
    shop_url: patch.shop_url !== undefined ? String(patch.shop_url || '').trim().slice(0, 400) : (current.shop_url || ''),
    support_pitch: patch.support_pitch !== undefined ? String(patch.support_pitch || '').trim().slice(0, 260) : (current.support_pitch || ''),
    logo_url: patch.logo_url !== undefined ? String(patch.logo_url || '').trim().slice(0, 500) : (current.logo_url || ''),
    ...(current.cover_brand_kit ? { cover_brand_kit: current.cover_brand_kit } : {}),
  };

  const baseTags = (Array.isArray(commRow?.tags) ? commRow.tags : []).filter(
    (t) => !(typeof t === 'string' && t.startsWith('__cfg:'))
  );
  const cfgParts = [
    `chapters=${next.allow_chapters ? 1 : 0}`,
    `pitches=${next.accepts_pitches ? 1 : 0}`,
    `carpool=${next.allow_carpool ? 1 : 0}`,
    `guests=${next.allow_guests ? 1 : 0}`,
    `member_groups=${next.allow_member_groups ? 1 : 0}`,
    `royalty=${next.chapter_royalty}`,
    `umbrella_pli=${next.umbrella_pli_covers_chapters ? 1 : 0}`,
    `mode=${safeMode}`,
  ];
  if (next.parent_community_id) {
    cfgParts.push(`parent=${next.parent_community_id}`);
    cfgParts.push(`status=${next.chapter_status}`);
  }
  const nextTags = [...baseTags, `__cfg:${cfgParts.join(',')}`];

  const baseLinks = (Array.isArray(commRow?.external_links) ? commRow.external_links : []).filter(
    (item) => !item || item.__type !== 'community_settings'
  );
  const nextExternalLinks = [...baseLinks, next];

  return { tags: nextTags, external_links: nextExternalLinks, settings: next };
}

/**
 * Allows the member who proposed an event (or a community Leader / Co-Leader / Admin)
 * to withdraw and permanently delete a pending proposed event before it is published.
 */
export async function deleteProposedEventAction(eventId, token) {
  const user = await verifyUser(token);
  if (!eventId) throw new Error('Missing event ID');

  const { data: ev, error: fetchErr } = await supabaseAdmin
    .from('events')
    .select('id, community_id, title, status, description')
    .eq('id', eventId)
    .maybeSingle();

  if (fetchErr || !ev) throw new Error('Proposed event not found');
  if (ev.status !== 'proposed') {
    throw new Error('Only pending proposed events can be withdrawn here.');
  }

  const proposerMatch = String(ev.description || '').match(/\[ProposedByUid:([^\]]+)\]/);
  const isProposer = Boolean(proposerMatch?.[1] && proposerMatch[1] === user.id);
  const isAdmin = isAdminUser(user);

  let isManager = isAdmin;
  if (!isManager && !isProposer && ev.community_id) {
    const { data: comm } = await supabaseAdmin
      .from('communities')
      .select('leader_id')
      .eq('id', ev.community_id)
      .maybeSingle();
    if (comm?.leader_id === user.id) {
      isManager = true;
    } else {
      const { data: mem } = await supabaseAdmin
        .from('community_memberships')
        .select('role')
        .match({ community_id: ev.community_id, user_id: user.id })
        .maybeSingle();
      if (mem?.role === 'Leader' || mem?.role === 'Co-Leader') isManager = true;
    }
  }

  if (!isProposer && !isManager) {
    throw new Error('Only the proposer or a community leader can delete this proposal.');
  }

  const { error: delErr } = await supabaseAdmin.from('events').delete().eq('id', eventId);
  if (delErr) throw new Error(delErr.message);

  return { deleted: true, id: eventId };
}

/**
 * Permanently deletes an event (only allowed when 0 paid tickets have been sold).
 * Protects paid events from accidental orphaning (those must be cancelled + refunded).
 */
export async function deleteEventAction(eventId, token) {
  if (!eventId) throw new Error('Missing event ID');

  const { data: ev, error: fetchErr } = await supabaseAdmin
    .from('events')
    .select('id, community_id, title, status, ticket_price, cohost_community_ids')
    .eq('id', eventId)
    .maybeSingle();

  if (fetchErr || !ev) throw new Error('Event not found');

  await verifyEventManager(token, ev, { allowCoHost: false });

  // Safety check: block hard-delete if any paid ticket exists
  const { data: paidRsvps } = await supabaseAdmin
    .from('event_rsvps')
    .select('id')
    .eq('event_id', eventId)
    .eq('payment_status', 'paid')
    .limit(1);

  if (Array.isArray(paidRsvps) && paidRsvps.length > 0) {
    throw new Error('This event has paid ticket holders. Use Cancel Event (with refunds) instead of permanently deleting.');
  }

  await supabaseAdmin.from('event_rsvps').delete().eq('event_id', eventId);
  await supabaseAdmin.from('event_comments').delete().eq('event_id', eventId);
  await supabaseAdmin.from('event_carpools').delete().eq('event_id', eventId);

  const { error: delErr } = await supabaseAdmin.from('events').delete().eq('id', eventId);
  if (delErr) throw new Error(delErr.message);

  return { deleted: true, id: eventId };
}

/**
 * Bulk updates, cancels, or deletes all future occurrences in the same recurring series
 * (same community + normalized title + time, date >= target event date).
 */
export async function bulkUpdateEventSeriesAction(eventId, updates = {}, mode = 'update_future', token) {
  if (!eventId) throw new Error('Missing event ID');

  const { data: anchor, error: anchorErr } = await supabaseAdmin
    .from('events')
    .select('id, community_id, title, date, time, status, cohost_community_ids')
    .eq('id', eventId)
    .maybeSingle();

  if (anchorErr || !anchor) throw new Error('Event not found');
  await verifyEventManager(token, anchor, { allowCoHost: false });

  const normTitle = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const anchorTitleKey = normTitle(anchor.title);
  const anchorTimeKey = String(anchor.time || '').trim().slice(0, 5);

  const { data: candidates, error: listErr } = await supabaseAdmin
    .from('events')
    .select('id, title, date, time, status')
    .eq('community_id', anchor.community_id)
    .gte('date', anchor.date);

  if (listErr) throw new Error(listErr.message);

  const matching = (candidates || []).filter(
    (c) =>
      c.status !== 'cancelled' &&
      normTitle(c.title) === anchorTitleKey &&
      String(c.time || '').trim().slice(0, 5) === anchorTimeKey
  );

  const matchIds = matching.map((m) => m.id);
  if (matchIds.length === 0) return { affectedIds: [], skippedPaidIds: [] };

  if (mode === 'cancel_future') {
    const { data: paidRows } = await supabaseAdmin
      .from('event_rsvps')
      .select('event_id')
      .in('event_id', matchIds)
      .eq('payment_status', 'paid');
    const paidSet = new Set((paidRows || []).map((r) => r.event_id));
    const cancellable = matchIds.filter((id) => !paidSet.has(id));
    if (cancellable.length > 0) {
      const { error } = await supabaseAdmin
        .from('events')
        .update({ status: 'cancelled' })
        .in('id', cancellable);
      if (error) throw new Error(error.message);
    }
    return { affectedIds: cancellable, skippedPaidIds: Array.from(paidSet) };
  }

  if (mode === 'delete_future') {
    const { data: paidRows } = await supabaseAdmin
      .from('event_rsvps')
      .select('event_id')
      .in('event_id', matchIds)
      .eq('payment_status', 'paid');
    const paidSet = new Set((paidRows || []).map((r) => r.event_id));
    const deletable = matchIds.filter((id) => !paidSet.has(id));
    if (deletable.length > 0) {
      await supabaseAdmin.from('event_rsvps').delete().in('event_id', deletable);
      await supabaseAdmin.from('event_comments').delete().in('event_id', deletable);
      await supabaseAdmin.from('event_carpools').delete().in('event_id', deletable);
      const { error } = await supabaseAdmin.from('events').delete().in('id', deletable);
      if (error) throw new Error(error.message);
    }
    return { affectedIds: deletable, skippedPaidIds: Array.from(paidSet) };
  }

  // Default: update_future (apply shared fields like title, time, location, description, max_capacity, image)
  const dbUpdates = {};
  if (updates.title !== undefined) dbUpdates.title = updates.title;
  if (updates.time !== undefined) dbUpdates.time = updates.time;
  if (updates.location !== undefined) dbUpdates.location = updates.location;
  if (updates.description !== undefined) dbUpdates.description = updates.description;
  if (updates.image !== undefined) dbUpdates.image = updates.image;
  if (updates.maxCapacity !== undefined) dbUpdates.max_capacity = updates.maxCapacity;
  if (updates.ticketPrice !== undefined) dbUpdates.ticket_price = Number(updates.ticketPrice);
  if (updates.requireEmergencyContact !== undefined) {
    dbUpdates.require_emergency_contact = Boolean(updates.requireEmergencyContact);
  }

  if (Object.keys(dbUpdates).length > 0) {
    const { error } = await supabaseAdmin
      .from('events')
      .update(dbUpdates)
      .in('id', matchIds);
    if (error) throw new Error(error.message);
  }

  return { affectedIds: matchIds, skippedPaidIds: [] };
}

/**
 * Allows the review author or a Platform Admin to delete a community review.
 */
export async function deleteReviewAction(reviewId, token) {
  const user = await verifyUser(token);
  if (!reviewId) throw new Error('Missing review ID');

  const { data: review, error: fetchErr } = await supabaseAdmin
    .from('reviews')
    .select('id, user_id')
    .eq('id', reviewId)
    .maybeSingle();

  if (fetchErr || !review) throw new Error('Review not found');
  if (review.user_id !== user.id && !isAdminUser(user)) {
    throw new Error('Only the reviewer or an admin can delete this review.');
  }

  const { error: delErr } = await supabaseAdmin.from('reviews').delete().eq('id', reviewId);
  if (delErr) throw new Error(delErr.message);
  return { deleted: true, id: reviewId };
}

/**
 * Removes an event gallery photo (allowed for community Leader, Co-Leader, Admin, or uploader).
 */
export async function deleteEventPhotoAction(eventId, photoUrl, token) {
  const user = await verifyUser(token);
  if (!eventId || !photoUrl) throw new Error('Missing event ID or photo URL');

  const { data: ev, error: fetchErr } = await supabaseAdmin
    .from('events')
    .select('id, community_id, gallery_images, cohost_community_ids')
    .eq('id', eventId)
    .maybeSingle();

  if (fetchErr || !ev) throw new Error('Event not found');

  const gallery = Array.isArray(ev.gallery_images) ? ev.gallery_images : [];
  const matchedEntry = gallery.find((g) => (typeof g === 'string' ? g === photoUrl : g?.url === photoUrl));
  const isUploader = Boolean(matchedEntry && typeof matchedEntry === 'object' && matchedEntry.uploadedBy === user.id);

  if (!isUploader) {
    await verifyEventManager(token, ev, { allowCoHost: true });
  }

  const nextGallery = gallery.filter((g) => (typeof g === 'string' ? g !== photoUrl : g?.url !== photoUrl));
  const { error: updErr } = await supabaseAdmin
    .from('events')
    .update({ gallery_images: nextGallery })
    .eq('id', eventId);

  if (updErr) throw new Error(updErr.message);
  return { galleryImages: nextGallery };
}

/**
 * Deletes a community chat channel / sub-group (Leaders, Co-Leaders, or Admins only; #general is protected).
 */
export async function deleteChannelAction(channelId, token) {
  const user = await verifyUser(token);
  if (!channelId) throw new Error('Missing channel ID');

  const { data: ch, error: fetchErr } = await supabaseAdmin
    .from('channels')
    .select('*')
    .eq('id', channelId)
    .maybeSingle();

  if (fetchErr || !ch) throw new Error('Channel not found');
  if (String(ch.name || '').trim().toLowerCase() === 'general') {
    throw new Error('The #general channel cannot be deleted.');
  }

  const isAdmin = isAdminUser(user);
  const parsed = parseChannel(ch);
  const isCreator = Boolean(parsed?.creatorId && parsed.creatorId === user.id);

  let isLeader = isAdmin || isCreator;
  if (!isLeader && ch.community_id) {
    const { data: comm } = await supabaseAdmin
      .from('communities')
      .select('leader_id')
      .eq('id', ch.community_id)
      .maybeSingle();
    if (comm?.leader_id === user.id) {
      isLeader = true;
    } else {
      const { data: mem } = await supabaseAdmin
        .from('community_memberships')
        .select('role')
        .match({ community_id: ch.community_id, user_id: user.id })
        .maybeSingle();
      if (mem?.role === 'Leader' || mem?.role === 'Co-Leader') isLeader = true;
    }
  }

  if (!isLeader) {
    throw new Error('Only community leaders or the group creator can delete this channel.');
  }

  await supabaseAdmin.from('messages').delete().match({ community_id: ch.community_id, channel: channelId });
  const { error: delErr } = await supabaseAdmin.from('channels').delete().eq('id', channelId);
  if (delErr) throw new Error(delErr.message);

  return { deleted: true, id: channelId };
}

/**
 * Founding HQ / Admin server action to approve a pending chapter application
 * and lock its agreed network royalty %.
 */
export async function approveChapterAction(chapterId, overrideRoyalty, token) {
  const user = await verifyUser(token);
  const isAdmin = isAdminUser(user);
  if (!chapterId) throw new Error('Missing chapter ID');

  const { data: chapter, error: fetchErr } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id, tags, external_links')
    .eq('id', chapterId)
    .maybeSingle();

  if (fetchErr || !chapter) throw new Error('Chapter not found');
  const settings = parseCommunitySettingsRow(chapter);
  const parentId = settings.parent_community_id;
  if (!parentId) throw new Error('This community is not linked to a parent network.');

  const { data: parent } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id, tags, external_links')
    .eq('id', parentId)
    .maybeSingle();

  const isParentLeader = Boolean(parent && parent.leader_id === user.id);
  if (!isAdmin && !isParentLeader) {
    throw new Error('Forbidden: Only the Founding HQ leader can approve chapter applications.');
  }

  const parentSettings = parseCommunitySettingsRow(parent);
  const lockedRoyalty = overrideRoyalty !== undefined && overrideRoyalty !== null
    ? Math.min(25, Math.max(0, Math.round(Number(overrideRoyalty))))
    : (Number.isFinite(Number(settings.chapter_royalty))
      ? Math.min(25, Math.max(0, Math.round(Number(settings.chapter_royalty))))
      : (Number.isFinite(Number(parentSettings.chapter_royalty)) ? Number(parentSettings.chapter_royalty) : 5));

  const packed = packCommunitySettingsRow(chapter, {
    chapter_status: 'approved',
    chapter_royalty: lockedRoyalty,
    logo_url: settings.logo_url || parentSettings.logo_url || '',
  });

  const { error: updErr } = await supabaseAdmin
    .from('communities')
    .update({ tags: packed.tags, external_links: packed.external_links })
    .eq('id', chapterId);

  if (updErr) throw new Error(updErr.message);

  if (parent?.leader_id && parent.leader_id !== chapter.leader_id) {
    await supabaseAdmin
      .from('community_memberships')
      .upsert(
        [{ community_id: chapterId, user_id: parent.leader_id, role: 'Co-Leader' }],
        { onConflict: 'community_id,user_id' }
      );
  }

  if (chapter.leader_id) {
    await safeInsertNotifications({
      user_id: chapter.leader_id,
      title: 'Chapter Approved! 🎉',
      message: `Your chapter "${chapter.name}" has been approved by ${parent?.name || 'Founding HQ'} (${lockedRoyalty}% royalty) and is now live!`,
      type: 'chapter',
      link: `/dashboard?tab=overview&community=${encodeURIComponent(chapterId)}`,
      is_read: false,
    });
  }

  return { approved: true, chapterId, chapterRoyalty: lockedRoyalty, logoUrl: packed.settings.logo_url };
}

/**
 * Founding HQ / Admin server action to decline a pending chapter application.
 */
export async function declineChapterAction(chapterId, reason = '', token) {
  const user = await verifyUser(token);
  const isAdmin = isAdminUser(user);
  if (!chapterId) throw new Error('Missing chapter ID');

  const { data: chapter, error: fetchErr } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id, tags, external_links')
    .eq('id', chapterId)
    .maybeSingle();

  if (fetchErr || !chapter) throw new Error('Chapter not found');
  const settings = parseCommunitySettingsRow(chapter);
  const parentId = settings.parent_community_id;
  if (!parentId) throw new Error('This community is not linked to a parent network.');

  const { data: parent } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id')
    .eq('id', parentId)
    .maybeSingle();

  const isParentLeader = Boolean(parent && parent.leader_id === user.id);
  if (!isAdmin && !isParentLeader) {
    throw new Error('Forbidden: Only the Founding HQ leader can decline chapter applications.');
  }

  const packed = packCommunitySettingsRow(chapter, {
    chapter_status: 'declined',
  });

  const { error: updErr } = await supabaseAdmin
    .from('communities')
    .update({ tags: packed.tags, external_links: packed.external_links })
    .eq('id', chapterId);

  if (updErr) throw new Error(updErr.message);

  if (chapter.leader_id) {
    const cleanReason = String(reason || '').trim().slice(0, 200);
    await safeInsertNotifications({
      user_id: chapter.leader_id,
      title: 'Chapter Application Update',
      message: cleanReason
        ? `Your chapter application for "${chapter.name}" was not approved: ${cleanReason}`
        : `Your chapter application for "${chapter.name}" was not approved at this time.`,
      type: 'chapter',
      link: `/community/${encodeURIComponent(chapterId)}`,
      is_read: false,
    });
  }

  return { declined: true, chapterId };
}

/**
 * Unlinks a child chapter from its parent network (Brand protection for Founding HQ,
 * or opt-out for the chapter leader) without deleting the community or its members.
 */
export async function unlinkChapterAction(chapterId, optionsOrToken, maybeToken) {
  const isLegacy = typeof optionsOrToken === 'string' && !maybeToken;
  const options = isLegacy ? {} : (optionsOrToken && typeof optionsOrToken === 'object' ? optionsOrToken : {});
  const token = isLegacy ? optionsOrToken : maybeToken;

  const user = await verifyUser(token);
  if (!chapterId) throw new Error('Missing chapter ID');

  const { data: chapter, error: chErr } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id, tags, external_links')
    .eq('id', chapterId)
    .maybeSingle();

  if (chErr || !chapter) throw new Error('Chapter not found');

  const settings = parseCommunitySettingsRow(chapter);
  const parentId = settings.parent_community_id;
  if (!parentId) {
    return { unlinked: true, id: chapterId, name: chapter.name };
  }

  const { data: parent } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id')
    .eq('id', parentId)
    .maybeSingle();

  const isAuthorized =
    isAdminUser(user) ||
    chapter.leader_id === user.id ||
    parent?.leader_id === user.id;

  if (!isAuthorized) {
    throw new Error('Only the Founding Network Leader or the Chapter Leader can unlink this chapter.');
  }

  // De-brand cleanly so an unlinked independent club does not continue trading under HQ's brand name or logo
  let nextName = String(options.newName || '').trim().slice(0, 80);
  if (!nextName && parent?.name) {
    const parentBrand = String(parent.name).split(/\s*[-–—·|]\s*/)[0].trim();
    if (parentBrand.length >= 3 && String(chapter.name || '').toLowerCase().includes(parentBrand.toLowerCase())) {
      const stripped = String(chapter.name || '')
        .replace(new RegExp(parentBrand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), '')
        .replace(/^\s*[-–—·|:]+\s*/, '')
        .replace(/\bchapter\b/ig, '')
        .trim();
      nextName = stripped ? `${stripped} Local Community` : `${chapter.name} (Independent)`;
    }
  }

  const packed = packCommunitySettingsRow(chapter, {
    parent_community_id: null,
    chapter_status: 'approved',
    chapter_royalty: 0,
    umbrella_pli_covers_chapters: false,
    logo_url: '',
  });

  const updatePayload = {
    tags: packed.tags,
    external_links: packed.external_links,
    ...(nextName ? { name: nextName } : {}),
  };

  const { error: updErr } = await supabaseAdmin
    .from('communities')
    .update(updatePayload)
    .eq('id', chapterId);

  if (updErr) throw new Error(updErr.message);

  // Notify chapter leader if parent HQ initiated the unlink
  if (chapter.leader_id && chapter.leader_id !== user.id) {
    await safeInsertNotifications({
      user_id: chapter.leader_id,
      type: 'chapter',
      title: 'Chapter Unlinked & De-branded',
      message: `"${chapter.name}" has been unlinked from ${parent?.name || 'the founding network'}${nextName ? ` and renamed to "${nextName}"` : ''}. It now operates independently (0% royalty, network branding & Umbrella PLI removed).`,
      link: `/dashboard?community=${chapterId}`,
      is_read: false,
    });
  }

  return {
    unlinked: true,
    id: chapterId,
    name: nextName || chapter.name,
    tags: packed.tags,
    external_links: packed.external_links,
  };
}

/**
 * Founding Network HQ (or Platform Admin) reclaims leadership of an official child chapter
 * without losing members, events, or chat — demoting or removing the outgoing local volunteer
 * so HQ can appoint a new local lead via Handover link.
 */
export async function reclaimChapterLeadershipAction(chapterId, options = {}, token) {
  const user = await verifyUser(token);
  if (!chapterId) throw new Error('Missing chapter ID');

  const { data: chapter, error: chErr } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id, tags, external_links')
    .eq('id', chapterId)
    .maybeSingle();
  if (chErr || !chapter) throw new Error('Chapter not found');

  const settings = parseCommunitySettingsRow(chapter);
  const parentId = settings.parent_community_id;
  if (!parentId) throw new Error('This community is not linked to a parent network.');

  const { data: parent } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id')
    .eq('id', parentId)
    .maybeSingle();
  if (!parent) throw new Error('Founding parent community not found');

  const isAuthorized = isAdminUser(user) || parent.leader_id === user.id;
  if (!isAuthorized) {
    throw new Error('Only the Founding Network Leader or a Platform Admin can reclaim chapter leadership.');
  }

  const prevLeaderId = chapter.leader_id || null;
  const newLeaderId = parent.leader_id || user.id;
  const removeOutgoing = Boolean(options?.removeOutgoing);

  const { error: updErr } = await supabaseAdmin
    .from('communities')
    .update({ leader_id: newLeaderId })
    .eq('id', chapterId);
  if (updErr) throw new Error(updErr.message);

  await supabaseAdmin
    .from('community_memberships')
    .upsert([{ community_id: chapterId, user_id: newLeaderId, role: 'Leader' }], {
      onConflict: 'community_id,user_id',
    });

  if (prevLeaderId && prevLeaderId !== newLeaderId) {
    if (removeOutgoing) {
      await supabaseAdmin
        .from('community_memberships')
        .delete()
        .match({ community_id: chapterId, user_id: prevLeaderId });
    } else {
      await supabaseAdmin
        .from('community_memberships')
        .update({ role: 'Member' })
        .match({ community_id: chapterId, user_id: prevLeaderId });
    }

    await safeInsertNotifications({
      user_id: prevLeaderId,
      type: 'chapter',
      title: `Chapter Leadership Reclaimed — ${chapter.name}`,
      message: `${parent.name || 'Founding HQ'} has reclaimed leadership of "${chapter.name}" to manage or appoint a new local lead.`,
      link: `/community/${chapterId}`,
      is_read: false,
    });
  }

  return { reclaimed: true, id: chapterId, leaderId: newLeaderId };
}

/**
 * Founding Network HQ (or Platform Admin) pauses or resumes an official child chapter
 * by toggling listing_mode between 'draft' (hidden from Discover/Map/Network) and 'hosted'.
 */
export async function toggleChapterPauseAction(chapterId, paused, token) {
  const user = await verifyUser(token);
  if (!chapterId) throw new Error('Missing chapter ID');

  const { data: chapter, error: chErr } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id, tags, external_links')
    .eq('id', chapterId)
    .maybeSingle();
  if (chErr || !chapter) throw new Error('Chapter not found');

  const settings = parseCommunitySettingsRow(chapter);
  const parentId = settings.parent_community_id;
  if (!parentId) throw new Error('This community is not linked to a parent network.');

  const { data: parent } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id')
    .eq('id', parentId)
    .maybeSingle();

  const isAuthorized = isAdminUser(user) || parent?.leader_id === user.id;
  if (!isAuthorized) {
    throw new Error('Only the Founding Network Leader or a Platform Admin can pause or resume a chapter.');
  }

  const nextMode = paused ? 'draft' : 'hosted';
  const packed = packCommunitySettingsRow(chapter, { listing_mode: nextMode });

  const { error: updErr } = await supabaseAdmin
    .from('communities')
    .update({ tags: packed.tags, external_links: packed.external_links })
    .eq('id', chapterId);
  if (updErr) throw new Error(updErr.message);

  if (chapter.leader_id && chapter.leader_id !== user.id) {
    await safeInsertNotifications({
      user_id: chapter.leader_id,
      type: 'chapter',
      title: paused ? `Chapter Paused — ${chapter.name}` : `Chapter Resumed — ${chapter.name}`,
      message: paused
        ? `${parent?.name || 'Founding HQ'} temporarily paused "${chapter.name}" (hidden from public Discover & Map while under review).`
        : `${parent?.name || 'Founding HQ'} restored "${chapter.name}" to public listings.`,
      link: `/dashboard?community=${chapterId}`,
      is_read: false,
    });
  }

  return { updated: true, id: chapterId, listing_mode: nextMode, tags: packed.tags, external_links: packed.external_links };
}

/**
 * Allows a local volunteer Chapter Lead to cleanly step down at any time,
 * returning chapter ownership back to Founding HQ without deleting the chapter or its members.
 */
export async function stepDownFromChapterAction(chapterId, token) {
  const user = await verifyUser(token);
  if (!chapterId) throw new Error('Missing chapter ID');

  const { data: chapter, error: chErr } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id, tags, external_links')
    .eq('id', chapterId)
    .maybeSingle();
  if (chErr || !chapter) throw new Error('Chapter not found');

  if (chapter.leader_id !== user.id && !isAdminUser(user)) {
    throw new Error('Only the current Chapter Leader can step down.');
  }

  const settings = parseCommunitySettingsRow(chapter);
  const parentId = settings.parent_community_id;
  if (!parentId) throw new Error('Only official network chapters can be returned to a Founding HQ.');

  const { data: parent } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id')
    .eq('id', parentId)
    .maybeSingle();
  if (!parent?.leader_id) throw new Error('Founding parent HQ leader not found.');

  const { error: updErr } = await supabaseAdmin
    .from('communities')
    .update({ leader_id: parent.leader_id })
    .eq('id', chapterId);
  if (updErr) throw new Error(updErr.message);

  await supabaseAdmin
    .from('community_memberships')
    .upsert([{ community_id: chapterId, user_id: parent.leader_id, role: 'Leader' }], {
      onConflict: 'community_id,user_id',
    });

  if (parent.leader_id !== user.id) {
    await supabaseAdmin
      .from('community_memberships')
      .update({ role: 'Member' })
      .match({ community_id: chapterId, user_id: user.id });

    await safeInsertNotifications({
      user_id: parent.leader_id,
      type: 'chapter',
      title: `🤝 Chapter Returned to HQ — ${chapter.name}`,
      message: `The local lead for "${chapter.name}" has stepped down and returned leadership to ${parent.name || 'Founding HQ'}. All members and events are intact — generate a new Handover link whenever ready.`,
      link: `/dashboard?community=${encodeURIComponent(parent.id)}&tab=settings&section=chapters`,
      is_read: false,
    });
  }

  return { steppedDown: true, id: chapterId, returnedToLeaderId: parent.leader_id };
}

/**
 * Transfers chapter leadership cleanly to another member (supported for current Leader,
 * Founding Parent Leader emergency succession, or Platform Admin).
 */
export async function transferChapterLeadershipAction(chapterId, newLeaderUserId, token) {
  const user = await verifyUser(token);
  if (!chapterId || !newLeaderUserId) throw new Error('Missing chapter ID or target user');

  const { data: chapter, error: chErr } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id, tags, external_links')
    .eq('id', chapterId)
    .maybeSingle();

  if (chErr || !chapter) throw new Error('Chapter not found');

  const settings = parseCommunitySettingsRow(chapter);
  let isParentLeader = false;
  if (settings.parent_community_id) {
    const { data: parent } = await supabaseAdmin
      .from('communities')
      .select('leader_id')
      .eq('id', settings.parent_community_id)
      .maybeSingle();
    isParentLeader = Boolean(parent?.leader_id && parent.leader_id === user.id);
  }

  if (!isAdminUser(user) && chapter.leader_id !== user.id && !isParentLeader) {
    throw new Error('Only the current leader or founding network leader can transfer chapter ownership.');
  }

  const { error: updErr } = await supabaseAdmin
    .from('communities')
    .update({ leader_id: newLeaderUserId })
    .eq('id', chapterId);
  if (updErr) throw new Error(updErr.message);

  // Promote new leader in memberships & keep previous leader as Co-Leader if different
  await supabaseAdmin
    .from('community_memberships')
    .upsert([{ community_id: chapterId, user_id: newLeaderUserId, role: 'Leader' }], {
      onConflict: 'community_id,user_id',
    });

  if (chapter.leader_id && chapter.leader_id !== newLeaderUserId) {
    await supabaseAdmin
      .from('community_memberships')
      .update({ role: 'Co-Leader' })
      .match({ community_id: chapterId, user_id: chapter.leader_id });
  }

  await safeInsertNotifications({
    user_id: newLeaderUserId,
    type: 'chapter',
    title: `👑 You now lead ${chapter.name}!`,
    message: `Leadership of "${chapter.name}" has been handed over to you. Open your Leader Dashboard to manage local events and members.`,
    link: `/dashboard?community=${chapterId}`,
    is_read: false,
  });

  return { transferred: true, chapterId, newLeaderUserId };
}

/**
 * Generates a secure single-use 1-click Ownership Handover link (works for both standalone
 * communities set up on a leader's behalf AND multi-town chapters).
 * Stores ONLY the SHA-256 hash in external_links so private member invite_code is never touched
 * and the raw handover token can never be read from public community rows.
 */
export async function generateChapterHandoverCodeAction(chapterId, token, options = {}) {
  const user = await verifyUser(token);
  if (!chapterId) throw new Error('Missing community ID');

  const { data: chapter, error: chErr } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id, tags, external_links')
    .eq('id', chapterId)
    .maybeSingle();

  if (chErr || !chapter) throw new Error('Community not found');

  const settings = parseCommunitySettingsRow(chapter);
  let isParentLeader = false;
  if (settings.parent_community_id) {
    const { data: parent } = await supabaseAdmin
      .from('communities')
      .select('leader_id')
      .eq('id', settings.parent_community_id)
      .maybeSingle();
    isParentLeader = Boolean(parent?.leader_id && parent.leader_id === user.id);
  }

  if (!isAdminUser(user) && chapter.leader_id !== user.id && !isParentLeader) {
    throw new Error('Only the current leader, founding network leader, or platform admin can create a handover link.');
  }

  const keepAsCoLeader = options?.keepAsCoLeader !== false;
  const handoverCode = `HO-${randomBytes(12).toString('hex').toUpperCase()}`;
  const tokenHash = createHash('sha256').update(handoverCode).digest('hex');

  // Store handover token hash privately in community_private_meta (and scrub any legacy public external_links entry)
  const { error: metaErr } = await supabaseAdmin.from('community_private_meta').upsert(
    {
      community_id: chapterId,
      handover_token_hash: tokenHash,
      handover_prev_role: keepAsCoLeader ? 'Co-Leader' : 'remove',
      handover_created_by: user.id,
      handover_created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'community_id' }
  );
  if (metaErr) throw new Error(metaErr.message);

  const existingLinks = Array.isArray(chapter.external_links) ? chapter.external_links : [];
  if (existingLinks.some((item) => item && item.__type === 'handover_invite')) {
    const cleanedLinks = existingLinks.filter((item) => !item || item.__type !== 'handover_invite');
    await supabaseAdmin.from('communities').update({ external_links: cleanedLinks }).eq('id', chapterId);
  }

  return { chapterId, code: handoverCode, keepAsCoLeader };
}

/**
 * Claims community or chapter leadership via a valid single-use 1-click Handover link
 * (/invite?handover=<communityId>&code=HO-...).
 */
export async function claimChapterHandoverAction(chapterId, code, token) {
  const user = await verifyUser(token);
  if (!chapterId || !code) throw new Error('Invalid handover link');

  const [{ data: chapter, error: chErr }, { data: privMeta }] = await Promise.all([
    supabaseAdmin
      .from('communities')
      .select('id, name, leader_id, tags, external_links, invite_code')
      .eq('id', chapterId)
      .maybeSingle(),
    supabaseAdmin
      .from('community_private_meta')
      .select('handover_token_hash, handover_prev_role')
      .eq('community_id', chapterId)
      .maybeSingle(),
  ]);

  if (chErr || !chapter) throw new Error('Community not found');

  const existingLinks = Array.isArray(chapter.external_links) ? chapter.external_links : [];
  const legacyHandoverEntry = existingLinks.find((item) => item && item.__type === 'handover_invite');
  const storedHash = privMeta?.handover_token_hash || legacyHandoverEntry?.token_hash || null;
  const storedPrevRole = privMeta?.handover_prev_role || legacyHandoverEntry?.prev_role || 'Co-Leader';
  let isValid = false;
  let prevRole = 'Co-Leader';

  if (storedHash && String(code).startsWith('HO-')) {
    const providedHash = createHash('sha256').update(String(code)).digest('hex');
    const a = Buffer.from(String(storedHash), 'utf8');
    const b = Buffer.from(providedHash, 'utf8');
    if (a.length === b.length && timingSafeEqual(a, b)) {
      isValid = true;
      prevRole = storedPrevRole === 'remove' ? 'remove' : 'Co-Leader';
    }
  } else if (chapter.invite_code && String(chapter.invite_code).startsWith('HO-') && chapter.invite_code === code) {
    isValid = true;
  }

  if (!isValid) {
    throw new Error('This handover link has expired or already been claimed.');
  }

  const prevLeaderId = chapter.leader_id;
  const packed = packCommunitySettingsRow(
    {
      ...chapter,
      external_links: existingLinks.filter((item) => !item || item.__type !== 'handover_invite'),
    },
    { listing_mode: 'hosted' }
  );
  const updatePayload = {
    leader_id: user.id,
    tags: packed.tags,
    external_links: packed.external_links,
  };
  if (chapter.invite_code && String(chapter.invite_code).startsWith('HO-')) {
    updatePayload.invite_code = null;
  }

  // Clear handover token immediately so the link is strictly single-use
  const [{ error: updErr }] = await Promise.all([
    supabaseAdmin.from('communities').update(updatePayload).eq('id', chapterId),
    supabaseAdmin
      .from('community_private_meta')
      .update({
        handover_token_hash: null,
        handover_prev_role: null,
        updated_at: new Date().toISOString(),
      })
      .eq('community_id', chapterId),
  ]);
  if (updErr) throw new Error(updErr.message);

  await supabaseAdmin
    .from('community_memberships')
    .upsert([{ community_id: chapterId, user_id: user.id, role: 'Leader' }], {
      onConflict: 'community_id,user_id',
    });

  if (prevLeaderId && prevLeaderId !== user.id) {
    if (prevRole === 'remove') {
      await supabaseAdmin
        .from('community_memberships')
        .delete()
        .match({ community_id: chapterId, user_id: prevLeaderId });
    } else {
      await supabaseAdmin
        .from('community_memberships')
        .update({ role: 'Co-Leader' })
        .match({ community_id: chapterId, user_id: prevLeaderId });
    }

    await safeInsertNotifications({
      user_id: prevLeaderId,
      type: 'chapter',
      title: `🤝 ${chapter.name} Handover Complete`,
      message:
        prevRole === 'remove'
          ? `The new leader has claimed ownership of "${chapter.name}" and you have been stepped off as requested.`
          : `The new leader has claimed ownership of "${chapter.name}". You remain connected as Co-Leader for support.`,
      link: `/dashboard?community=${chapterId}`,
      is_read: false,
    });
  }

  return { claimed: true, chapterId, chapterName: chapter.name };
}

/**
 * Posts one network-wide HQ announcement across the founding chapter and all approved sister chapters,
 * plus sends in-app notifications to all members across the network.
 */
export async function broadcastToChaptersAction(parentCommunityId, { title, message, postToFeed = true }, token) {
  const user = await verifyUser(token);
  if (!parentCommunityId || !String(message || '').trim()) {
    throw new Error('Message is required');
  }

  const { data: allComms, error: cErr } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id, tags, external_links');
  if (cErr) throw new Error(cErr.message);

  const parent = (allComms || []).find((c) => c.id === parentCommunityId);
  if (!parent) throw new Error('Founding community not found');
  if (!isAdminUser(user) && parent.leader_id !== user.id) {
    throw new Error('Only the Founding Network Leader can broadcast to all chapters.');
  }

  const approvedChapters = (allComms || []).filter((c) => {
    if (c.id === parentCommunityId) return true;
    const s = parseCommunitySettingsRow(c);
    return s.parent_community_id === parentCommunityId && s.chapter_status === 'approved';
  });

  const targetIds = approvedChapters.map((c) => c.id);
  const cleanTitle = String(title || `${parent.name} Network Update`).trim();
  const cleanMsg = String(message || '').trim();

  if (postToFeed && targetIds.length > 0) {
    const feedRows = targetIds.map((cid) => ({
      id: crypto.randomUUID(),
      community_id: cid,
      author_id: user.id,
      text: `🏛️ **${cleanTitle}**\n\n${cleanMsg}`,
      is_announcement: true,
      is_pinned: false,
    }));
    await supabaseAdmin.from('feed_posts').insert(feedRows);
  }

  const { data: members } = await supabaseAdmin
    .from('community_memberships')
    .select('user_id')
    .in('community_id', targetIds)
    .neq('role', 'Pending');

  const uniqueUserIds = Array.from(
    new Set((members || []).map((m) => m.user_id).filter((uid) => uid && uid !== user.id))
  );

  if (uniqueUserIds.length > 0) {
    const notifRows = uniqueUserIds.map((uid) => ({
      user_id: uid,
      type: 'announcement',
      title: `🏛️ ${cleanTitle}`,
      message: cleanMsg.slice(0, 180),
      link: `/community/${parentCommunityId}`,
      is_read: false,
    }));
    await supabaseAdmin.from('notifications').insert(notifRows);
  }

  return {
    chaptersReached: targetIds.length,
    chaptersCount: targetIds.length,
    membersNotified: uniqueUserIds.length,
    notifiedCount: uniqueUserIds.length,
  };
}

/**
 * Increments the outbound click counter on a Public Directory Listing community
 * so Alex & the team have real local demand proof when inviting the organiser to claim.
 */
export async function trackDirectoryClickAction(communityId) {
  if (!communityId) return { ok: false };
  try {
    const { data: comm } = await supabaseAdmin
      .from('communities')
      .select('id, tags, external_links')
      .eq('id', communityId)
      .maybeSingle();
    if (!comm) return { ok: false };

    const current = parseCommunitySettingsRow(comm);
    const nextCount = Math.max(0, Number(current.directory_click_count) || 0) + 1;
    const packed = packCommunitySettingsRow(comm, { directory_click_count: nextCount });
    await supabaseAdmin
      .from('communities')
      .update({ external_links: packed.external_links })
      .eq('id', communityId);

    return { ok: true, count: nextCount };
  } catch {
    return { ok: false };
  }
}

/**
 * Allows the real organiser of an Unclaimed / Public Directory Listing to request
 * either a 1-click Ownership Claim OR instant Removal/Takedown.
 * Notifies the listing creator and all Platform Admins immediately.
 */
export async function requestCommunityClaimOrRemovalAction(
  communityId,
  { actionType = 'claim', contactName = '', contactEmail = '', note = '' } = {},
  token = null
) {
  if (!communityId) throw new Error('Missing community ID');
  const cleanType = actionType === 'remove' ? 'remove' : 'claim';
  const cleanName = String(contactName || '').trim().slice(0, 100);
  const cleanEmail = String(contactEmail || '').trim().slice(0, 160);
  const cleanNote = String(note || '').trim().slice(0, 500);

  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid contact email so our team can verify and respond.');
  }

  let requesterUid = null;
  if (token) {
    try {
      const u = await verifyUser(token);
      requesterUid = u?.id || null;
    } catch {}
  }

  const { data: comm, error: commErr } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id')
    .eq('id', communityId)
    .maybeSingle();
  if (commErr || !comm) throw new Error('Community not found');

  // Notify listing creator + all platform admins
  const recipientIds = new Set();
  if (comm.leader_id) recipientIds.add(comm.leader_id);

  try {
    let page = 1;
    while (page <= 5) {
      const { data: authPage } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
      const batch = authPage?.users || [];
      for (const au of batch) {
        if (au?.id && au?.email && ADMIN_EMAILS.includes(String(au.email).toLowerCase())) {
          recipientIds.add(au.id);
        }
      }
      if (batch.length < 200) break;
      page += 1;
    }
  } catch {}

  const title =
    cleanType === 'remove'
      ? `🛑 Removal Request: ${comm.name}`
      : `🏛️ Claim Request: ${comm.name}`;
  const summary =
    cleanType === 'remove'
      ? `${cleanName || 'Organiser'} (${cleanEmail}) requested removal of directory listing "${comm.name}".${cleanNote ? ` Note: ${cleanNote}` : ''}`
      : `${cleanName || 'Organiser'} (${cleanEmail}) requested to claim ownership of "${comm.name}". Open Settings → Hand Over to generate their 1-click handover link.${cleanNote ? ` Note: ${cleanNote}` : ''}`;

  const notifRows = Array.from(recipientIds).map((uid) => ({
    user_id: uid,
    type: cleanType === 'remove' ? 'moderation' : 'chapter',
    title,
    message: summary.slice(0, 280),
    link: `/dashboard?community=${encodeURIComponent(communityId)}&tab=settings&section=advanced`,
    is_read: false,
  }));

  if (notifRows.length > 0) {
    await safeInsertNotifications(notifRows);
  }

  return {
    submitted: true,
    actionType: cleanType,
    requesterUid,
    communityName: comm.name,
  };
}

/**
 * Records a user's 1-time per-club Digital Waiver signature cleanly in communities.external_links
 * ({ __type: 'waiver_signatures', byUser: { [userId]: { signed_at, name, typed_name, photo_opt_out, waiver_version } } })
 * while saving private ICE contact details ONLY onto the user's private profile (never in public communities rows).
 */
export async function signCommunityWaiverAction(communityId, payloadOrToken, maybeToken) {
  const isLegacyCall = typeof payloadOrToken === 'string' && !maybeToken;
  const payload = isLegacyCall ? {} : (payloadOrToken && typeof payloadOrToken === 'object' ? payloadOrToken : {});
  const token = isLegacyCall ? payloadOrToken : maybeToken;

  const user = await verifyUser(token);
  if (!communityId) throw new Error('Missing community ID');

  const [{ data: comm, error: commErr }, { data: userRow }] = await Promise.all([
    supabaseAdmin
      .from('communities')
      .select('id, name, external_links')
      .eq('id', communityId)
      .maybeSingle(),
    supabaseAdmin
      .from('users')
      .select('name, emergency_contact_name, emergency_contact_phone')
      .eq('id', user.id)
      .maybeSingle(),
  ]);

  if (commErr || !comm) throw new Error('Community not found');

  const cleanTypedName = String(payload.typedName || userRow?.name || user.user_metadata?.full_name || '').trim().slice(0, 120);
  if (cleanTypedName.length < 2) {
    throw new Error('Please type your full name to sign the waiver.');
  }

  const cleanIceName = String(payload.iceName || '').trim().slice(0, 120);
  const cleanIcePhone = String(payload.icePhone || '').trim().slice(0, 40);
  const photoOptOut = Boolean(payload.photoOptOut);

  const existingLinks = Array.isArray(comm.external_links) ? comm.external_links : [];
  const settingsEntry = existingLinks.find((item) => item && item.__type === 'community_settings') || {};
  const effectiveWaiverText = String(settingsEntry.waiver_text || '').trim() || DEFAULT_CLUB_WAIVER_TEXT;
  const waiverVersion = computeWaiverVersion(effectiveWaiverText);

  // Store private ICE strictly on the user's private profile record (never in public community rows!)
  if (cleanIceName && cleanIcePhone.replace(/[^0-9+]/g, '').length >= 6) {
    try {
      await supabaseAdmin
        .from('users')
        .update({
          emergency_contact_name: cleanIceName,
          emergency_contact_phone: cleanIcePhone,
        })
        .eq('id', user.id);
    } catch (iceErr) {
      console.warn('[signCommunityWaiverAction] Could not save ICE to user profile:', iceErr?.message);
    }
  }

  const signedAt = new Date().toISOString();
  const displayName = userRow?.name || user.user_metadata?.full_name || cleanTypedName;
  const signatureRecord = {
    signed_at: signedAt,
    name: displayName,
    typed_name: cleanTypedName,
    photo_opt_out: photoOptOut,
    waiver_version: waiverVersion,
  };

  // Atomic upsert into RLS-protected community_waiver_signatures table (never exposed in public external_links)
  const { error: sigErr } = await supabaseAdmin.from('community_waiver_signatures').upsert(
    {
      community_id: communityId,
      user_id: user.id,
      name: displayName,
      typed_name: cleanTypedName,
      photo_opt_out: photoOptOut,
      waiver_version: waiverVersion,
      signed_at: signedAt,
    },
    { onConflict: 'community_id,user_id' }
  );
  if (sigErr) throw new Error(sigErr.message);

  // Clean up any legacy waiver_signatures blob in public external_links if present
  if (existingLinks.some((item) => item && item.__type === 'waiver_signatures')) {
    const cleanedLinks = existingLinks.filter((item) => !item || item.__type !== 'waiver_signatures');
    await supabaseAdmin.from('communities').update({ external_links: cleanedLinks }).eq('id', communityId);
  }

  return {
    signed: true,
    communityId,
    userId: user.id,
    signedAt,
    signature: signatureRecord,
    iceSaved: Boolean(cleanIceName && cleanIcePhone.replace(/[^0-9+]/g, '').length >= 6),
  };
}

/**
 * Posts or clears a 1-Tap Live Weather / Venue Swap Alert on an event (Outdoor Logistics module)
 * and sends an immediate in-app notification to all confirmed attendees.
 */
export async function sendVenueWeatherAlertAction(
  eventId,
  { alertText = '', newLocation = '', clearAlert = false } = {},
  token
) {
  const user = await verifyUser(token);
  if (!eventId) throw new Error('Missing event ID');

  const { data: ev, error: evErr } = await supabaseAdmin
    .from('events')
    .select('id, title, community_id, description, location')
    .eq('id', eventId)
    .maybeSingle();
  if (evErr || !ev) throw new Error('Event not found');

  let canManage = isAdminUser(user);
  if (!canManage) {
    const [{ data: commRow }, { data: memRow }] = await Promise.all([
      supabaseAdmin.from('communities').select('leader_id').eq('id', ev.community_id).maybeSingle(),
      supabaseAdmin
        .from('community_memberships')
        .select('role')
        .match({ community_id: ev.community_id, user_id: user.id })
        .maybeSingle(),
    ]);
    canManage =
      commRow?.leader_id === user.id ||
      memRow?.role === 'Leader' ||
      memRow?.role === 'Co-Leader';
  }
  if (!canManage) throw new Error('Only community leaders can post a venue or weather alert.');

  const baseDesc = String(ev.description || '')
    .replace(/\s*\[VenueAlert:\s*[^\]]+\]/gi, '')
    .replace(/\s*\[VenueAlertAt:\s*[^\]]+\]/gi, '')
    .trim();

  const cleanAlert = String(alertText || '').replace(/[[\]\r\n]+/g, ' ').trim().slice(0, 240);
  const cleanLoc = String(newLocation || '').trim().slice(0, 180);
  const nowIso = new Date().toISOString();

  const nextDesc =
    clearAlert || !cleanAlert
      ? baseDesc
      : `${baseDesc ? `${baseDesc}\n` : ''}[VenueAlert: ${cleanAlert}]\n[VenueAlertAt: ${nowIso}]`;

  const updateFields = { description: nextDesc };
  if (!clearAlert && cleanLoc) {
    updateFields.location = cleanLoc;
  }

  const { error: updErr } = await supabaseAdmin
    .from('events')
    .update(updateFields)
    .eq('id', eventId);
  if (updErr) throw new Error(updErr.message);

  let notifiedCount = 0;
  if (!clearAlert && cleanAlert) {
    const { data: rsvps } = await supabaseAdmin
      .from('event_rsvps')
      .select('user_id')
      .eq('event_id', eventId)
      .in('status', ['going', 'checked_in']);

    const uids = Array.from(
      new Set((rsvps || []).map((r) => r.user_id).filter((uid) => uid && uid !== user.id && !String(uid).startsWith('guest_')))
    );
    if (uids.length > 0) {
      const notifRows = uids.map((uid) => ({
        user_id: uid,
        type: 'event',
        title: `⚠️ Venue / Weather Alert: ${ev.title}`,
        message: cleanAlert.slice(0, 220),
        link: `/events/${eventId}`,
        is_read: false,
      }));
      await safeInsertNotifications(notifRows);
      notifiedCount = uids.length;
    }
  }

  return {
    updated: true,
    eventId,
    notifiedCount,
    description: nextDesc,
    location: updateFields.location || ev.location,
  };
}

// =============================================================================
// MODULE #7: EVENT CREW, VOLUNTEER SHIFTS & COMMITTEE CHECKLISTS
// =============================================================================

function unpackCrewPlansFromLinks(rawLinks) {
  const arr = Array.isArray(rawLinks) ? rawLinks : [];
  const entry = arr.find((item) => item && item.__type === 'event_crew_plans');
  const byEvent = entry?.byEvent && typeof entry.byEvent === 'object' ? { ...entry.byEvent } : {};
  const rest = arr.filter((item) => !item || item.__type !== 'event_crew_plans');
  return { byEvent, rest };
}

function sanitizeCrewPlanPayload(plan = {}, prevPlan = {}) {
  const prevRolesMap = new Map(
    (Array.isArray(prevPlan?.roles) ? prevPlan.roles : []).map((r) => [r.id, r])
  );
  const rawRoles = Array.isArray(plan?.roles) ? plan.roles.slice(0, 15) : [];
  const roles = rawRoles
    .map((r, idx) => {
      const id = String(r?.id || `role-${idx + 1}-${Date.now().toString(36)}`).trim().slice(0, 64);
      const title = String(r?.title || '').trim().slice(0, 80);
      if (!title) return null;
      const shift = String(r?.shift || '').trim().slice(0, 48);
      const brief = String(r?.brief || '').trim().slice(0, 240);
      const slots = Math.min(200, Math.max(1, Math.round(Number(r?.slots) || 1)));
      const prevRole = prevRolesMap.get(id);
      const rawVols = Array.isArray(r?.volunteers)
        ? r.volunteers
        : (Array.isArray(prevRole?.volunteers) ? prevRole.volunteers : []);
      const volunteers = rawVols
        .filter((v) => v && v.userId)
        .slice(0, slots)
        .map((v) => ({
          userId: String(v.userId),
          name: String(v.name || 'Volunteer').trim().slice(0, 80),
          signedUpAt: v.signedUpAt || new Date().toISOString(),
        }));
      return { id, title, shift, brief, slots, volunteers };
    })
    .filter(Boolean);

  const rawTasks = Array.isArray(plan?.tasks) ? plan.tasks.slice(0, 25) : [];
  const tasks = rawTasks
    .map((t, idx) => {
      const id = String(t?.id || `task-${idx + 1}-${Date.now().toString(36)}`).trim().slice(0, 64);
      const text = String(t?.text || '').trim().slice(0, 160);
      if (!text) return null;
      const owner = String(t?.owner || '').trim().slice(0, 60);
      return { id, text, owner, done: Boolean(t?.done) };
    })
    .filter(Boolean);

  return { roles, tasks, updatedAt: new Date().toISOString() };
}

async function verifyEventBelongsToCommunity(eventId, communityId) {
  if (!eventId || !communityId) throw new Error('Missing community or event ID');
  const { data: ev } = await supabaseAdmin
    .from('events')
    .select('id, title, community_id, cohost_community_ids')
    .eq('id', eventId)
    .maybeSingle();
  if (!ev) throw new Error('Event not found');
  const cohosts = Array.isArray(ev.cohost_community_ids) ? ev.cohost_community_ids : [];
  if (ev.community_id !== communityId && !cohosts.includes(communityId)) {
    throw new Error('Forbidden: Event does not belong to this community.');
  }
  return ev;
}

async function assembleCrewPlanFromTables(communityId, eventId, fallbackPlan = null) {
  const [{ data: planRow }, { data: signupRows }] = await Promise.all([
    supabaseAdmin
      .from('event_crew_plans')
      .select('event_id, community_id, roles, tasks, updated_at')
      .eq('event_id', eventId)
      .maybeSingle(),
    supabaseAdmin
      .from('event_crew_signups')
      .select('role_id, user_id, user_name, signed_up_at')
      .eq('event_id', eventId)
      .order('signed_up_at', { ascending: true }),
  ]);

  if (!planRow) {
    return fallbackPlan || null;
  }
  if (communityId && planRow.community_id && planRow.community_id !== communityId) {
    return fallbackPlan || null;
  }

  const signupsByRole = {};
  (signupRows || []).forEach((s) => {
    if (!s?.role_id || !s?.user_id) return;
    if (!signupsByRole[s.role_id]) signupsByRole[s.role_id] = [];
    signupsByRole[s.role_id].push({
      userId: s.user_id,
      name: s.user_name || 'Volunteer',
      signedUpAt: s.signed_up_at || new Date().toISOString(),
    });
  });

  const baseRoles = Array.isArray(planRow.roles) ? planRow.roles : [];
  return {
    roles: baseRoles.map((r) => ({
      ...r,
      volunteers: signupsByRole[r.id] || [],
    })),
    tasks: Array.isArray(planRow.tasks) ? planRow.tasks : [],
    updatedAt: planRow.updated_at || new Date().toISOString(),
  };
}

export async function saveEventCrewPlanAction(communityId, eventId, plan, token) {
  const user = await verifyUser(token);
  const isAdmin = isAdminUser(user);
  if (!communityId || !eventId) throw new Error('Missing community or event ID');

  const evRow = await verifyEventBelongsToCommunity(eventId, communityId);
  const canonicalCommunityId = evRow.community_id || communityId;
  const role = await getCommunityRole(user.id, communityId);
  if (!isAdmin && role !== 'Leader' && role !== 'Co-Leader') {
    throw new Error('Forbidden: Only community leaders or co-leaders can edit crew shifts.');
  }

  const [{ data: comm, error: fetchErr }, existingTablePlan] = await Promise.all([
    supabaseAdmin.from('communities').select('id, external_links').eq('id', canonicalCommunityId).maybeSingle(),
    assembleCrewPlanFromTables(canonicalCommunityId, eventId),
  ]);
  if (fetchErr || !comm) throw new Error('Community not found');

  const { byEvent } = unpackCrewPlansFromLinks(comm.external_links);
  const priorPlan = existingTablePlan || byEvent[eventId] || null;
  const sanitized = sanitizeCrewPlanPayload(plan, priorPlan);
  const nowIso = new Date().toISOString();

  // Store shift definitions & committee tasks cleanly in public.event_crew_plans (volunteers live in atomic event_crew_signups)
  const rolesWithoutInlineVols = (sanitized.roles || []).map(({ volunteers: _ignored, ...restRole }) => restRole);
  const { error: upsertErr } = await supabaseAdmin
    .from('event_crew_plans')
    .upsert(
      {
        event_id: eventId,
        community_id: canonicalCommunityId,
        roles: rolesWithoutInlineVols,
        tasks: sanitized.tasks || [],
        updated_at: nowIso,
      },
      { onConflict: 'event_id' }
    );
  if (upsertErr) throw new Error(upsertErr.message);

  // Sync any leader-added/preserved volunteers from legacy plans & prune signups for deleted roles
  const validRoleIds = new Set(rolesWithoutInlineVols.map((r) => r.id));
  const { data: existingSignups } = await supabaseAdmin
    .from('event_crew_signups')
    .select('id, role_id, user_id')
    .eq('event_id', eventId);

  const staleIds = (existingSignups || [])
    .filter((s) => !validRoleIds.has(s.role_id))
    .map((s) => s.id);
  if (staleIds.length > 0) {
    await supabaseAdmin.from('event_crew_signups').delete().in('id', staleIds);
  }

  // If this was migrated from legacy external_links and had volunteers not yet in event_crew_signups, seed them once
  if (!existingTablePlan && priorPlan?.roles?.length) {
    const seedRows = [];
    (priorPlan.roles || []).forEach((r) => {
      if (!validRoleIds.has(r.id)) return;
      (r.volunteers || []).forEach((v) => {
        if (!v?.userId) return;
        seedRows.push({
          event_id: eventId,
          community_id: communityId,
          role_id: r.id,
          user_id: v.userId,
          user_name: v.name || 'Volunteer',
          signed_up_at: v.signedUpAt || nowIso,
        });
      });
    });
    if (seedRows.length > 0) {
      await supabaseAdmin
        .from('event_crew_signups')
        .upsert(seedRows, { onConflict: 'event_id,role_id,user_id', ignoreDuplicates: true });
    }
  }

  const assembled = (await assembleCrewPlanFromTables(communityId, eventId)) || sanitized;
  return { saved: true, communityId, eventId, plan: assembled };
}

export async function toggleCrewShiftSignupAction(communityId, eventId, roleId, token) {
  const user = await verifyUser(token);
  if (!communityId || !eventId || !roleId) throw new Error('Missing shift details');

  const evRow = await verifyEventBelongsToCommunity(eventId, communityId);
  const canonicalCommunityId = evRow.community_id || communityId;

  // Enforce private community membership before signing up as event crew
  const { data: commAccess } = await supabaseAdmin
    .from('communities')
    .select('id, is_private, visibility, is_banned, leader_id')
    .eq('id', canonicalCommunityId)
    .maybeSingle();
  if (!commAccess || commAccess.is_banned) throw new Error('Community unavailable');
  const isPrivateComm = Boolean(
    commAccess.is_private ||
      commAccess.visibility === 'private' ||
      commAccess.visibility === 'invite-only'
  );
  if (isPrivateComm && !isAdminUser(user) && commAccess.leader_id !== user.id) {
    const checkIds = Array.from(
      new Set([canonicalCommunityId, ...(Array.isArray(evRow.cohost_community_ids) ? evRow.cohost_community_ids : [])].filter(Boolean))
    );
    const { data: mems } = await supabaseAdmin
      .from('community_memberships')
      .select('role')
      .eq('user_id', user.id)
      .in('community_id', checkIds);
    const isApprovedMember = (mems || []).some((m) => m.role && String(m.role).toLowerCase() !== 'pending');
    if (!isApprovedMember) {
      throw new Error('Forbidden: Join this private community before volunteering for its crew shifts.');
    }
  }

  const [tablePlan, { data: userRow }] = await Promise.all([
    assembleCrewPlanFromTables(canonicalCommunityId, eventId),
    supabaseAdmin.from('users').select('name').eq('id', user.id).maybeSingle(),
  ]);

  let currentPlan = tablePlan;

  // One-time lazy migration fallback if a legacy plan still only lives in communities.external_links
  if (!currentPlan) {
    const { data: comm } = await supabaseAdmin
      .from('communities')
      .select('id, external_links')
      .eq('id', communityId)
      .maybeSingle();
    const { byEvent } = unpackCrewPlansFromLinks(comm?.external_links);
    const legacy = byEvent[eventId];
    if (legacy && Array.isArray(legacy.roles)) {
      const nowIso = new Date().toISOString();
      await supabaseAdmin.from('event_crew_plans').upsert(
        {
          event_id: eventId,
          community_id: communityId,
          roles: legacy.roles.map(({ volunteers: _v, ...r }) => r),
          tasks: Array.isArray(legacy.tasks) ? legacy.tasks : [],
          updated_at: nowIso,
        },
        { onConflict: 'event_id' }
      );
      const seedSignups = [];
      legacy.roles.forEach((r) => {
        (r.volunteers || []).forEach((v) => {
          if (v?.userId && r.id) {
            seedSignups.push({
              event_id: eventId,
              community_id: communityId,
              role_id: r.id,
              user_id: v.userId,
              user_name: v.name || 'Volunteer',
              signed_up_at: v.signedUpAt || nowIso,
            });
          }
        });
      });
      if (seedSignups.length > 0) {
        await supabaseAdmin
          .from('event_crew_signups')
          .upsert(seedSignups, { onConflict: 'event_id,role_id,user_id', ignoreDuplicates: true });
      }
      currentPlan = await assembleCrewPlanFromTables(communityId, eventId);
    }
  }

  if (!currentPlan || !Array.isArray(currentPlan.roles)) {
    throw new Error('No crew shifts configured for this event.');
  }

  const targetRole = currentPlan.roles.find((r) => r.id === roleId);
  if (!targetRole) throw new Error('Crew shift role not found.');

  // Atomic per-volunteer check & toggle in public.event_crew_signups (zero concurrent overwrite race conditions!)
  const { data: existingRow } = await supabaseAdmin
    .from('event_crew_signups')
    .select('id')
    .match({ event_id: eventId, role_id: roleId, user_id: user.id })
    .maybeSingle();

  let actionType;
  if (existingRow?.id) {
    const { error: delErr } = await supabaseAdmin
      .from('event_crew_signups')
      .delete()
      .eq('id', existingRow.id);
    if (delErr) throw new Error(delErr.message);
    actionType = 'left';
  } else {
    const cap = Math.max(1, Number(targetRole.slots) || 1);
    const { count: currentFilled } = await supabaseAdmin
      .from('event_crew_signups')
      .select('id', { count: 'exact', head: true })
      .match({ event_id: eventId, role_id: roleId });

    if ((currentFilled || 0) >= cap) {
      throw new Error(`All ${cap} spots for "${targetRole.title}" are already filled.`);
    }

    const displayName = String(userRow?.name || user?.user_metadata?.full_name || 'Volunteer').trim().slice(0, 80);
    const { error: insErr } = await supabaseAdmin
      .from('event_crew_signups')
      .upsert(
        {
          event_id: eventId,
          community_id: communityId,
          role_id: roleId,
          user_id: user.id,
          user_name: displayName,
          signed_up_at: new Date().toISOString(),
        },
        { onConflict: 'event_id,role_id,user_id', ignoreDuplicates: true }
      );
    if (insErr) throw new Error(insErr.message);
    actionType = 'joined';
  }

  const nextPlan = (await assembleCrewPlanFromTables(communityId, eventId)) || currentPlan;
  return { ok: true, action: actionType, communityId, eventId, roleId, plan: nextPlan };
}

export async function toggleCrewTaskDoneAction(communityId, eventId, taskId, token) {
  const user = await verifyUser(token);
  const isAdmin = isAdminUser(user);
  if (!communityId || !eventId || !taskId) throw new Error('Missing task details');

  const evRow = await verifyEventBelongsToCommunity(eventId, communityId);
  const canonicalCommunityId = evRow.community_id || communityId;

  let currentPlan = await assembleCrewPlanFromTables(canonicalCommunityId, eventId);
  if (!currentPlan) {
    const { data: comm } = await supabaseAdmin
      .from('communities')
      .select('id, external_links')
      .eq('id', canonicalCommunityId)
      .maybeSingle();
    const { byEvent } = unpackCrewPlansFromLinks(comm?.external_links);
    currentPlan = byEvent[eventId] || null;
  }

  if (!currentPlan || !Array.isArray(currentPlan.tasks)) {
    throw new Error('No crew checklist found for this event.');
  }

  const role = await getCommunityRole(user.id, communityId);
  const isCrewMember = (currentPlan.roles || []).some((r) =>
    (r.volunteers || []).some((v) => v.userId === user.id)
  );
  if (!isAdmin && role !== 'Leader' && role !== 'Co-Leader' && !isCrewMember) {
    throw new Error('Forbidden: Only organisers or signed-up crew members can update tasks.');
  }

  const nextTasks = currentPlan.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t));
  const nowIso = new Date().toISOString();
  const { error: updErr } = await supabaseAdmin
    .from('event_crew_plans')
    .upsert(
      {
        event_id: eventId,
        community_id: canonicalCommunityId,
        roles: (currentPlan.roles || []).map(({ volunteers: _v, ...r }) => r),
        tasks: nextTasks,
        updated_at: nowIso,
      },
      { onConflict: 'event_id' }
    );
  if (updErr) throw new Error(updErr.message);

  const nextPlan = (await assembleCrewPlanFromTables(canonicalCommunityId, eventId)) || { ...currentPlan, tasks: nextTasks, updatedAt: nowIso };
  return { ok: true, communityId: canonicalCommunityId, eventId, taskId, plan: nextPlan };
}

export async function sendCrewBroadcastAction(communityId, eventId, message, token) {
  const user = await verifyUser(token);
  const isAdmin = isAdminUser(user);
  if (!communityId || !eventId) throw new Error('Missing community or event ID');

  const evRow = await verifyEventBelongsToCommunity(eventId, communityId);
  const canonicalCommunityId = evRow.community_id || communityId;

  const role = await getCommunityRole(user.id, communityId);
  if (!isAdmin && role !== 'Leader' && role !== 'Co-Leader') {
    throw new Error('Forbidden: Only leaders or co-leaders can broadcast to event crew.');
  }

  const cleanMsg = String(message || '').trim().slice(0, 280);
  if (cleanMsg.length < 4) throw new Error('Please enter a short crew briefing message.');

  const [{ data: comm }, { data: ev }, tablePlan] = await Promise.all([
    supabaseAdmin.from('communities').select('id, name, external_links').eq('id', canonicalCommunityId).maybeSingle(),
    supabaseAdmin.from('events').select('id, title').eq('id', eventId).maybeSingle(),
    assembleCrewPlanFromTables(canonicalCommunityId, eventId),
  ]);
  if (!comm) throw new Error('Community not found');

  const { byEvent } = unpackCrewPlansFromLinks(comm.external_links);
  const plan = tablePlan || byEvent[eventId];
  const crewUserIds = Array.from(
    new Set(
      (plan?.roles || [])
        .flatMap((r) => (r.volunteers || []).map((v) => v.userId))
        .filter((uid) => uid && uid !== user.id)
    )
  );

  if (crewUserIds.length === 0) {
    return { sent: 0, message: 'No other crew volunteers signed up yet.' };
  }

  const notifRows = crewUserIds.map((uid) => ({
    user_id: uid,
    type: 'event',
    title: `🦺 Crew Briefing: ${ev?.title || comm.name}`,
    message: cleanMsg,
    link: `/events/${eventId}#crew`,
    is_read: false,
  }));
  await supabaseAdmin.from('notifications').insert(notifRows);

  return { sent: crewUserIds.length };
}

/**
 * Founding HQ 1-tap sync: pushes HQ's safety modules (waiver wording, safeguarding,
 * first-timer kit & rhythm) to all approved child chapters while leaving local chapter
 * dates, cover photos, and local settings untouched.
 */
export async function pushSafetyModulesToChaptersAction(parentCommunityId, token) {
  const user = await verifyUser(token);
  if (!parentCommunityId) throw new Error('Missing parent community ID');

  const { data: parent } = await supabaseAdmin
    .from('communities')
    .select('id, name, leader_id, tags, external_links')
    .eq('id', parentCommunityId)
    .maybeSingle();
  if (!parent) throw new Error('Parent community not found');

  if (!isAdminUser(user) && parent.leader_id !== user.id) {
    throw new Error('Only the Founding Network Leader or a platform admin can sync safety settings across chapters.');
  }

  const parentSettings = parseCommunitySettingsRow(parent);
  const { data: allComms } = await supabaseAdmin
    .from('communities')
    .select('id, name, tags, external_links');

  const childChapters = (allComms || []).filter((c) => {
    if (c.id === parentCommunityId) return false;
    const s = parseCommunitySettingsRow(c);
    return s.parent_community_id === parentCommunityId && s.chapter_status !== 'declined';
  });

  let updatedCount = 0;
  for (const ch of childChapters) {
    const chSettings = parseCommunitySettingsRow(ch);
    const mergedModules = Array.from(
      new Set([
        ...(Array.isArray(chSettings.enabled_modules) ? chSettings.enabled_modules : []),
        ...(Array.isArray(parentSettings.enabled_modules) ? parentSettings.enabled_modules : []),
      ])
    );
    const packed = packCommunitySettingsRow(ch, {
      enabled_modules: mergedModules,
      require_waiver: Boolean(parentSettings.require_waiver),
      waiver_text: parentSettings.waiver_text || '',
      safeguarding_enabled: Boolean(parentSettings.safeguarding_enabled),
      safeguarding_lead_name: parentSettings.safeguarding_lead_name || '',
      show_helpline_footer: Boolean(parentSettings.show_helpline_footer),
      first_timer_rhythm: Array.isArray(parentSettings.first_timer_rhythm) ? parentSettings.first_timer_rhythm : [],
      first_timer_kit: Array.isArray(parentSettings.first_timer_kit) ? parentSettings.first_timer_kit : [],
    });
    const { error } = await supabaseAdmin
      .from('communities')
      .update({ tags: packed.tags, external_links: packed.external_links })
      .eq('id', ch.id);
    if (!error) updatedCount += 1;
  }

  return { updatedCount, totalChapters: childChapters.length };
}

/**
 * Persists a Council Social Prescribing referral link in public.prescribing_links.
 */
export async function createPrescribingLinkAction({ label, communityId = null }, token) {
  const user = await verifyUser(token);
  const { data: userRow } = await supabaseAdmin.from('users').select('role').eq('id', user.id).maybeSingle();
  if (!isAdminUser(user) && userRow?.role !== 'council') {
    throw new Error('Forbidden: Council or Admin access required.');
  }
  const cleanLabel = String(label || '').trim().slice(0, 120);
  if (!cleanLabel) throw new Error('Please enter a link name.');

  const id = `rx-${randomBytes(4).toString('hex')}`;
  const { data, error } = await supabaseAdmin
    .from('prescribing_links')
    .insert({
      id,
      label: cleanLabel,
      community_id: communityId || null,
      uses: 0,
      created_by: user.id,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deletePrescribingLinkAction(linkId, token) {
  const user = await verifyUser(token);
  const { data: userRow } = await supabaseAdmin.from('users').select('role').eq('id', user.id).maybeSingle();
  if (!isAdminUser(user) && userRow?.role !== 'council') {
    throw new Error('Forbidden: Council or Admin access required.');
  }
  if (!linkId) throw new Error('Missing link ID');
  const { error } = await supabaseAdmin.from('prescribing_links').delete().eq('id', linkId);
  if (error) throw new Error(error.message);
  return { deleted: true, id: linkId };
}

/**
 * Returns 30-day live impressions & clicks for sponsorships owned by the authenticated business sponsor.
 */
export async function getMySponsorAnalyticsAction(token) {
  const user = await verifyUser(token);
  const { data: mySponsors } = await supabaseAdmin
    .from('sponsors')
    .select('id, name, tier, status, proposal_id')
    .eq('owner_user_id', user.id);

  const sponsorIds = (mySponsors || []).map((s) => s.id).filter(Boolean);
  if (sponsorIds.length === 0) return { bySponsor: {} };

  const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: rows } = await supabaseAdmin
    .from('sponsor_analytics_events')
    .select('sponsor_id, event_type, created_at')
    .in('sponsor_id', sponsorIds)
    .gte('created_at', sinceIso)
    .limit(5000);

  const bySponsor = {};
  sponsorIds.forEach((sid) => {
    bySponsor[sid] = { views: 0, clicks: 0 };
  });
  (rows || []).forEach((r) => {
    if (!bySponsor[r.sponsor_id]) bySponsor[r.sponsor_id] = { views: 0, clicks: 0 };
    if (r.event_type === 'profile_view' || r.event_type === 'badge_impression') {
      bySponsor[r.sponsor_id].views += 1;
    } else if (r.event_type === 'website_click' || r.event_type === 'perk_click') {
      bySponsor[r.sponsor_id].clicks += 1;
    }
  });
  return { bySponsor, windowDays: 30 };
}
