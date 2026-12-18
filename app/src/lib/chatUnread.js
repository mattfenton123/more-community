import { parseChannel } from './channelMeta';
import { isEventUpcoming } from './calendar';

const MUTED_CHAT_CLUBS_KEY = 'more_muted_chat_clubs_v1';

export function getMutedChatCommunityIds() {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(MUTED_CHAT_CLUBS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter(Boolean) : []);
  } catch {
    return new Set();
  }
}

export function setMutedChatCommunityIds(idSet) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(MUTED_CHAT_CLUBS_KEY, JSON.stringify(Array.from(idSet || [])));
  } catch {}
}

/**
 * Counts unread chat threads (DMs + joined community channels + private side-groups + event Q&A)
 * using the exact same read-receipt rules as /chat so Desktop Header, Mobile BottomNav, and Chat Inbox stay 100% in sync.
 */
export function countUnreadChatThreads({
  user,
  directMessages = [],
  messages = [],
  channels = [],
  events = [],
  eventRsvps = {},
  eventComments = {},
  chatReadReceipts = [],
  isUserBlocked,
  mutedCommunityIds = null,
}) {
  if (!user?.id) return 0;
  const mutedSet = mutedCommunityIds instanceof Set ? mutedCommunityIds : getMutedChatCommunityIds();

  const isBlocked = (uid) => Boolean(!user.isAdmin && uid && typeof isUserBlocked === 'function' && isUserBlocked(uid));

  // Pre-index latest last_read_at per (communityId, channelId) in O(R)
  const readMap = new Map();
  (chatReadReceipts || []).forEach((r) => {
    if (!r?.channel_id) return;
    const key = `${r.community_id || '__DM__'}::${r.channel_id}`;
    const ms = new Date(r.last_read_at || 0).getTime();
    if (!Number.isNaN(ms) && ms > (readMap.get(key) || 0)) {
      readMap.set(key, ms);
    }
  });

  let unreadThreads = 0;

  // 1. Direct Message threads
  const dmByPartner = new Map();
  (directMessages || []).forEach((dm) => {
    const otherId = dm.senderId === user.id ? dm.receiverId : dm.senderId;
    if (!otherId || otherId === user.id || isBlocked(otherId)) return;
    if (dm.senderId === user.id) return;
    const ms = new Date(dm.createdAt || dm.created_at || 0).getTime();
    if (ms > (dmByPartner.get(otherId) || 0)) {
      dmByPartner.set(otherId, ms);
    }
  });
  dmByPartner.forEach((latestIncomingMs, otherId) => {
    const lastReadMs = readMap.get(`__DM__::${otherId}`) || 0;
    if (!lastReadMs || lastReadMs < latestIncomingMs) {
      unreadThreads++;
    }
  });

  // 2. Joined community channels + private side-groups
  const parsedChannels = (channels || []).map(parseChannel).filter(Boolean);
  const visibleChannelKeys = new Set();
  const joinedIds = Array.isArray(user.joinedCommunities) ? user.joinedCommunities : [];

  joinedIds.forEach((communityId) => {
    if (!communityId || mutedSet.has(communityId)) return;
    const openChannels = parsedChannels.filter((ch) => ch.communityId === communityId && !ch.isPrivateGroup);
    if (openChannels.length === 0) {
      visibleChannelKeys.add(`${communityId}::general`);
    } else {
      openChannels.forEach((ch) => visibleChannelKeys.add(`${communityId}::${ch.id}`));
    }
  });

  parsedChannels.forEach((ch) => {
    if (!ch.isPrivateGroup) return;
    const memberIds = Array.isArray(ch.memberIds) ? ch.memberIds : [];
    if (memberIds.includes(user.id) && ch.communityId && ch.id) {
      visibleChannelKeys.add(`${ch.communityId}::${ch.id}`);
    }
  });

  if (visibleChannelKeys.size > 0 && Array.isArray(messages) && messages.length > 0) {
    const latestByChannel = new Map();
    messages.forEach((m) => {
      const sender = m.authorId || m.senderId;
      if (!sender || sender === user.id || isBlocked(sender)) return;
      const chId = m.channel || m.channelId;
      if (!m.communityId || !chId) return;
      const key = `${m.communityId}::${chId}`;
      if (!visibleChannelKeys.has(key)) return;
      const ms = new Date(m.createdAt || m.created_at || 0).getTime();
      if (ms > (latestByChannel.get(key) || 0)) {
        latestByChannel.set(key, ms);
      }
    });

    latestByChannel.forEach((latestIncomingMs, key) => {
      const lastReadMs = readMap.get(key) || 0;
      if (!lastReadMs || lastReadMs < latestIncomingMs) {
        unreadThreads++;
      }
    });
  }

  // 3. Event Q&A threads for events user leads, attends, or commented on
  const ledIds = Array.isArray(user.ledCommunities) ? user.ledCommunities : [];
  (events || []).forEach((ev) => {
    if (!ev?.id || ev.status === 'cancelled' || ev.status === 'proposed') return;
    const evComments = eventComments?.[ev.id] || [];
    if (evComments.length === 0) return;

    const rsvps = eventRsvps?.[ev.id] || [];
    const isGoing = rsvps.some(
      (r) => (r.userId === user.id || r.user_id === user.id) && r.status !== 'declined' && r.status !== 'cancelled'
    );
    const isHost =
      ledIds.includes(ev.communityId) ||
      (Array.isArray(ev.collabCommunityIds) && ev.collabCommunityIds.some((cid) => ledIds.includes(cid))) ||
      (Array.isArray(ev.cohostCommunityIds) && ev.cohostCommunityIds.some((cid) => ledIds.includes(cid))) ||
      (Array.isArray(ev.cohost_community_ids) && ev.cohost_community_ids.some((cid) => ledIds.includes(cid)));
    const hasCommented = evComments.some((c) => c.authorId === user.id || c.author_id === user.id);

    if (!isGoing && !isHost && !hasCommented) return;
    if (!isEventUpcoming(ev) && evComments.length === 0) return;

    const evLastReadMs = readMap.get(`event_qna::${ev.id}`) || 0;
    const hasUnreadComment = evComments.some((c) => {
      const author = c.authorId || c.author_id;
      if (!author || author === user.id || isBlocked(author)) return false;
      const ms = new Date(c.createdAt || c.created_at || 0).getTime();
      return !evLastReadMs || evLastReadMs < ms;
    });

    if (hasUnreadComment) unreadThreads++;
  });

  return unreadThreads;
}
