"use client";
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { CameraSlash, ChartBar as BarChart3, Check, CrownSimple as Crown, ChatText as MessageSquare, DotsThreeVertical as MoreVertical, MagnifyingGlass as Search, ShieldCheck, Trash as Trash2, Users, X } from '@phosphor-icons/react';
import { isEventPast } from '../../lib/calendar';
import { getProfilePath } from '../../lib/profileLinks';
import { resolveUserAvatar } from '../../lib/avatar';
import { hasCommunityModule, getUserWaiverStatus } from '../../lib/communityExtras';
import { getEngagementScore } from './DashboardShared';

const MemberCRM = dynamic(() => import('../MemberCRM'), { ssr: false });

export default function PeopleTab({
  community,
  user,
  users,
  memberList,
  pendingJoinRequests = [],
  onRespondJoinRequest,
  events,
  communityEvents,
  eventRsvps,
  communityMessages,
  peopleSubTab,
  setPeopleSubTab,
  setModalType,
  setSelectedProfileImage,
  handlePromote,
  handleDemote,
  handleRemove,
  onOpenBroadcast,
  onOpenWaivers,
  router,
}) {
  const [memberSearch, setMemberSearch] = useState('');
  const [openMemberMenuId, setOpenMemberMenuId] = useState(null);
  const waiverActive = hasCommunityModule(community, 'waiver');
  const waiverSignedCount = waiverActive
    ? memberList.filter((m) => getUserWaiverStatus(community, m.userId).current).length
    : 0;

  return (
    <div style={{ paddingBottom: '40px' }} onClick={() => openMemberMenuId && setOpenMemberMenuId(null)}>
      {/* Structured Tab Header */}
      <div style={{ padding: '4px 20px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.35rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
            People &amp; Co-Leaders
          </h2>
          <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '3px 9px', borderRadius: '99px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', color: 'var(--ink-secondary)' }}>
            {memberList.length} member{memberList.length === 1 ? '' : 's'}
          </span>
        </div>
        <p style={{ margin: '4px 0 0', fontFamily: 'var(--font-body)', fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
          Approve join requests, promote trusted volunteers to Co-Leader, and see who turns up most.
        </p>
      </div>
      {/* Sub-tab switcher */}
      <div style={{ padding: '0 20px', marginBottom: '20px' }}>
        <div style={{ display: 'inline-flex', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '12px', padding: '4px', gap: '3px' }}>
          {[
            { id: 'members', label: 'Members', icon: Users },
            { id: 'crm', label: 'Member Insights', icon: BarChart3 },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setPeopleSubTab(t.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 16px',
                borderRadius: '9px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.84rem',
                fontWeight: 700,
                transition: 'all 0.2s',
                background: peopleSubTab === t.id ? 'var(--brand-accent)' : 'transparent',
                color: peopleSubTab === t.id ? '#FFFFFF' : 'var(--ink-secondary)',
              }}
            >
              <t.icon size={15} /> {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Members sub-tab */}
      {peopleSubTab === 'members' && (
        <div style={{ padding: '0 20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {pendingJoinRequests.length > 0 && (
            <div
              style={{
                padding: '14px 16px',
                borderRadius: '14px',
                background: 'rgba(245, 158, 11, 0.1)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                marginBottom: '8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>🙋 Pending Join Requests ({pendingJoinRequests.length})</span>
                <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>Approve to unlock events &amp; chat</span>
              </div>
              {pendingJoinRequests.map((req) => {
                const reqUid = req.userId || req.user_id;
                const reqUser = (users || []).find((u) => u.id === reqUid) || {};
                const reqName = reqUser.name || 'Community Member';
                return (
                  <div
                    key={reqUid}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      flexWrap: 'wrap',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: 'var(--surface-card)',
                      border: '1px solid var(--hairline-border)',
                    }}
                  >
                    <div
                      onClick={() => reqUid && router.push(getProfilePath(reqUser.id ? reqUser : { id: reqUid }, users))}
                      style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', minWidth: 0, flex: 1 }}
                    >
                      <img
                        src={resolveUserAvatar(reqUser, reqName)}
                        alt={reqName}
                        style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--ink-primary)' }}>{reqName}</div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {reqUser.location || 'Requested to join'}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => onRespondJoinRequest?.(reqUid, true)}
                        className="btn btn-primary interactive-press"
                        style={{ padding: '6px 12px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 800, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <Check size={13} /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondJoinRequest?.(reqUid, false)}
                        className="btn btn-outline interactive-press"
                        style={{ padding: '6px 10px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 700, color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.35)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <X size={13} /> Decline
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '4px' }}>
            <div style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span><span style={{ color: 'var(--ink-primary)', fontWeight: 700 }}>{memberList.length}</span> members in {community.name}</span>
              {waiverActive && (
                <button
                  type="button"
                  onClick={() => onOpenWaivers?.()}
                  className="interactive-press"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '3px 9px',
                    borderRadius: '99px',
                    background: 'rgba(16, 185, 129, 0.12)',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    color: '#10b981',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <ShieldCheck size={12} /> {waiverSignedCount}/{memberList.length} Waivers Signed · Audit Log →
                </button>
              )}
            </div>
            <button
              onClick={() => setModalType('coleader')}
              className="btn btn-outline interactive-press"
              style={{ padding: '6px 12px', fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: '6px', borderRadius: '8px', color: '#7c3aed', borderColor: 'rgba(139,92,246,0.35)' }}
            >
              <Crown size={12} /> Promote Co-Leader
            </button>
          </div>

          {memberList.length > 0 && (
            <div style={{ position: 'relative', marginBottom: '4px' }}>
              <Search size={15} color="var(--ink-muted)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search members by name..."
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px 10px 36px',
                  borderRadius: '10px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.88rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          )}

          {memberList.map((membership) => {
            const memberUser = users.find((u) => u.id === membership.userId);
            if (!memberUser) return null;
            if (memberSearch.trim() && !(memberUser.name || '').toLowerCase().includes(memberSearch.trim().toLowerCase())) return null;
            const score = getEngagementScore(membership, events, eventRsvps, communityMessages, community.id);
            const memberMeetupCount = (communityEvents || []).filter((ev) =>
              (eventRsvps?.[ev.id] || []).some(
                (r) => r.userId === memberUser.id && (r.checkedIn || r.checked_in || (r.status === 'going' && isEventPast(ev)))
              )
            ).length;
            const isMemberLeader = membership.role === 'Leader' || membership.role === 'Co-Leader';
            const standingTier = isMemberLeader
              ? { label: '🧭 Community Pillar', color: '#a78bfa', bg: 'rgba(167,139,250,0.14)' }
              : memberMeetupCount >= 3
              ? { label: '🔥 Community Regular', color: '#f59e0b', bg: 'rgba(245,158,11,0.14)' }
              : memberMeetupCount >= 1
              ? { label: '🛡️ Verified Local', color: '#10b981', bg: 'rgba(16,185,129,0.14)' }
              : { label: '🌱 Newcomer', color: 'var(--ink-muted)', bg: 'var(--surface-elevated)' };

            return (
              <div
                key={memberUser.id}
                className="stagger-item"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', padding: '12px 14px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '12px' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <div style={{ position: 'relative', flexShrink: 0 }}>
                    <img
                      onClick={() =>
                        setSelectedProfileImage({
                          imageUrl: resolveUserAvatar(memberUser),
                          name: memberUser.name,
                          subtitle: `${membership.role || 'Member'} • ${community?.name || ''}`,
                        })
                      }
                      src={resolveUserAvatar(memberUser)}
                      alt={memberUser.name}
                      title="Click to view full photo"
                      style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        bottom: 0,
                        right: 0,
                        width: '12px',
                        height: '12px',
                        borderRadius: '50%',
                        background: memberMeetupCount >= 1 || isMemberLeader ? '#22c55e' : score >= 30 ? '#f59e0b' : '#6b7280',
                        border: '2px solid var(--surface-card)',
                      }}
                    />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      onClick={() => router.push(getProfilePath(memberUser, users))}
                      style={{ fontWeight: 700, color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', cursor: 'pointer', fontSize: '0.9rem' }}
                    >
                      <span>{memberUser.name}</span>
                      {membership.role === 'Leader' && (
                        <span style={{ fontSize: '0.65rem', background: 'var(--teal-500)', color: '#fff', padding: '2px 6px', borderRadius: '4px' }}>Leader</span>
                      )}
                      {membership.role === 'Co-Leader' && (
                        <span style={{ fontSize: '0.65rem', background: 'rgba(139,92,246,0.25)', color: '#a78bfa', padding: '2px 6px', borderRadius: '4px' }}>Co-Leader</span>
                      )}
                      <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: '99px', background: standingTier.bg, color: standingTier.color }}>
                        {standingTier.label}
                      </span>
                      {waiverActive && (() => {
                        const w = getUserWaiverStatus(community, memberUser.id);
                        return (
                          <>
                            <span
                              style={{
                                fontSize: '0.66rem',
                                fontWeight: 800,
                                padding: '2px 7px',
                                borderRadius: '99px',
                                background: w.current
                                  ? 'rgba(16, 185, 129, 0.14)'
                                  : w.needsResign
                                    ? 'rgba(245, 158, 11, 0.14)'
                                    : 'rgba(239, 68, 68, 0.12)',
                                color: w.current ? '#10b981' : w.needsResign ? '#d97706' : '#f87171',
                              }}
                            >
                              {w.current ? '✓ Waiver' : w.needsResign ? '⚠ Re-sign Waiver' : 'No Waiver'}
                            </span>
                            {w.signed && w.photoOptOut && (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px',
                                  fontSize: '0.66rem',
                                  fontWeight: 800,
                                  padding: '2px 7px',
                                  borderRadius: '99px',
                                  background: 'rgba(139, 92, 246, 0.14)',
                                  color: '#a78bfa',
                                }}
                              >
                                <CameraSlash size={10} /> No Photos
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px', flexWrap: 'wrap' }}>
                      <span>
                        <strong>{memberMeetupCount}</strong> meetup{memberMeetupCount === 1 ? '' : 's'} attended
                      </span>
                      <span>•</span>
                      <span style={{ color: score >= 60 ? '#22c55e' : score >= 30 ? '#f59e0b' : 'var(--ink-muted)', fontWeight: 600 }}>
                        {score}% activity
                      </span>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', position: 'relative' }}>
                  {memberUser.id !== user?.id && (
                    <button
                      type="button"
                      onClick={() => router.push(`/chat/dm/${memberUser.id}`)}
                      className="btn btn-outline interactive-press"
                      style={{ padding: '6px 11px', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '4px', borderRadius: '8px' }}
                    >
                      <MessageSquare size={12} /> Message
                    </button>
                  )}
                  {membership.role !== 'Leader' && (
                    <div style={{ position: 'relative' }}>
                      <button
                        type="button"
                        aria-label={`More actions for ${memberUser.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMemberMenuId(openMemberMenuId === memberUser.id ? null : memberUser.id);
                        }}
                        className="btn btn-outline interactive-press"
                        style={{ width: '30px', height: '30px', padding: 0, borderRadius: '8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                      >
                        <MoreVertical size={14} />
                      </button>
                      {openMemberMenuId === memberUser.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            position: 'absolute',
                            top: '36px',
                            right: 0,
                            zIndex: 30,
                            minWidth: '165px',
                            background: 'var(--surface-card)',
                            border: '1px solid var(--hairline-border-strong)',
                            borderRadius: '12px',
                            padding: '6px',
                            boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                          }}
                        >
                          {membership.role === 'Co-Leader' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMemberMenuId(null);
                                handleDemote(memberUser);
                              }}
                              style={{ width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: 'var(--ink-primary)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                            >
                              <Crown size={13} color="var(--ink-secondary)" /> Demote to Member
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMemberMenuId(null);
                                handlePromote(memberUser);
                              }}
                              style={{ width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: 'var(--ink-primary)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                            >
                              <Crown size={13} color="#a78bfa" /> Promote to Co-Leader
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMemberMenuId(null);
                              handleRemove(memberUser);
                            }}
                            style={{ width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'rgba(239, 68, 68, 0.08)', color: '#f87171', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                          >
                            <Trash2 size={13} /> Remove Member
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {memberList.length === 0 && (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--ink-muted)' }}>
              No members yet. Share your community link to grow!
            </div>
          )}
        </div>
      )}

      {/* Member Insights (CRM) sub-tab */}
      {peopleSubTab === 'crm' && (
        <div style={{ padding: '0 20px' }}>
          <MemberCRM communityId={community.id} onOpenBroadcast={onOpenBroadcast} />
        </div>
      )}
    </div>
  );
}
