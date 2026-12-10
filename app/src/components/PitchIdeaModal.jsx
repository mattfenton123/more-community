"use client";
import React, { useState, useEffect, useRef, useId } from 'react';
import { X, Sparkles, MapPin, Calendar, Users, Check, Flame } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';

export const CATEGORY_COVER_DEFAULTS = {
  Walking: 'https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=900&q=80',
  Running: 'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?auto=format&fit=crop&w=900&q=80',
  Social: 'https://images.unsplash.com/photo-1511632765486-a01980e01a18?auto=format&fit=crop&w=900&q=80',
  Creative: 'https://images.unsplash.com/photo-1460661419201-fd4cecdf8a8b?auto=format&fit=crop&w=900&q=80',
  Wellness: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=900&q=80',
  'Games & Hobbies': 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=900&q=80',
  Outdoors: 'https://images.unsplash.com/photo-1501555088652-021faa106b9b?auto=format&fit=crop&w=900&q=80',
  'Dog Walking': 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=900&q=80',
  'Music & Culture': 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=900&q=80',
  'Business & Founders': 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=900&q=80',
  'Parents & Family': 'https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=900&q=80',
};

export const STARTER_PITCH_IDEAS = [
  {
    emoji: '🎲',
    label: 'Board Games & Pints',
    title: 'Thursday Board Games & Pints',
    tagline: 'Easy-to-learn strategy & party games in a cosy pub',
    description: 'Bring yourself (solo friendly!) for 2 hours of relaxed modern board games like Catan, Codenames, and Ticket to Ride. No rules knowledge needed — we teach everything.',
    category: 'Games & Hobbies',
    typicalDay: 'Thursday evenings',
    minPeople: 6,
    vibeTags: ['Solo Friendly', 'Beginner Friendly', 'Free'],
  },
  {
    emoji: '🏃',
    label: 'Sunday Slow 5K + Coffee',
    title: 'Sunday Slow 5K & Bakery Club',
    tagline: 'Chatty pace only — nobody gets left behind',
    description: 'A genuinely slow, conversational 5K loop followed by pastries and coffee at a local independent café. Perfect if standard running clubs feel too intense.',
    category: 'Running',
    typicalDay: 'Sunday mornings',
    minPeople: 8,
    vibeTags: ['Beginner Friendly', 'Solo Friendly', 'Coffee After'],
  },
  {
    emoji: '📖',
    label: 'Silent Book Club',
    title: 'Bring-Your-Own Silent Book Club',
    tagline: 'Read whatever you want together, then chat if you fancy',
    description: 'No assigned book, no homework! Grab a drink, read quietly alongside neighbours for 45 minutes, then optionally chat about what you’re reading.',
    category: 'Creative',
    typicalDay: 'Wednesday evenings',
    minPeople: 8,
    vibeTags: ['Introvert Friendly', 'Solo Friendly', 'Alcohol Free'],
  },
  {
    emoji: '👋',
    label: 'New in Town Coffee Walk',
    title: 'New in Town Saturday Stroll',
    tagline: 'Easy 45-minute loop for anyone wanting new local mates',
    description: 'Moved here recently or just looking to expand your circle? A friendly flat stroll around the park with a warm drink stop halfway.',
    category: 'Walking',
    typicalDay: 'Saturday mornings',
    minPeople: 8,
    vibeTags: ['Solo Friendly', 'Dog Friendly', 'Free'],
  },
];

const VIBE_OPTIONS = [
  'Beginner Friendly',
  'Solo Friendly',
  'Free',
  'Dog Friendly',
  'Alcohol Free',
  'Coffee After',
  'Introvert Friendly',
  'Outdoors',
];

const TARGET_PRESETS = [5, 6, 8, 10, 12, 15];

export default function PitchIdeaModal({
  isOpen,
  onClose,
  defaultTown = 'Tunbridge Wells',
  initialStarter = null,
  onCreated,
  toast,
}) {
  const dialogRef = useRef(null);
  const titleHeadingId = useId();
  const titleInputId = useId();
  const taglineInputId = useId();
  const descInputId = useId();
  const catInputId = useId();
  const townInputId = useId();
  const dayInputId = useId();

  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Social');
  const [town, setTown] = useState(defaultTown || 'Tunbridge Wells');
  const [typicalDay, setTypicalDay] = useState('Thursday evenings');
  const [minPeople, setMinPeople] = useState(8);
  const [vibeTags, setVibeTags] = useState(['Solo Friendly', 'Beginner Friendly']);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      setErrorMsg('');
      if (initialStarter) {
        setTitle(initialStarter.title || '');
        setTagline(initialStarter.tagline || '');
        setDescription(initialStarter.description || '');
        setCategory(initialStarter.category || 'Social');
        setTypicalDay(initialStarter.typicalDay || '');
        setMinPeople(initialStarter.minPeople || 8);
        setVibeTags(initialStarter.vibeTags || ['Solo Friendly']);
      }
      if (defaultTown && defaultTown !== 'All') {
        setTown(defaultTown);
      }
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen, initialStarter, defaultTown]);

  // Safari fallback for closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof window === 'undefined') return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e) => { pressedOutside = isOutside(e); };
    const onUp = (e) => { if (pressedOutside && isOutside(e)) dialog.close(); };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const applyStarter = (idea) => {
    setTitle(idea.title);
    setTagline(idea.tagline);
    setDescription(idea.description);
    setCategory(idea.category);
    setTypicalDay(idea.typicalDay);
    setMinPeople(idea.minPeople);
    setVibeTags(idea.vibeTags);
    setErrorMsg('');
  };

  const toggleVibe = (tag) => {
    setVibeTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 4) return [...prev.slice(1), tag];
      return [...prev, tag];
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (title.trim().length < 4) {
      setErrorMsg('Give your idea a catchy name (at least 4 characters).');
      return;
    }
    if (description.trim().length < 15) {
      setErrorMsg('Add a quick sentence or two so neighbours know what to expect.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setErrorMsg('Please sign in first to suggest a local idea.');
        return;
      }

      const res = await fetch('/api/pitches', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          tagline: tagline.trim(),
          description: description.trim(),
          category,
          town: town.trim() || 'Tunbridge Wells',
          typicalDay: typicalDay.trim(),
          minPeople,
          vibeTags,
          coverImage: CATEGORY_COVER_DEFAULTS[category] || CATEGORY_COVER_DEFAULTS.Social,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not publish your idea.');
        return;
      }

      toast?.success(
        'Your idea is live! 🔥',
        `Once ${minPeople} people tap "I’m In!", we’ll alert everyone so you can lock in the first date.`
      );
      setTitle('');
      setTagline('');
      setDescription('');
      onCreated?.(data.pitch);
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message || 'Network error while publishing.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const previewCover = CATEGORY_COVER_DEFAULTS[category] || CATEGORY_COVER_DEFAULTS.Social;
  const previewPercent = Math.min(100, Math.round((1 / minPeople) * 100));

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleHeadingId}
      onClose={() => onClose?.()}
      className="pitch-idea-dialog"
      style={{
        margin: 'auto',
        padding: 0,
        border: '1px solid var(--hairline-border-strong)',
        borderRadius: '22px',
        background: 'var(--surface-card)',
        color: 'var(--ink-primary)',
        width: 'min(640px, calc(100vw - 20px))',
        maxHeight: 'min(90vh, 820px)',
        overflow: 'auto',
        boxShadow: '0 28px 80px rgba(0,0,0,0.55)',
        overscrollBehavior: 'contain',
      }}
    >
      <style>{`
        .pitch-idea-dialog::backdrop {
          background: rgba(2, 6, 23, 0.78);
          backdrop-filter: blur(8px);
          overflow: hidden;
          overscroll-behavior: contain;
        }
      `}</style>

      <div style={{ padding: '22px 24px 24px' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '16px' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '999px', background: 'rgba(235, 87, 56, 0.14)', color: '#EB5738', fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: '6px' }}>
              <Sparkles size={12} /> Test a Local Idea
            </div>
            <h1 id={titleHeadingId} style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.35rem', fontWeight: 800, color: 'var(--ink-primary)', lineHeight: 1.2 }}>
              Suggest a Local Meetup Idea
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
              See who else nearby would love to join before you plan a thing. Once enough people tap <strong>&ldquo;I&rsquo;m In!&rdquo;</strong>, we’ll let everyone know.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label="Close pitch idea modal"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '11px',
              border: '1px solid var(--hairline-border)',
              background: 'var(--surface-elevated)',
              color: 'var(--ink-secondary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* 1-Tap Starter Chips */}
        <div style={{ marginBottom: '16px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ink-muted)', marginBottom: '8px' }}>
            Need inspiration? Tap a starter idea:
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
            {STARTER_PITCH_IDEAS.map((idea) => (
              <button
                key={idea.label}
                type="button"
                onClick={() => applyStarter(idea)}
                className="interactive-press"
                style={{
                  padding: '7px 12px',
                  borderRadius: '999px',
                  border: title === idea.title ? '1.5px solid #EB5738' : '1px solid var(--hairline-border-strong)',
                  background: title === idea.title ? 'rgba(235, 87, 56, 0.14)' : 'var(--surface-elevated)',
                  color: title === idea.title ? '#EB5738' : 'var(--ink-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {idea.emoji} {idea.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Editorial Card Preview */}
        <div
          style={{
            borderRadius: '16px',
            overflow: 'hidden',
            border: '1px solid var(--hairline-border-strong)',
            background: 'var(--surface-elevated)',
            marginBottom: '18px',
          }}
        >
          <div
            style={{
              height: '118px',
              background: `linear-gradient(180deg, rgba(10,14,26,0.22) 0%, rgba(10,14,26,0.86) 100%), url(${previewCover}) center/cover no-repeat`,
              padding: '12px 16px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', padding: '3px 9px', borderRadius: '999px', background: 'rgba(15,23,42,0.72)', color: '#FFFFFF', backdropFilter: 'blur(6px)' }}>
                {category} · {town || 'Your Town'}
              </span>
              <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '3px 9px', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.92)', color: '#111827' }}>
                Live Preview
              </span>
            </div>
            <div>
              <div style={{ fontFamily: 'var(--font-heading)', fontSize: '1.1rem', fontWeight: 800, color: '#FFFFFF', lineHeight: 1.2 }}>
                {title.trim() || 'Your Community Idea Title'}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'rgba(255,255,255,0.85)', marginTop: '2px' }}>
                {tagline.trim() || typicalDay || 'Gathering local interest before locking in date #1'}
              </div>
            </div>
          </div>
          <div style={{ padding: '11px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', fontWeight: 800, marginBottom: '5px' }}>
                <span style={{ color: '#EB5738' }}>1 of {minPeople} people in</span>
                <span style={{ color: 'var(--ink-muted)' }}>{minPeople - 1} more to unlock</span>
              </div>
              <div style={{ height: '7px', borderRadius: '99px', background: 'rgba(148,163,184,0.2)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${Math.max(12, previewPercent)}%`, background: 'linear-gradient(90deg, #EB5738, #f59e0b)', borderRadius: '99px', transition: 'width 0.3s ease' }} />
              </div>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label htmlFor={titleInputId} style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
              Idea Name <span aria-hidden="true">*</span>
            </label>
            <input
              id={titleInputId}
              name="title"
              type="text"
              required
              minLength={4}
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Thursday Board Games & Pints"
              style={{
                width: '100%',
                minHeight: '48px',
                padding: '10px 14px',
                borderRadius: '12px',
                border: '1px solid var(--hairline-border-strong)',
                background: 'var(--surface-elevated)',
                color: 'var(--ink-primary)',
                fontSize: 'max(1rem, 0.95rem)',
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label htmlFor={townInputId} style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <MapPin size={13} color="#EB5738" /> Town / Area
              </label>
              <input
                id={townInputId}
                name="town"
                type="text"
                maxLength={60}
                value={town}
                onChange={(e) => setTown(e.target.value)}
                placeholder="Tunbridge Wells"
                style={{
                  width: '100%',
                  minHeight: '46px',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  border: '1px solid var(--hairline-border-strong)',
                  background: 'var(--surface-elevated)',
                  color: 'var(--ink-primary)',
                  fontSize: 'max(1rem, 0.92rem)',
                }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label htmlFor={catInputId} style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                Category
              </label>
              <select
                id={catInputId}
                name="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                style={{
                  width: '100%',
                  minHeight: '46px',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  border: '1px solid var(--hairline-border-strong)',
                  background: 'var(--surface-elevated)',
                  color: 'var(--ink-primary)',
                  fontSize: 'max(1rem, 0.92rem)',
                }}
              >
                {Object.keys(CATEGORY_COVER_DEFAULTS).map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label htmlFor={dayInputId} style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <Calendar size={13} color="#EB5738" /> Rough Timing
              </label>
              <input
                id={dayInputId}
                name="typicalDay"
                type="text"
                maxLength={60}
                value={typicalDay}
                onChange={(e) => setTypicalDay(e.target.value)}
                placeholder="e.g. Sunday mornings"
                style={{
                  width: '100%',
                  minHeight: '46px',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  border: '1px solid var(--hairline-border-strong)',
                  background: 'var(--surface-elevated)',
                  color: 'var(--ink-primary)',
                  fontSize: 'max(1rem, 0.92rem)',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label htmlFor={taglineInputId} style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
              One-line hook (optional)
            </label>
            <input
              id={taglineInputId}
              name="tagline"
              type="text"
              maxLength={110}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="e.g. Chatty pace only — nobody gets left behind"
              style={{
                width: '100%',
                minHeight: '46px',
                padding: '10px 12px',
                borderRadius: '12px',
                border: '1px solid var(--hairline-border-strong)',
                background: 'var(--surface-elevated)',
                color: 'var(--ink-primary)',
                fontSize: 'max(1rem, 0.92rem)',
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label htmlFor={descInputId} style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
              What would the first meetup look like? <span aria-hidden="true">*</span>
            </label>
            <textarea
              id={descInputId}
              name="description"
              rows={3}
              required
              minLength={15}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the vibe so someone thinking of coming solo feels completely welcome..."
              style={{
                width: '100%',
                padding: '11px 14px',
                borderRadius: '12px',
                border: '1px solid var(--hairline-border-strong)',
                background: 'var(--surface-elevated)',
                color: 'var(--ink-primary)',
                fontSize: 'max(1rem, 0.92rem)',
                lineHeight: 1.45,
                resize: 'vertical',
              }}
            />
          </div>

          {/* Minimum people target selector */}
          <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
            <legend style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <Users size={13} color="#EB5738" /> How many people to get meetup #1 going?
            </legend>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {TARGET_PRESETS.map((n) => {
                const active = minPeople === n;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMinPeople(n)}
                    aria-pressed={active}
                    className="interactive-press"
                    style={{
                      minHeight: '42px',
                      padding: '0 14px',
                      borderRadius: '11px',
                      border: active ? '1.5px solid #EB5738' : '1px solid var(--hairline-border-strong)',
                      background: active ? 'rgba(235, 87, 56, 0.15)' : 'var(--surface-elevated)',
                      color: active ? '#EB5738' : 'var(--ink-primary)',
                      fontWeight: 800,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                    }}
                  >
                    {n} people
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Vibe tags */}
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '7px' }}>
              Vibe badges (pick up to 4)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {VIBE_OPTIONS.map((tag) => {
                const on = vibeTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleVibe(tag)}
                    aria-pressed={on}
                    style={{
                      padding: '6px 11px',
                      borderRadius: '999px',
                      border: on ? '1px solid rgba(16,185,129,0.5)' : '1px solid var(--hairline-border)',
                      background: on ? 'rgba(16,185,129,0.14)' : 'var(--surface-elevated)',
                      color: on ? '#10b981' : 'var(--ink-secondary)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    {on && <Check size={12} />} {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              style={{
                padding: '10px 13px',
                borderRadius: '10px',
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#ef4444',
                fontSize: '0.84rem',
                fontWeight: 600,
              }}
            >
              {errorMsg}
            </div>
          )}

          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '4px' }}>
            <button
              type="button"
              onClick={() => onClose?.()}
              className="btn btn-outline"
              style={{ minHeight: '48px', padding: '0 18px', borderRadius: '12px', fontWeight: 700 }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary interactive-press"
              style={{
                minHeight: '48px',
                padding: '0 22px',
                borderRadius: '12px',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #EB5738, #f59e0b)',
                border: 'none',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
              }}
            >
              <Sparkles size={16} /> {isSubmitting ? 'Sharing Idea...' : 'Share Your Idea'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
