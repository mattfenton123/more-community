"use client";
import { useState, useMemo } from 'react';
import { Search, Users, Crown, MessageCircle, ChevronRight, Trophy, Flame } from 'lucide-react';
import { useRouter as useNavigate } from 'next/navigation';
import { useAppContext } from '../context/AppContext';
import { useChat } from '../context/ChatContext';
import { BadgeRow, useGamification, CommunityLeaderboard } from './Gamification';
import { Shield, CheckCircle } from 'lucide-react';
import { resolveUserAvatar } from '../lib/avatar';
import { useToast } from './Toast';

function MemberRow({ member, communityId, isCurrentUserLeader, onUpgradeClick }) {
  const navigate = useNavigate();
  const { users, eventRsvps, events } = useAppContext();
    const { messages } = useChat();
  const user = users.find(u => u.id === member.userId);
  if (!user) return null;

  const messageCount = messages.filter(m => m.authorId === member.userId && m.communityId === communityId).length;
  let eventsAttended = 0;
  events.filter(e => e.communityId === communityId).forEach(e => {
    if ((eventRsvps[e.id] || []).some(r => r.userId === member.userId && r.status === 'going')) eventsAttended++;
  });

  return (
    <div onClick={() => navigate.push(`/profile/${member.userId}`)} className="interactive-press"
      style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px', background: 'rgba(255,255,255,0.02)', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.04)', cursor: 'pointer', marginBottom: '6px' }}>
      <img src={resolveUserAvatar(user)} alt="" style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover' }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
          <span style={{ fontWeight: 600, color: 'var(--white)', fontSize: '0.85rem' }}>{user.name}</span>
          {member.role === 'Leader' && <Crown size={13} color="#f59e0b" />}
          {(member.role === 'Co-Leader' || member.role === 'co-founder') && <Shield size={13} color="var(--teal-400)" />}
        </div>
        <div style={{ display: 'flex', gap: '10px', fontSize: '0.7rem', color: 'var(--slate-500)' }}>
          <span>{messageCount} msgs</span>
          <span>{eventsAttended} events</span>
          {member.role === 'Leader' && <span style={{ color: '#f59e0b', fontWeight: 600 }}>Leader</span>}
          {(member.role === 'Co-Leader' || member.role === 'co-founder') && <span style={{ color: 'var(--teal-400)', fontWeight: 600 }}>Co-Leader</span>}
        </div>
      </div>
      
      {isCurrentUserLeader && member.role !== 'Leader' && member.role !== 'Co-Leader' && member.role !== 'co-founder' && (
        <button 
          onClick={(e) => { e.stopPropagation(); onUpgradeClick(member); }}
          className="btn interactive-press"
          style={{ background: 'rgba(235, 87, 56,0.1)', color: 'var(--teal-400)', border: '1px solid rgba(235, 87, 56,0.2)', padding: '6px 10px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 600 }}
        >
          Upgrade Role
        </button>
      )}
      
      {!isCurrentUserLeader && <ChevronRight size={14} color="var(--slate-600)" />}
      {isCurrentUserLeader && (member.role === 'Leader' || member.role === 'Co-Leader' || member.role === 'co-founder') && <ChevronRight size={14} color="var(--slate-600)" />}
    </div>
  );
}

export default function MemberDirectory({ communityId, onClose }) {
  const { communityMemberships, users, communities, user: currentUser, promoteMember, isUserBlocked } = useAppContext();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [view, setView] = useState('directory'); // 'directory' | 'leaderboard'
  const [upgradeMember, setUpgradeMember] = useState(null);

  const community = communities.find(c => c.id === communityId);
  const members = (communityMemberships[communityId] || []).filter((m) => m.role !== 'Pending');
  const isLeader = Boolean(
    currentUser?.isAdmin ||
    community?.leader_id === currentUser?.id ||
    currentUser?.ledCommunities?.includes(communityId)
  );
  const isViewerMember = Boolean(
    isLeader ||
    currentUser?.joinedCommunities?.includes(communityId) ||
    members.some((m) => m.userId === currentUser?.id)
  );

  const filteredMembers = useMemo(() => {
    let list = members.filter(m => {
      const u = users.find(u => u.id === m.userId);
      if (!u) return false;
      if (u.id === currentUser?.id) return true;
      if (!currentUser?.isAdmin && isUserBlocked?.(u.id)) return false;
      if (!isLeader && u.privacy_visibility === 'private') return false;
      if (!isViewerMember && u.privacy_visibility === 'members_only') return false;
      return true;
    });
    if (filter === 'leaders') list = list.filter(m => m.role === 'Leader' || m.role === 'Co-Leader');
    if (search) {
      list = list.filter(m => {
        const u = users.find(u => u.id === m.userId);
        return u?.name?.toLowerCase().includes(search.toLowerCase()) || u?.email?.toLowerCase().includes(search.toLowerCase());
      });
    }
    // Sort leaders first
    return list.sort((a, b) => (b.role === 'Leader' ? 1 : 0) - (a.role === 'Leader' ? 1 : 0));
  }, [members, filter, search, users, currentUser?.id, currentUser?.isAdmin, isLeader, isViewerMember, isUserBlocked]);

  return (
    <div style={{ padding: '16px', background: 'var(--slate-950)', minHeight: '300px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Users size={18} color="var(--teal-400)" />
          <h3 style={{ margin: 0, color: 'var(--white)', fontSize: '1rem', fontFamily: 'var(--font-heading)' }}>{view === 'directory' ? `Members (${members.length})` : 'Leaderboard'}</h3>
        </div>
        <button onClick={() => setView(view === 'directory' ? 'leaderboard' : 'directory')} className="interactive-press"
          style={{ background: view === 'leaderboard' ? 'rgba(255,255,255,0.1)' : 'rgba(245,158,11,0.1)', border: view === 'leaderboard' ? '1px solid rgba(255,255,255,0.2)' : '1px solid rgba(245,158,11,0.2)', borderRadius: '8px', padding: '5px 10px', color: view === 'leaderboard' ? 'white' : '#f59e0b', fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
          {view === 'directory' ? <><Trophy size={12} /> Leaderboard</> : <><Users size={12} /> Directory</>}
        </button>
      </div>

      {view === 'leaderboard' ? (
        <CommunityLeaderboard communityId={communityId} />
      ) : (
        <>

      {/* Search */}
      <div style={{ position: 'relative', marginBottom: '10px' }}>
        <Search size={14} color="var(--slate-500)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
        <input type="text" placeholder="Search members..." value={search} onChange={e => setSearch(e.target.value)}
          style={{ width: '100%', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '8px', padding: '10px 10px 10px 34px', color: 'var(--white)', fontSize: '0.85rem' }} />
      </div>

      {/* Filter */}
      <div style={{ display: 'flex', gap: '6px', marginBottom: '12px' }}>
        {[{ value: 'all', label: 'All' }, { value: 'leaders', label: '👑 Leaders' }].map(f => (
          <button key={f.value} onClick={() => setFilter(f.value)} className="interactive-press"
            style={{ padding: '5px 12px', borderRadius: '99px', border: 'none', fontSize: '0.7rem', fontWeight: 600,
              background: filter === f.value ? 'white' : 'rgba(255,255,255,0.05)',
              color: filter === f.value ? 'black' : 'var(--slate-400)' }}>
            {f.label}
          </button>
        ))}
      </div>

      {/* Member List */}
      <div>
        {filteredMembers.map(m => (
          <MemberRow 
            key={m.userId} 
            member={m} 
            communityId={communityId} 
            isCurrentUserLeader={isLeader}
            onUpgradeClick={(member) => setUpgradeMember(member)}
          />
        ))}
        {filteredMembers.length === 0 && <div style={{ textAlign: 'center', padding: '24px', color: 'var(--slate-500)', fontSize: '0.85rem' }}>No members found.</div>}
      </div>
      </>)}

      {/* Upgrade Modal */}
      {upgradeMember && (
        <div role="dialog" aria-modal="true" aria-labelledby="upgrade-role-title" className="modal-overlay" onClick={() => setUpgradeMember(null)} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(18, 18, 18, 0.72)', backdropFilter: 'blur(10px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface-card)', borderRadius: '24px', padding: '24px', width: '100%', maxWidth: '400px', border: '1px solid var(--hairline-border-strong)' }}>
            <h3 id="upgrade-role-title" style={{ fontSize: '1.3rem', color: 'var(--ink-primary)', margin: '0 0 16px 0', fontFamily: 'var(--font-heading)' }}>Upgrade Role</h3>
            <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', marginBottom: '24px', lineHeight: 1.5 }}>
              You are about to promote this member to a <strong>Co-Leader</strong>. They will be granted the following permissions:
            </p>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '32px' }}>
              {[
                'Edit the community profile (bio, pricing, links)',
                'Add and manage the Welcome Video',
                'Approve or reject Service Pitches',
                'Create and manage official community Events',
              ].map((perm, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'var(--surface-elevated)', padding: '12px', borderRadius: '12px', border: '1px solid var(--hairline-border)' }}>
                  <CheckCircle size={18} color="var(--brand-accent)" style={{ flexShrink: 0 }} />
                  <span style={{ color: 'var(--ink-primary)', fontSize: '0.85rem', lineHeight: 1.4 }}>{perm}</span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '12px' }}>
              <button type="button" onClick={() => setUpgradeMember(null)} className="btn interactive-press" style={{ flex: 1, padding: '14px', borderRadius: '12px', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', border: '1px solid var(--hairline-border-strong)', fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
              <button 
                type="button"
                onClick={async () => {
                  try {
                    if (promoteMember) {
                      await promoteMember(communityId, upgradeMember.userId, 'Co-Leader');
                    }
                    toast.success('Role Updated', 'Member has been promoted to Co-Leader.');
                    setUpgradeMember(null);
                  } catch (err) {
                    console.error("Failed to upgrade role:", err);
                    toast.error('Upgrade Failed', err?.message || 'Failed to upgrade role. Please try again.');
                  }
                }} 
                className="btn btn-primary interactive-press" 
                style={{ flex: 1, padding: '14px', borderRadius: '12px', fontWeight: 600, cursor: 'pointer' }}
              >
                Confirm Upgrade
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
