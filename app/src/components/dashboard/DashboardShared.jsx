"use client";
import { useState, useRef, useMemo, useEffect } from 'react';
import { CaretDown as ChevronDown, MagnifyingGlass as Search, X, Check, Plus } from '@phosphor-icons/react';
import { cleanLocationName } from '../../lib/location';

export const StatCard = ({ value, label, color, icon: Icon, accent }) => (
  <div className="glass-panel stagger-item interactive-hover" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '4px', ...(accent ? { border: `1px solid ${accent}30`, background: `linear-gradient(135deg, ${accent}10 0%, ${accent}02 100%)` } : {}) }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ fontSize: '1.8rem', fontFamily: 'var(--font-heading)', fontWeight: 700, color: color || 'var(--ink-primary)' }}>{value}</div>
      {Icon && <Icon size={18} color={color || 'var(--ink-muted)'} />}
    </div>
    <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em' }}>{label}</div>
  </div>
);

export function parseDateParts(dateStr) {
  if (!dateStr) return { day: ' - ', month: '' };
  if (dateStr.includes('-')) {
    const d = new Date(dateStr + 'T00:00:00');
    if (!isNaN(d)) return { day: d.getDate().toString(), month: d.toLocaleDateString('en-GB', { month: 'short' }) };
  }
  const parts = dateStr.split(' ');
  if (parts.length >= 3) return { day: parts[1], month: parts[2] };
  if (parts.length === 2) return { day: parts[0], month: parts[1] };
  return { day: dateStr, month: '' };
}

export function formatDisplayDate(dateStr) {
  if (!dateStr) return '';
  if (dateStr.includes('-')) {
    const d = new Date(dateStr + 'T00:00:00');
    if (!isNaN(d)) return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  return dateStr;
}

export function daysUntil(dateStr) {
  if (!dateStr) return null;
  const d = dateStr.includes('-') ? new Date(dateStr + 'T00:00:00') : null;
  if (!d || isNaN(d)) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const diff = Math.ceil((d - now) / (1000 * 60 * 60 * 24));
  return diff >= 0 ? diff : null;
}

export function getEngagementScore(member, events, eventRsvps, messages, communityId) {
  let score = 0;
  const communityEvents = events.filter(e => e.communityId === communityId);
  communityEvents.forEach(event => {
    if ((eventRsvps[event.id] || []).some(r => r.userId === member.userId)) score += 20;
  });
  const memberMessages = messages.filter(m => m.authorId === member.userId && m.communityId === communityId);
  score += Math.min(memberMessages.length * 5, 40);
  score += 10;
  return Math.min(score, 100);
}

export function CommunitySwitcher({ currentCommunity, communities, activeId, onSelect, onCreateNew, isMobile = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const filtered = useMemo(() => {
    if (!query.trim()) return communities;
    const q = query.toLowerCase().trim();
    return communities.filter(c =>
      c.name?.toLowerCase().includes(q) ||
      c.location_name?.toLowerCase().includes(q) ||
      c.town?.toLowerCase().includes(q) ||
      c.id?.toLowerCase().includes(q)
    );
  }, [communities, query]);

  if (!currentCommunity) return null;
  if (!communities || communities.length <= 1) {
    return isMobile ? (
      <span style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>{currentCommunity.name}</span>
    ) : (
      <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.2rem', color: 'var(--ink-primary)', margin: '0 0 4px' }}>
        {currentCommunity.name}
      </h2>
    );
  }

  return (
    <div ref={dropdownRef} style={{ position: 'relative', width: isMobile ? 'auto' : '100%', maxWidth: isMobile ? '230px' : '100%', marginBottom: isMobile ? '0' : '4px' }}>
      <button
        type="button"
        onClick={() => {
          setIsOpen(!isOpen);
          setQuery('');
        }}
        className="interactive-press"
        style={{
          width: '100%',
          background: 'var(--surface-card)',
          color: 'var(--ink-primary)',
          border: isOpen ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
          padding: isMobile ? '6px 10px' : '8px 12px',
          borderRadius: '8px',
          fontSize: isMobile ? '0.85rem' : '0.95rem',
          fontFamily: 'var(--font-heading)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          cursor: 'pointer',
          textAlign: 'left',
          boxShadow: isOpen ? '0 0 0 2px var(--brand-accent-soft)' : 'none',
          transition: 'all 0.15s ease'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          {currentCommunity.cover_image || currentCommunity.image ? (
            <img
              src={currentCommunity.cover_image || currentCommunity.image}
              alt=""
              style={{ width: isMobile ? '18px' : '22px', height: isMobile ? '18px' : '22px', borderRadius: '4px', objectFit: 'cover', flexShrink: 0 }}
            />
          ) : (
            <div style={{ width: isMobile ? '18px' : '22px', height: isMobile ? '18px' : '22px', borderRadius: '4px', background: 'var(--brand-accent)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 700, flexShrink: 0 }}>
              {currentCommunity.name?.charAt(0) || 'C'}
            </div>
          )}
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 600 }}>
            {currentCommunity.name}
          </span>
        </div>
        <ChevronDown size={14} color="var(--ink-muted)" style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} />
      </button>

      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            width: isMobile ? '280px' : '100%',
            minWidth: '240px',
            maxWidth: '340px',
            background: 'var(--surface-card)',
            color: 'var(--ink-primary)',
            border: '1px solid var(--hairline-border-strong)',
            borderRadius: '12px',
            boxShadow: '0 12px 32px rgba(0,0,0,0.28)',
            zIndex: 1000,
            overflow: 'hidden',
            backdropFilter: 'blur(16px)'
          }}
        >
          <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--hairline-border)', background: 'var(--surface-elevated)' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={14} color="var(--ink-muted)" style={{ position: 'absolute', left: '10px' }} />
              <input
                type="text"
                autoFocus
                placeholder="Search communities..."
                value={query}
                onChange={e => setQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '7px 26px 7px 30px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  borderRadius: '8px',
                  color: 'var(--ink-primary)',
                  fontSize: '0.82rem',
                  outline: 'none'
                }}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  style={{ position: 'absolute', right: '8px', background: 'none', border: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: 0 }}
                >
                  <X size={13} />
                </button>
              )}
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--ink-muted)', marginTop: '4px', paddingLeft: '2px' }}>
              {filtered.length} {filtered.length === 1 ? 'community' : 'communities'} found
            </div>
          </div>

          <div style={{ maxHeight: '240px', overflowY: 'auto', padding: '4px' }}>
            {filtered.length === 0 ? (
              <div style={{ padding: '16px', textAlign: 'center', fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                No communities matching &quot;{query}&quot;
              </div>
            ) : (
              filtered.map(c => {
                const isSelected = c.id === activeId || c.id === currentCommunity.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onSelect(c.id);
                      setIsOpen(false);
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      background: isSelected ? 'var(--brand-accent-soft)' : 'transparent',
                      border: isSelected ? '1px solid var(--brand-accent)' : '1px solid transparent',
                      color: isSelected ? 'var(--brand-accent)' : 'var(--ink-primary)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      marginBottom: '2px',
                      transition: 'background 0.15s'
                    }}
                    onMouseEnter={e => !isSelected && (e.currentTarget.style.background = 'var(--surface-elevated)')}
                    onMouseLeave={e => !isSelected && (e.currentTarget.style.background = 'transparent')}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                      {c.cover_image || c.image ? (
                        <img src={c.cover_image || c.image} alt="" style={{ width: '24px', height: '24px', borderRadius: '6px', objectFit: 'cover', flexShrink: 0 }} />
                      ) : (
                        <div style={{ width: '24px', height: '24px', borderRadius: '6px', background: 'var(--surface-elevated)', color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 700, flexShrink: 0 }}>
                          {c.name?.charAt(0) || 'C'}
                        </div>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.84rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {c.name}
                        </div>
                        {cleanLocationName(c.location_name) && (
                          <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {cleanLocationName(c.location_name)}
                          </div>
                        )}
                      </div>
                    </div>
                    {isSelected && <Check size={15} color="var(--brand-accent)" style={{ flexShrink: 0, marginLeft: '6px' }} />}
                  </button>
                );
              })
            )}
          </div>

          {onCreateNew && (
            <div style={{ padding: '6px 8px', borderTop: '1px solid var(--hairline-border)', background: 'var(--surface-elevated)' }}>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onCreateNew();
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '7px',
                  borderRadius: '6px',
                  background: 'var(--brand-accent-soft)',
                  border: '1px dashed var(--brand-accent)',
                  color: 'var(--brand-accent)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <Plus size={13} /> Start Another Community
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
