// Helpers for Community visibility (public / private / invite-only) and Multi-Town Chapter governance

export function isCommunityPendingChapter(community) {
  return community?.chapter_status === 'pending_approval';
}

export function isCommunityDeclinedChapter(community) {
  return community?.chapter_status === 'declined';
}

export function getCommunityVisibility(community) {
  if (!community) return 'public';
  const raw = String(community.visibility || '').toLowerCase().trim();
  if (raw === 'invite-only' || raw === 'invite_only') return 'invite-only';
  if (raw === 'private' || community.is_private === true || community.isPrivate === true) return 'private';
  return 'public';
}

export function isCommunityInviteOnly(community) {
  return getCommunityVisibility(community) === 'invite-only';
}

export function isCommunityPrivate(community) {
  return getCommunityVisibility(community) === 'private';
}

/**
 * Controls whether a community appears in Discover & public search directories.
 * - public: listed
 * - private: listed (so people can find it and tap "Request to Join", while content stays locked)
 * - invite-only: hidden from all public directories & search
 */
export function isCommunityPubliclyListed(community) {
  if (!community) return false;
  if (community.is_banned) return false;
  if (community.chapter_status === 'pending_approval') return false;
  if (community.chapter_status === 'declined') return false;
  if (isCommunityInviteOnly(community)) return false;
  return true;
}

/**
 * Controls whether a community's events appear on the public /events page to non-members.
 * Events of private & invite-only communities are hidden from non-members.
 */
export function isCommunityEventsPubliclyListed(community) {
  if (!isCommunityPubliclyListed(community)) return false;
  return getCommunityVisibility(community) === 'public';
}

/**
 * Whether a viewer can see a community's inner content (events, feed, photos, members, chat).
 */
export function canViewCommunityContent(community, user, { isMember = false, validInvite = false } = {}) {
  if (!community) return false;
  const vis = getCommunityVisibility(community);
  if (vis === 'public') return true;
  if (isMember) return true;
  if (user?.isAdmin) return true;
  if (user?.id && (community.leader_id === user.id || community.creator_id === user.id || user.ledCommunities?.includes(community.id))) {
    return true;
  }
  if (vis === 'invite-only' && validInvite) return true;
  return false;
}

export function getRootCommunityId(community) {
  if (!community) return null;
  return community.parent_community_id || community.id;
}

export function canViewPendingChapter(community, user, communities = []) {
  if (!community || !user?.id) return false;
  if (user.isAdmin) return true;
  if (community.leader_id === user.id) return true;
  if (community.parent_community_id) {
    const parent = communities.find(c => c.id === community.parent_community_id);
    if (parent && parent.leader_id === user.id) return true;
  }
  return false;
}

export function isFoundingLeaderOfChapter(community, user, communities = []) {
  if (!community?.parent_community_id || !user?.id) return false;
  if (user.isAdmin) return true;
  const parent = communities.find(c => c.id === community.parent_community_id);
  return Boolean(parent && parent.leader_id === user.id);
}
