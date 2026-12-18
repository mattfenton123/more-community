"use client";
import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  MagnifyingGlass as Search,
  Eye,
  CrownSimple as Crown,
  Users,
  Storefront as Store,
  CalendarBlank as Calendar,
  Shield,
  ArrowRight,
  X,
} from '@phosphor-icons/react';
import BaseModal from '../ui/BaseModal';
import { useAppContext } from '../../context/AppContext';
import { resolveUserAvatar } from '../../lib/avatar';

export default function AdminSimulateUserModal({ isOpen, onClose, authEmailMap = {} }) {
  const router = useRouter();
  const {
    users = [],
    communities = [],
    communityMemberships = {},
    impersonatedUserId,
    setImpersonatedUserId,
    simulatedPersona,
    setSimulatedPersona,
    exitSimulator,
    isSimulating,
  } = useAppContext();

  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('leaders'); // 'leaders' | 'all' | 'members' | 'generic'

  const enrichedPeople = useMemo(() => {
    const commsByLeader = new Map();
    const addLed = (uid, comm) => {
      if (!uid || !comm) return;
      if (!commsByLeader.has(uid)) commsByLeader.set(uid, []);
      const arr = commsByLeader.get(uid);
      if (!arr.some((c) => c.id === comm.id)) arr.push(comm);
    };

    (communities || []).forEach((c) => {
      if (c.leader_id) addLed(c.leader_id, c);
      if (c.creator_id) addLed(c.creator_id, c);
      const mems = communityMemberships?.[c.id] || [];
      mems.forEach((m) => {
        if (m.role === 'Leader' || m.role === 'Co-Leader') {
          addLed(m.userId || m.user_id, c);
        }
      });
    });

    return (users || [])
      .map((u) => {
        const ledComms = commsByLeader.get(u.id) || [];
        const email = authEmailMap?.[u.id] || u.email || '';
        const isLeader = ledComms.length > 0;
        const joinedCount = Object.values(communityMemberships || {}).filter((mems) =>
          (mems || []).some((m) => (m.userId || m.user_id) === u.id)
        ).length;
        return {
          ...u,
          resolvedEmail: email,
          ledComms,
          isLeader,
          joinedCount,
        };
      })
      .sort((a, b) => {
        if (b.ledComms.length !== a.ledComms.length) return b.ledComms.length - a.ledComms.length;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
  }, [users, communities, communityMemberships, authEmailMap]);

  const leaderCount = useMemo(() => enrichedPeople.filter((p) => p.isLeader).length, [enrichedPeople]);
  const memberOnlyCount = useMemo(() => enrichedPeople.filter((p) => !p.isLeader).length, [enrichedPeople]);

  const filteredPeople = useMemo(() => {
    let list = enrichedPeople;
    if (roleFilter === 'leaders') list = list.filter((p) => p.isLeader);
    else if (roleFilter === 'members') list = list.filter((p) => !p.isLeader);

    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((p) => {
        const nameMatch = String(p.name || '').toLowerCase().includes(q);
        const emailMatch = String(p.resolvedEmail || '').toLowerCase().includes(q);
        const locMatch = String(p.location || '').toLowerCase().includes(q);
        const clubMatch = p.ledComms.some((c) => String(c.name || '').toLowerCase().includes(q));
        return nameMatch || emailMatch || locMatch || clubMatch;
      });
    }
    return list.slice(0, 40);
  }, [enrichedPeople, roleFilter, query]);

  const handleSimulatePerson = (person, targetPath) => {
    setSimulatedPersona('real');
    setImpersonatedUserId(person.id);
    onClose?.();
    router.push(targetPath);
  };

  const handleSimulateGeneric = (personaKey, targetPath) => {
    setImpersonatedUserId(null);
    setSimulatedPersona(personaKey);
    onClose?.();
    if (targetPath) router.push(targetPath);
  };

  if (!isOpen) return null;

  return (
    <BaseModal isOpen={isOpen} onClose={onClose} maxWidth="620px" title="👁 View App As Leader or User">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
            Search by person name, email, or club name (e.g. &ldquo;Ice Breakers&rdquo;) to experience More exactly as they do.
          </p>
          {isSimulating && (
            <button
              type="button"
              onClick={() => {
                exitSimulator();
                setSimulatedPersona('admin');
                onClose?.();
              }}
              className="btn btn-outline interactive-press"
              style={{ padding: '5px 10px', borderRadius: '8px', fontSize: '0.74rem', fontWeight: 700, color: '#f59e0b', borderColor: 'rgba(245, 158, 11, 0.45)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <X size={12} /> Exit Current Simulation
            </button>
          )}
        </div>

        {/* Search Input */}
        <div style={{ position: 'relative' }}>
          <Search
            size={16}
            color="var(--ink-muted)"
            style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search leader name, member name, email, or community..."
            autoFocus
            style={{
              width: '100%',
              padding: '10px 14px 10px 38px',
              borderRadius: '11px',
              border: '1.5px solid var(--brand-accent)',
              background: 'var(--surface-elevated)',
              color: 'var(--ink-primary)',
              fontSize: '0.88rem',
              boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Role Filter Pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {[
            { id: 'leaders', label: `Leaders (${leaderCount})` },
            { id: 'all', label: `All People (${enrichedPeople.length})` },
            { id: 'members', label: `Members (${memberOnlyCount})` },
            { id: 'generic', label: 'Generic Role Views' },
          ].map((tab) => {
            const active = roleFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                style={{
                  padding: '5px 11px',
                  borderRadius: '99px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: active ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                  background: active ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                  color: active ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {roleFilter === 'generic' ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '9px' }}>
            {[
              { key: 'leader', label: 'Generic Club Leader', desc: 'Open Leader Hub as a standard club organiser', path: '/dashboard', icon: Crown, color: '#d97706' },
              { key: 'member', label: 'Regular Member', desc: 'Browse Discover, Events & Home with no leader tools', path: '/app', icon: Users, color: '#16a34a' },
              { key: 'sponsor', label: 'Local Brand Sponsor', desc: 'Preview Partner Hub & community sponsorship tiers', path: '/partner', icon: Store, color: '#ea580c' },
              { key: 'partner', label: 'Experience Host', desc: 'Preview partner trip & activity host view', path: '/partner', icon: Calendar, color: '#0d9488' },
              { key: 'admin', label: 'Real Admin Account', desc: 'Return to full Platform Admin permissions', path: '/admin', icon: Shield, color: '#2563eb' },
            ].map((p) => {
              const Icon = p.icon;
              const isCurrent = !impersonatedUserId && simulatedPersona === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => {
                    if (p.key === 'admin') {
                      exitSimulator();
                      setSimulatedPersona('admin');
                      onClose?.();
                    } else {
                      handleSimulateGeneric(p.key, p.path);
                    }
                  }}
                  className="interactive-press"
                  style={{
                    padding: '13px',
                    borderRadius: '13px',
                    textAlign: 'left',
                    background: isCurrent ? `${p.color}18` : 'var(--surface-elevated)',
                    border: isCurrent ? `1.5px solid ${p.color}` : '1px solid var(--hairline-border)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 800, fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                    <Icon size={16} color={p.color} /> {p.label}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', lineHeight: 1.4 }}>{p.desc}</div>
                </button>
              );
            })}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', maxHeight: '380px', overflowY: 'auto', paddingRight: '2px' }}>
            {filteredPeople.length === 0 ? (
              <div style={{ padding: '24px 16px', textAlign: 'center', fontSize: '0.84rem', color: 'var(--ink-muted)', background: 'var(--surface-elevated)', borderRadius: '12px' }}>
                No leaders or users match &ldquo;{query}&rdquo;. Try another name, email, or community.
              </div>
            ) : (
              filteredPeople.map((person) => {
                const isSelected = impersonatedUserId === person.id;
                const firstLed = person.ledComms[0];
                const extraClubs = Math.max(0, person.ledComms.length - 1);
                return (
                  <div
                    key={person.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: '13px',
                      background: isSelected ? 'rgba(245, 158, 11, 0.12)' : 'var(--surface-elevated)',
                      border: isSelected ? '1.5px solid #f59e0b' : '1px solid var(--hairline-border)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                      <img
                        src={resolveUserAvatar(person, person.name)}
                        alt={person.name || 'User'}
                        style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
                            {person.name || 'Unnamed User'}
                          </span>
                          {person.isLeader ? (
                            <span style={{ fontSize: '0.66rem', fontWeight: 800, padding: '1px 7px', borderRadius: '99px', background: 'rgba(217, 119, 6, 0.16)', color: '#d97706' }}>
                              Leader
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '1px 7px', borderRadius: '99px', background: 'rgba(22, 163, 74, 0.14)', color: '#16a34a' }}>
                              Member
                            </span>
                          )}
                          {isSelected && (
                            <span style={{ fontSize: '0.65rem', fontWeight: 800, padding: '1px 6px', borderRadius: '99px', background: '#f59e0b', color: '#090d16' }}>
                              Active
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '1px' }}>
                          {firstLed
                            ? `Leads ${firstLed.name}${extraClubs > 0 ? ` (+${extraClubs} more)` : ''}`
                            : person.resolvedEmail || `${person.joinedCount} club${person.joinedCount === 1 ? '' : 's'} joined`}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                      {firstLed && (
                        <button
                          type="button"
                          onClick={() => handleSimulatePerson(person, `/dashboard?community=${encodeURIComponent(firstLed.id)}`)}
                          className="btn btn-primary interactive-press"
                          style={{ padding: '6px 10px', borderRadius: '8px', fontSize: '0.74rem', fontWeight: 800, color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <Crown size={12} /> Leader Hub
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSimulatePerson(person, '/app')}
                        className="btn btn-outline interactive-press"
                        style={{ padding: '6px 10px', borderRadius: '8px', fontSize: '0.74rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <Eye size={12} /> View App <ArrowRight size={11} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </BaseModal>
  );
}
