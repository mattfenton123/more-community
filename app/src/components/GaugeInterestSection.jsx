"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Flame, Sparkle as Sparkles, Check, ShareNetwork as Share2, RocketLaunch as Rocket, MapPin, CalendarBlank as Calendar, Plus, ArrowRight, Trash as Trash2 } from '@phosphor-icons/react';
import { supabase } from '../lib/supabaseClient';
import { useAppContext } from '../context/AppContext';
import { useToast } from './Toast';
import { resolveUserAvatar } from '../lib/avatar';
import { SITE_ORIGIN } from '../lib/eventLinks';
import PitchIdeaModal, { CATEGORY_COVER_DEFAULTS, INSPIRATION_CATEGORIES } from './PitchIdeaModal';
import InfoExplainer from './InfoExplainer';
import MoreIcon, { MoreBadgeIcon } from './ui/MoreIcon';

export default function GaugeInterestSection({ selectedTown = 'All', compact = false }) {
  const router = useRouter();
  const { user, theme, areaFilter } = useAppContext();
  const { toast } = useToast();
  const isLight = theme === 'light';

  const [pitches, setPitches] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [togglingId, setTogglingId] = useState(null);
  const [archivingId, setArchivingId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);

  const handleArchivePitch = async (pitch) => {
    if (!pitch?.id) return;
    if (typeof window !== 'undefined' && !window.confirm(`Remove the idea "${pitch.title}"?`)) return;
    setArchivingId(pitch.id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/pitches', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ pitchId: pitch.id, action: 'archive' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not remove idea');
      setPitches((prev) => prev.filter((p) => p.id !== pitch.id));
      toast.success('Idea Removed', `"${pitch.title}" has been archived.`);
    } catch (err) {
      toast.error('Remove Failed', err?.message || 'Please try again.');
    } finally {
      setArchivingId(null);
    }
  };
  const [selectedCategoryDraft, setSelectedCategoryDraft] = useState(null);

  const loadPitches = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const qs = selectedTown && selectedTown !== 'All' ? `?town=${encodeURIComponent(selectedTown)}` : '';
      const res = await fetch(`/api/pitches${qs}`, {
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
      });
      if (!res.ok) return;
      const data = await res.json();
      setPitches(Array.isArray(data.pitches) ? data.pitches : []);
    } catch {
      // Quiet fallback so /discover never blocks
    } finally {
      setIsLoading(false);
    }
  }, [selectedTown]);

  useEffect(() => {
    loadPitches();
  }, [loadPitches, user?.id]);

  const handleOpenPitchModal = (categoryName = null) => {
    if (!user?.id) {
      toast.info('Sign in to suggest an idea', 'Create a free account in seconds to see who else nearby would love to join.');
      router.push('/login?redirect=/discover');
      return;
    }
    setSelectedCategoryDraft(categoryName);
    setModalOpen(true);
  };

  const handleToggleBack = async (pitch) => {
    if (!user?.id) {
      toast.info('Sign in to tap "I’m In!"', 'Let the host know you want this meetup to happen.');
      router.push('/login?redirect=/discover');
      return;
    }
    if (togglingId) return;
    setTogglingId(pitch.id);

    // Optimistic update for snappy tactile feel
    const wasBacked = pitch.isBacked;
    setPitches((prev) =>
      prev.map((p) => {
        if (p.id !== pitch.id) return p;
        const nextCount = Math.max(1, p.backerCount + (wasBacked ? -1 : 1));
        const nextPercent = Math.min(100, Math.round((nextCount / p.minPeople) * 100));
        return {
          ...p,
          isBacked: !wasBacked,
          backerCount: nextCount,
          spotsNeeded: Math.max(0, p.minPeople - nextCount),
          percentFilled: nextPercent,
          status: nextCount >= p.minPeople ? 'unlocked' : p.status,
        };
      })
    );

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/pitches', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ action: 'toggle_back', pitchId: pitch.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.info('Heads up', data.error || 'Could not update interest.');
        await loadPitches();
        return;
      }

      if (data.justUnlocked) {
        toast.success(
          `🎉 You unlocked "${pitch.title}"!`,
          `It just hit ${data.backerCount}/${pitch.minPeople} people — everyone has been notified to lock in date #1!`
        );
      } else if (data.backed) {
        toast.success(
          `You’re in for ${pitch.title}! 🙋`,
          data.spotsNeeded > 0
            ? `Just ${data.spotsNeeded} more ${data.spotsNeeded === 1 ? 'person' : 'people'} needed to run meetup #1.`
            : 'Enough people are in — the host is locking in date #1!'
        );
      } else {
        toast.info('Removed from your list', 'You can tap I’m In again anytime.');
      }
      await loadPitches();
    } catch {
      await loadPitches();
    } finally {
      setTogglingId(null);
    }
  };

  const handleSharePitch = (pitch) => {
    const shareText = `Thinking of joining "${pitch.title}" in ${pitch.town}! We need ${
      pitch.spotsNeeded > 0 ? `just ${pitch.spotsNeeded} more` : 'a few more'
    } people to tap "I’m In!" so meetup #1 happens 👉 ${SITE_ORIGIN}/discover#ideas`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer');
  };

  const handleLaunchPitch = (pitch) => {
    const params = new URLSearchParams({
      fromPitch: pitch.id,
      name: pitch.title,
      desc: pitch.description,
      town: pitch.town,
      category: pitch.category,
    });
    router.push(`/create-community?${params.toString()}`);
  };

  return (
    <section
      id="ideas"
      aria-label="Local community ideas gathering interest"
      style={{
        marginTop: compact ? '12px' : '24px',
        marginBottom: '26px',
        padding: '22px 20px',
        borderRadius: '22px',
        background: isLight
          ? 'linear-gradient(145deg, #FFFBF7 0%, #FFF4EB 55%, #F0FDF9 100%)'
          : 'linear-gradient(145deg, rgba(235, 87, 56, 0.09) 0%, rgba(15, 23, 42, 0.92) 55%, rgba(16, 185, 129, 0.08) 100%)',
        border: isLight
          ? '1.5px solid rgba(235, 87, 56, 0.22)'
          : '1.5px solid rgba(235, 87, 56, 0.28)',
        boxShadow: isLight
          ? '0 10px 30px rgba(235, 87, 56, 0.07)'
          : '0 14px 38px rgba(0, 0, 0, 0.35)',
      }}
    >
      {/* Editorial Section Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '14px',
          flexWrap: 'wrap',
          marginBottom: '18px',
        }}
      >
        <div style={{ maxWidth: '560px' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '999px',
              background: 'rgba(235, 87, 56, 0.14)',
              color: '#EB5738',
              fontSize: '0.68rem',
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              marginBottom: '7px',
            }}
          >
            <Sparkles size={12} /> Start Something New
          </div>
          <h2
            style={{
              margin: 0,
              fontFamily: 'var(--font-heading)',
              fontSize: 'clamp(1.2rem, 2.4vw, 1.5rem)',
              fontWeight: 800,
              color: 'var(--ink-primary)',
              lineHeight: 1.2,
              letterSpacing: '-0.02em',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <span>Local Ideas Gathering Momentum</span>
            <InfoExplainer explainerKey="member_ideas" size={15} />
          </h2>
          <p style={{ margin: '5px 0 0', fontSize: '0.86rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
            Got a meetup idea? See who&rsquo;s in before you plan a thing &mdash; tap <strong>&ldquo;I&rsquo;m In!&rdquo;</strong> to unlock Meetup #1.
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleOpenPitchModal(null)}
          className="interactive-press"
          style={{
            minHeight: '44px',
            padding: '0 18px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #EB5738, #f59e0b)',
            border: 'none',
            color: '#FFFFFF',
            fontWeight: 800,
            fontSize: '0.85rem',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            boxShadow: '0 8px 20px rgba(235, 87, 56, 0.28)',
            flexShrink: 0,
          }}
        >
          <Plus size={16} /> Suggest an Idea
        </button>
      </div>

      {/* Cards Grid or Editorial Starter Invitation */}
      {isLoading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(290px, 100%), 1fr))', gap: '14px' }}>
          {[0, 1].map((n) => (
            <div
              key={n}
              className="skeleton-shimmer"
              style={{ height: '280px', borderRadius: '18px', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)' }}
            />
          ))}
        </div>
      ) : pitches.length === 0 ? (
        /* Category Inspiration Showcase (no pre-filled "Try this idea" scripts) */
        <div>
          <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--ink-muted)', marginBottom: '10px' }}>
            Category Inspiration
          </div>
          <div className="category-inspiration-grid">
            {INSPIRATION_CATEGORIES.map((item) => {
              const cover = CATEGORY_COVER_DEFAULTS[item.category] || CATEGORY_COVER_DEFAULTS.Social;
              return (
                <article
                  key={item.category}
                  onClick={() => handleOpenPitchModal(item.category)}
                  className="interactive-press"
                  style={{
                    borderRadius: '18px',
                    overflow: 'hidden',
                    background: 'var(--surface-card)',
                    border: '1px solid var(--hairline-border-strong)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    transition: 'transform 0.2s ease, border-color 0.2s ease',
                  }}
                >
                  <div
                    style={{
                      height: '112px',
                      background: `linear-gradient(180deg, rgba(10,14,26,0.16) 0%, rgba(10,14,26,0.84) 100%), url(${cover}) center/cover no-repeat`,
                      padding: '12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'flex-end',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                      <MoreBadgeIcon
                        name={item.iconName || 'sparkles'}
                        size={16}
                        boxSize={30}
                        tone={item.tone || 'accent'}
                        style={{
                          background: 'rgba(18, 18, 18, 0.72)',
                          borderColor: 'rgba(244, 241, 234, 0.28)',
                          color: '#F4F1EA',
                          backdropFilter: 'blur(6px)',
                        }}
                      />
                      <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.96rem', fontWeight: 800, color: '#FFFFFF', lineHeight: 1.25 }}>
                        {item.category}
                      </div>
                    </div>
                  </div>
                  <div style={{ padding: '12px 14px 14px', flex: 1 }}>
                    <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                      {item.spark}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(305px, 100%), 1fr))',
            gap: '16px',
          }}
        >
          {pitches.map((pitch) => {
            const unlocked = pitch.status === 'unlocked' || pitch.backerCount >= pitch.minPeople;
            const cover = pitch.coverImage || CATEGORY_COVER_DEFAULTS[pitch.category] || CATEGORY_COVER_DEFAULTS.Social;
            const firstNames = (pitch.backersPreview || []).slice(0, 2).map((b) => b.name.split(' ')[0]);
            const remainingOthers = Math.max(0, pitch.backerCount - firstNames.length);
            const socialProofLine =
              firstNames.length > 0
                ? `${firstNames.join(', ')}${remainingOthers > 0 ? ` & ${remainingOthers} other${remainingOthers === 1 ? '' : 's'}` : ''} ${
                    pitch.backerCount === 1 ? 'is' : 'are'
                  } in`
                : `${pitch.backerCount} interested`;

            return (
              <article
                key={pitch.id}
                style={{
                  borderRadius: '18px',
                  overflow: 'hidden',
                  background: 'var(--surface-card)',
                  border: unlocked
                    ? '1.5px solid rgba(16, 185, 129, 0.55)'
                    : '1px solid var(--hairline-border-strong)',
                  boxShadow: unlocked
                    ? '0 10px 28px rgba(16, 185, 129, 0.14)'
                    : '0 6px 20px rgba(0, 0, 0, 0.1)',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                {/* Cover Header */}
                <div
                  style={{
                    height: '138px',
                    background: `linear-gradient(180deg, rgba(10,14,26,0.2) 0%, rgba(10,14,26,0.88) 100%), url(${cover}) center/cover no-repeat`,
                    padding: '12px 15px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    position: 'relative',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        padding: '4px 9px',
                        borderRadius: '999px',
                        background: 'rgba(15,23,42,0.74)',
                        color: '#FFFFFF',
                        backdropFilter: 'blur(6px)',
                      }}
                    >
                      {pitch.category}
                    </span>

                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        padding: '4px 10px',
                        borderRadius: '999px',
                        background: unlocked ? '#10b981' : 'rgba(245, 158, 11, 0.94)',
                        color: unlocked ? '#FFFFFF' : '#111827',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      {unlocked ? (
                        <>
                          <Sparkles size={11} /> Unlocked!
                        </>
                      ) : (
                        <>
                          <Flame size={12} weight="fill" /> {pitch.spotsNeeded} more to run
                        </>
                      )}
                    </span>
                  </div>

                  <div>
                    <h3
                      style={{
                        margin: 0,
                        fontFamily: 'var(--font-heading)',
                        fontSize: '1.12rem',
                        fontWeight: 800,
                        color: '#FFFFFF',
                        lineHeight: 1.2,
                      }}
                    >
                      {pitch.title}
                    </h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px', fontSize: '0.74rem', color: 'rgba(255,255,255,0.86)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <MapPin size={12} /> {pitch.town}
                      </span>
                      {pitch.typicalDay && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <Calendar size={12} /> {pitch.typicalDay}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Body */}
                <div style={{ padding: '15px 16px 16px', flex: 1, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.5, flex: 1 }}>
                    {pitch.tagline || pitch.description}
                  </p>

                  {(pitch.hostPreference === 'seeking_host' || pitch.vibeTags?.length > 0) && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                      {pitch.hostPreference === 'seeking_host' && (
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            padding: '3px 8px',
                            borderRadius: '999px',
                            background: 'rgba(245, 158, 11, 0.16)',
                            border: '1px solid rgba(245, 158, 11, 0.38)',
                            color: '#f59e0b',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <MoreIcon name="users" size={12} tone="amber" /> Looking for a host
                        </span>
                      )}
                      {(pitch.vibeTags || []).slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: '999px',
                            background: 'var(--surface-elevated)',
                            border: '1px solid var(--hairline-border)',
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Momentum Progress Bar */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', fontWeight: 800, marginBottom: '6px' }}>
                      <span style={{ color: unlocked ? '#10b981' : '#EB5738' }}>
                        {pitch.backerCount} / {pitch.minPeople} people in
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                        {unlocked ? 'Ready for Meetup #1' : `${pitch.percentFilled}% there`}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuenow={pitch.backerCount}
                      aria-valuemin={0}
                      aria-valuemax={pitch.minPeople}
                      aria-label={`${pitch.backerCount} of ${pitch.minPeople} people interested`}
                      style={{
                        height: '9px',
                        borderRadius: '999px',
                        background: isLight ? 'rgba(15,23,42,0.09)' : 'rgba(255,255,255,0.09)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${Math.max(10, pitch.percentFilled)}%`,
                          borderRadius: '999px',
                          background: unlocked
                            ? 'linear-gradient(90deg, #10b981, #34d399)'
                            : 'linear-gradient(90deg, #EB5738, #f59e0b)',
                          boxShadow: unlocked ? '0 0 12px rgba(16,185,129,0.55)' : 'none',
                          transition: 'width 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
                        }}
                      />
                    </div>
                  </div>

                  {/* Avatar Stack + Social Proof */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      {(pitch.backersPreview || []).slice(0, 4).map((b, idx) => (
                        <img
                          key={b.userId || idx}
                          src={resolveUserAvatar({ avatar: b.avatar, name: b.name }, b.name)}
                          alt={b.name}
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '50%',
                            objectFit: 'cover',
                            border: '2px solid var(--surface-card)',
                            marginLeft: idx === 0 ? 0 : '-8px',
                          }}
                        />
                      ))}
                    </div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', fontWeight: 600 }}>
                      {socialProofLine}
                    </span>
                  </div>

                  {/* Action Buttons */}
                  <div style={{ display: 'flex', gap: '8px', marginTop: '2px' }}>
                    {unlocked && (pitch.isCreator || pitch.hostPreference === 'seeking_host') ? (
                      <button
                        type="button"
                        onClick={() => handleLaunchPitch(pitch)}
                        className="interactive-press"
                        style={{
                          flex: 1,
                          minHeight: '44px',
                          borderRadius: '12px',
                          border: 'none',
                          background: 'linear-gradient(135deg, #10b981, #059669)',
                          color: '#FFFFFF',
                          fontWeight: 800,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                        }}
                      >
                        <Rocket size={15} /> {pitch.isCreator ? 'Launch Meetup #1 →' : 'Step Up & Host →'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={togglingId === pitch.id}
                        onClick={() => handleToggleBack(pitch)}
                        aria-pressed={pitch.isBacked}
                        className="interactive-press"
                        style={{
                          flex: 1,
                          minHeight: '44px',
                          borderRadius: '12px',
                          border: pitch.isBacked
                            ? '1.5px solid rgba(16, 185, 129, 0.5)'
                            : 'none',
                          background: pitch.isBacked
                            ? 'rgba(16, 185, 129, 0.14)'
                            : 'linear-gradient(135deg, #EB5738, #f59e0b)',
                          color: pitch.isBacked ? '#10b981' : '#FFFFFF',
                          fontWeight: 800,
                          fontSize: '0.84rem',
                          cursor: togglingId === pitch.id ? 'wait' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                        }}
                      >
                        {pitch.isBacked ? (
                          <>
                            <Check size={15} /> You&rsquo;re In!
                          </>
                        ) : (
                          <>
                            <Sparkles size={15} weight="fill" /> I&rsquo;m In!
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleSharePitch(pitch)}
                      aria-label={`Share ${pitch.title} on WhatsApp`}
                      title="Share on WhatsApp to rally neighbours"
                      className="interactive-press"
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '12px',
                        border: '1px solid var(--hairline-border-strong)',
                        background: 'var(--surface-elevated)',
                        color: 'var(--ink-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <Share2 size={16} />
                    </button>

                    {(pitch.isCreator || user?.isAdmin) && (
                      <button
                        type="button"
                        disabled={archivingId === pitch.id}
                        onClick={() => handleArchivePitch(pitch)}
                        aria-label={`Remove ${pitch.title}`}
                        title="Remove this idea"
                        className="interactive-press"
                        style={{
                          width: '44px',
                          height: '44px',
                          borderRadius: '12px',
                          border: '1px solid rgba(239, 68, 68, 0.35)',
                          background: 'rgba(239, 68, 68, 0.1)',
                          color: '#f87171',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: archivingId === pitch.id ? 'wait' : 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <PitchIdeaModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setSelectedCategoryDraft(null);
        }}
        defaultTown={
          selectedTown !== 'All'
            ? selectedTown
            : areaFilter?.label && areaFilter.label !== 'All UK' && areaFilter.label !== 'Near You'
              ? areaFilter.label
              : ''
        }
        initialCategory={selectedCategoryDraft}
        onCreated={() => loadPitches()}
        toast={toast}
      />
    </section>
  );
}
