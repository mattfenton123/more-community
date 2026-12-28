"use client";
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  MagnifyingGlass as Search,
  MapPin,
  PencilSimple as Edit3,
  Users,
  CircleNotch as Loader2,
} from '@phosphor-icons/react';
import BaseModal from './ui/BaseModal';
import { cleanLocationName } from '../lib/location';

/**
 * Dedicated, focused Co-Host picker modal triggered directly from an event card's
 * "🤝 Co-Host" button so leaders can immediately search, select, invite, or remove
 * partner communities without hunting through the full Edit Event form.
 */
export default function EventCoHostModal({
  isOpen,
  event,
  community,
  communities = [],
  user,
  onSave,
  onOpenFullEdit,
  onClose,
}) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const searchInputRef = useRef(null);

  const approvedSet = useMemo(
    () => new Set(Array.isArray(event?.collabCommunityIds) ? event.collabCommunityIds.filter(Boolean) : []),
    [event?.collabCommunityIds]
  );

  const pendingOutgoingSet = useMemo(() => {
    const raw = Array.isArray(event?.pendingCollabCommunityIds) ? event.pendingCollabCommunityIds : [];
    return new Set(raw.filter((entry) => typeof entry === 'string' && entry && !entry.startsWith('req:')));
  }, [event?.pendingCollabCommunityIds]);

  const initialCombinedIds = useMemo(() => {
    return Array.from(new Set([...approvedSet, ...pendingOutgoingSet])).filter(
      (cid) => cid && cid !== community?.id
    );
  }, [approvedSet, pendingOutgoingSet, community?.id]);

  const userLedSet = useMemo(
    () => new Set(Array.isArray(user?.ledCommunities) ? user.ledCommunities : []),
    [user?.ledCommunities]
  );

  useEffect(() => {
    if (!isOpen || !event) return;
    setSelectedIds(initialCombinedIds);
    setSearch('');
    setErrorMsg('');
    setIsSaving(false);
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 80);
    return () => clearTimeout(timer);
  }, [isOpen, event?.id, initialCombinedIds]);

  const partnerClubs = useMemo(() => {
    const others = (communities || []).filter((c) => c && c.id && c.id !== community?.id && !c.is_banned);
    return [...others].sort((a, b) => {
      const aSelected = approvedSet.has(a.id) || pendingOutgoingSet.has(a.id) ? 0 : 1;
      const bSelected = approvedSet.has(b.id) || pendingOutgoingSet.has(b.id) ? 0 : 1;
      if (aSelected !== bSelected) return aSelected - bSelected;
      const aLed = userLedSet.has(a.id) ? 0 : 1;
      const bLed = userLedSet.has(b.id) ? 0 : 1;
      if (aLed !== bLed) return aLed - bLed;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [communities, community?.id, approvedSet, pendingOutgoingSet, userLedSet]);

  const filteredClubs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return partnerClubs;
    return partnerClubs.filter((p) => {
      const name = (p.name || '').toLowerCase();
      const loc = cleanLocationName(p.location_name || p.location || '').toLowerCase();
      const cat = (p.category || '').toLowerCase();
      return name.includes(q) || loc.includes(q) || cat.includes(q);
    });
  }, [partnerClubs, search]);

  const selectedClubs = useMemo(
    () => partnerClubs.filter((p) => selectedIds.includes(p.id)),
    [partnerClubs, selectedIds]
  );

  const hasChanges = useMemo(() => {
    if (selectedIds.length !== initialCombinedIds.length) return true;
    const initSet = new Set(initialCombinedIds);
    return selectedIds.some((id) => !initSet.has(id));
  }, [selectedIds, initialCombinedIds]);

  const toggleClub = (clubId) => {
    setErrorMsg('');
    setSelectedIds((prev) =>
      prev.includes(clubId) ? prev.filter((id) => id !== clubId) : [...prev, clubId]
    );
  };

  const handleConfirmSave = async () => {
    if (!event?.id || typeof onSave !== 'function' || isSaving) return;
    setIsSaving(true);
    setErrorMsg('');
    try {
      await onSave(event, selectedIds);
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message || 'Could not update co-hosts. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || !event) return null;

  const formattedDate = event.date
    ? (() => {
        const d = new Date(`${event.date}T00:00:00`);
        return Number.isNaN(d.getTime())
          ? event.date
          : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
      })()
    : '';

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      preventClose={isSaving}
      dirtyGuard={hasChanges && !isSaving}
      dirtyMessage="You have unsaved co-host changes. Discard them?"
      title="Co-Host Event"
      subtitle={`${event.title || 'Event'}${formattedDate ? ` · ${formattedDate}` : ''}`}
      icon={<span style={{ fontSize: '1.1rem', lineHeight: 1 }}>🤝</span>}
      footer={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
            width: '100%',
          }}
        >
          {typeof onOpenFullEdit === 'function' ? (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                const target = event;
                onClose?.();
                onOpenFullEdit(target);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                padding: '6px 4px',
                color: 'var(--ink-muted)',
                fontSize: '0.78rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                cursor: 'pointer',
              }}
            >
              <Edit3 size={13} /> Edit full event
            </button>
          ) : (
            <span />
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="btn btn-outline interactive-press"
              style={{ padding: '9px 14px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 700 }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving || !hasChanges}
              onClick={handleConfirmSave}
              className="btn btn-primary interactive-press"
              style={{
                padding: '9px 18px',
                borderRadius: '10px',
                fontSize: '0.84rem',
                fontWeight: 800,
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                opacity: isSaving || !hasChanges ? 0.55 : 1,
                cursor: isSaving || !hasChanges ? 'not-allowed' : 'pointer',
              }}
            >
              {isSaving ? (
                <>
                  <Loader2 size={14} className="spin" /> Saving...
                </>
              ) : selectedIds.length === 0 && initialCombinedIds.length > 0 ? (
                'Remove Co-Hosts'
              ) : (
                `Save Co-Hosts${selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}`
              )}
            </button>
          </div>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
          Select partner communities to share this event on <strong>both calendars</strong> with one combined RSVP list, shared discussion, and joint host branding. Clubs you also lead link immediately; other clubs receive a quick <strong>Accept / Decline invite</strong>.
        </p>

        {errorMsg && (
          <div
            role="alert"
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#ef4444',
              fontSize: '0.8rem',
              fontWeight: 600,
            }}
          >
            {errorMsg}
          </div>
        )}

        {partnerClubs.length === 0 ? (
          <div
            style={{
              padding: '28px 18px',
              borderRadius: '14px',
              background: 'var(--surface-elevated)',
              border: '1px dashed var(--hairline-border-strong)',
              textAlign: 'center',
              color: 'var(--ink-secondary)',
              fontSize: '0.84rem',
              lineHeight: 1.5,
            }}
          >
            No other communities are available to co-host with right now. Once another club is listed on More Community, you can select them here.
          </div>
        ) : (
          <>
            {/* Search Filter */}
            <div style={{ position: 'relative' }}>
              <Search
                size={15}
                color="var(--ink-muted)"
                style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
              />
              <input
                ref={searchInputRef}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${partnerClubs.length} communities by name, town, or activity...`}
                aria-label="Search partner communities"
                style={{
                  width: '100%',
                  padding: '10px 12px 10px 36px',
                  borderRadius: '11px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.86rem',
                  fontFamily: 'inherit',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Selectable Partner Community List */}
            <div
              role="group"
              aria-label="Partner communities"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                maxHeight: '320px',
                overflowY: 'auto',
                paddingRight: '2px',
              }}
            >
              {filteredClubs.length === 0 ? (
                <div
                  style={{
                    padding: '20px',
                    textAlign: 'center',
                    color: 'var(--ink-muted)',
                    fontSize: '0.82rem',
                    background: 'var(--surface-elevated)',
                    borderRadius: '12px',
                    border: '1px solid var(--hairline-border)',
                  }}
                >
                  No communities matching &ldquo;{search}&rdquo;.
                </div>
              ) : (
                filteredClubs.map((partner) => {
                  const isSelected = selectedIds.includes(partner.id);
                  const isApproved = approvedSet.has(partner.id);
                  const isPending = pendingOutgoingSet.has(partner.id);
                  const isAutoApproved = Boolean(user?.isAdmin || userLedSet.has(partner.id));
                  const locText = cleanLocationName(partner.location_name || partner.location || '');

                  let statusText = isAutoApproved ? 'Instant link' : 'Sends invite';
                  let statusBg = 'var(--surface-card)';
                  let statusColor = 'var(--ink-muted)';
                  let statusBorder = 'var(--hairline-border)';

                  if (isSelected) {
                    if (isApproved) {
                      statusText = '✓ Co-Hosting';
                      statusBg = 'rgba(16, 185, 129, 0.14)';
                      statusColor = '#10b981';
                      statusBorder = 'rgba(16, 185, 129, 0.35)';
                    } else if (isPending) {
                      statusText = '⏳ Invite pending';
                      statusBg = 'rgba(245, 158, 11, 0.14)';
                      statusColor = '#d97706';
                      statusBorder = 'rgba(245, 158, 11, 0.4)';
                    } else if (isAutoApproved) {
                      statusText = '✓ Instant link';
                      statusBg = 'var(--brand-accent-soft)';
                      statusColor = 'var(--brand-accent)';
                      statusBorder = 'rgba(235, 87, 56, 0.35)';
                    } else {
                      statusText = '✓ Will invite';
                      statusBg = 'var(--brand-accent-soft)';
                      statusColor = 'var(--brand-accent)';
                      statusBorder = 'rgba(235, 87, 56, 0.35)';
                    }
                  }

                  return (
                    <button
                      key={partner.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => toggleClub(partner.id)}
                      className="interactive-press"
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        padding: '10px 12px',
                        borderRadius: '12px',
                        textAlign: 'left',
                        cursor: 'pointer',
                        background: isSelected ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                        border: isSelected
                          ? '1.5px solid var(--brand-accent)'
                          : '1px solid var(--hairline-border)',
                        transition: 'border-color 0.15s ease, background 0.15s ease',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                        {partner.image ? (
                          <img
                            src={partner.image}
                            alt=""
                            style={{
                              width: '34px',
                              height: '34px',
                              borderRadius: '10px',
                              objectFit: 'cover',
                              flexShrink: 0,
                              border: '1px solid var(--hairline-border)',
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: '34px',
                              height: '34px',
                              borderRadius: '10px',
                              background: 'var(--surface-card)',
                              border: '1px solid var(--hairline-border)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                              color: 'var(--ink-muted)',
                            }}
                          >
                            <Users size={16} />
                          </div>
                        )}
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: '0.86rem',
                              fontWeight: 700,
                              color: 'var(--ink-primary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {partner.name}
                          </div>
                          {(locText || partner.category) && (
                            <div
                              style={{
                                fontSize: '0.72rem',
                                color: 'var(--ink-muted)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                marginTop: '1px',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {locText && (
                                <>
                                  <MapPin size={11} style={{ flexShrink: 0 }} />
                                  <span>{locText}</span>
                                </>
                              )}
                              {locText && partner.category && <span>·</span>}
                              {partner.category && <span>{partner.category}</span>}
                            </div>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: '99px',
                            background: statusBg,
                            color: statusColor,
                            border: `1px solid ${statusBorder}`,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {statusText}
                        </span>
                        <span
                          aria-hidden="true"
                          style={{
                            width: '20px',
                            height: '20px',
                            borderRadius: '6px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: isSelected ? 'var(--brand-accent)' : 'transparent',
                            border: isSelected
                              ? '1.5px solid var(--brand-accent)'
                              : '1.5px solid var(--hairline-border-strong)',
                            color: '#FFFFFF',
                            flexShrink: 0,
                          }}
                        >
                          {isSelected && <Check size={12} strokeWidth={3} />}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Live Preview of Joint Branding */}
            {selectedClubs.length > 0 && (
              <div
                style={{
                  padding: '10px 13px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid rgba(235, 87, 56, 0.3)',
                  fontSize: '0.78rem',
                  color: 'var(--ink-secondary)',
                  lineHeight: 1.45,
                }}
              >
                <strong style={{ color: 'var(--ink-primary)' }}>How it will appear:</strong>{' '}
                Hosted by <strong>{community?.name}</strong> 🤝 Co-hosted with{' '}
                <strong style={{ color: 'var(--brand-accent)' }}>
                  {selectedClubs.map((c) => c.name).join(' & ')}
                </strong>
              </div>
            )}
          </>
        )}
      </div>
    </BaseModal>
  );
}
