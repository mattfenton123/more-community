"use client";
import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Star, X, Camera, Calendar, Users, CheckCircle2, Sparkles, ChevronRight } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { useFeed } from '../context/FeedContext';
import { useToast } from './Toast';
import { submitReviewAction } from '../lib/actions';
import { supabase } from '../lib/supabaseClient';
import { getEventPath } from '../lib/eventLinks';

const VIBE_TAGS = [
  'Welcoming',
  'Great host',
  'Met great people',
  'Well organised',
  'Would come again',
];

const RATING_LABELS = {
  1: 'Needs work',
  2: 'Could be better',
  3: 'Good',
  4: 'Really good!',
  5: 'Loved it!',
};

export default function PostMeetupReviewModal({
  isOpen,
  onClose,
  event,
  community,
  events = [],
  nextCommunityEvent = null,
  hasExistingReview = false,
  canAccessEventPhotos = false,
  onUploadMedia,
  onSeeWhoYouMet,
}) {
  const router = useRouter();
  const { user, addReview } = useAppContext();
  const { createFeedPost } = useFeed();
  const { toast } = useToast();

  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState([]);
  const [note, setNote] = useState('');
  const [shareToFeed, setShareToFeed] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setRating(5);
    setSelectedTags([]);
    setNote('');
    setShareToFeed(true);
    setIsSubmitting(false);
    setSubmitted(false);
  }, [isOpen, event?.id]);

  if (!isOpen || !event || typeof document === 'undefined') return null;

  const toggleTag = (tag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user?.id) {
      router.push(`/login?redirect=/events/${event.id}?prompt=review`);
      return;
    }
    const targetCommunityId = community?.id || event.communityId;
    if (!targetCommunityId) {
      toast.error('Could not submit review', 'Community details are still loading.');
      return;
    }

    const trimmedNote = note.trim();
    const tagsPart = selectedTags.length > 0 ? selectedTags.join(' · ') : '';
    const finalComment =
      trimmedNote && tagsPart
        ? `${trimmedNote} (${tagsPart})`
        : trimmedNote || tagsPart || `${RATING_LABELS[rating] || 'Great meetup'} at ${event.title}`;

    setIsSubmitting(true);
    try {
      const sessionResponse = await supabase.auth.getSession();
      const token = sessionResponse.data.session?.access_token;

      const data = await submitReviewAction(
        user.id,
        targetCommunityId,
        'community',
        rating,
        finalComment,
        token
      );

      addReview({
        ...data,
        user_id: user.id,
        target_id: targetCommunityId,
        target_type: 'community',
        rating,
        comment: finalComment,
        created_at: new Date().toISOString(),
      });

      if (rating === 5 && shareToFeed && typeof createFeedPost === 'function') {
        try {
          await createFeedPost(
            targetCommunityId,
            `⭐️⭐️⭐️⭐️⭐️\n\nJust left a 5-star review after ${event.title}: "${finalComment}"`
          );
        } catch (feedErr) {
          console.warn('Could not auto-post review to feed:', feedErr);
        }
      }

      toast.success('Thanks for your rating! ⭐', 'Your review helps other people discover this group.');
      setSubmitted(true);
    } catch (err) {
      toast.error('Could not submit review', err?.message || 'Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const showWrapUpStep = hasExistingReview || submitted;

  return createPortal(
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100080,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '18px',
        background: 'rgba(12, 12, 12, 0.76)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '460px',
          background: 'var(--surface-card)',
          border: '1px solid var(--hairline-border-strong)',
          borderRadius: '24px',
          padding: '22px',
          color: 'var(--ink-primary)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
          maxHeight: '90vh',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
          <div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '0.7rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--brand-accent)',
                marginBottom: '4px',
              }}
            >
              <Sparkles size={12} /> Post-Meetup Check-In
            </div>
            <h3
              style={{
                margin: 0,
                fontFamily: 'var(--font-heading)',
                fontSize: '1.18rem',
                fontWeight: 800,
                color: 'var(--ink-primary)',
                lineHeight: 1.25,
              }}
            >
              {showWrapUpStep
                ? submitted
                  ? 'Thank you for sharing! 🎉'
                  : `Great seeing you at ${event.title}!`
                : `How was ${event.title}?`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="interactive-press"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--hairline-border)',
              color: 'var(--ink-secondary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        {showWrapUpStep ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '9px 12px',
                borderRadius: '12px',
                background: 'rgba(22, 163, 74, 0.12)',
                border: '1px solid rgba(22, 163, 74, 0.3)',
                color: '#16a34a',
                fontSize: '0.8rem',
                fontWeight: 700,
              }}
            >
              <CheckCircle2 size={15} />
              {submitted
                ? `Your review for ${community?.name || 'this group'} is live.`
                : `You've already reviewed ${community?.name || 'this group'} — thank you!`}
            </div>

            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
              Keep the memories alive — add any photos or videos you took, or say hi to people you met.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {canAccessEventPhotos && onUploadMedia && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    setTimeout(() => onUploadMedia(), 120);
                  }}
                  className="btn btn-primary interactive-press"
                  style={{
                    width: '100%',
                    padding: '12px 16px',
                    borderRadius: '13px',
                    fontSize: '0.88rem',
                    fontWeight: 800,
                    color: '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  <Camera size={16} /> Add Photos &amp; Videos
                </button>
              )}

              {onSeeWhoYouMet && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    setTimeout(() => onSeeWhoYouMet(), 100);
                  }}
                  className="interactive-press"
                  style={{
                    width: '100%',
                    padding: '11px 16px',
                    borderRadius: '13px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.86rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                  }}
                >
                  <Users size={15} /> See Who You Met
                </button>
              )}

              {nextCommunityEvent && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    router.push(getEventPath(nextCommunityEvent, events));
                  }}
                  className="interactive-press"
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '13px',
                    background: 'var(--brand-accent-soft)',
                    border: '1px solid rgba(235, 87, 56, 0.32)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    textAlign: 'left',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                    <Calendar size={15} color="var(--brand-accent)" style={{ flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      Next: {nextCommunityEvent.title} ({nextCommunityEvent.date})
                    </span>
                  </span>
                  <ChevronRight size={15} color="var(--brand-accent)" style={{ flexShrink: 0 }} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--ink-muted)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                padding: '4px',
              }}
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
              Takes 10 seconds — your quick rating helps new people feel confident joining <strong>{community?.name || 'this group'}</strong>.
            </p>

            {/* Star Selector */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '6px',
                padding: '14px',
                borderRadius: '16px',
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border)',
              }}
            >
              <div style={{ display: 'flex', gap: '8px' }}>
                {[1, 2, 3, 4, 5].map((starVal) => (
                  <button
                    key={starVal}
                    type="button"
                    onClick={() => setRating(starVal)}
                    aria-label={`Rate ${starVal} out of 5`}
                    className="interactive-press"
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '4px',
                    }}
                  >
                    <Star
                      size={34}
                      fill={starVal <= rating ? '#f59e0b' : 'none'}
                      color={starVal <= rating ? '#f59e0b' : 'var(--ink-muted)'}
                    />
                  </button>
                ))}
              </div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                {RATING_LABELS[rating]}
              </div>
            </div>

            {/* 1-Tap Vibe Chips */}
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '7px' }}>
                What stood out? (optional)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {VIBE_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className="interactive-press"
                      style={{
                        padding: '6px 11px',
                        borderRadius: '999px',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: active ? 'var(--brand-accent)' : 'var(--surface-elevated)',
                        color: active ? '#FFFFFF' : 'var(--ink-secondary)',
                        border: active ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                      }}
                    >
                      {active ? '✓ ' : ''}{tag}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional 1-line note */}
            <div>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add a quick note (optional)..."
                rows={3}
                style={{
                  width: '100%',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  borderRadius: '12px',
                  padding: '11px 13px',
                  color: 'var(--ink-primary)',
                  fontSize: '0.86rem',
                  fontFamily: 'inherit',
                  resize: 'none',
                  outline: 'none',
                }}
              />
            </div>

            {rating === 5 && (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.78rem',
                  color: 'var(--ink-secondary)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={shareToFeed}
                  onChange={(e) => setShareToFeed(e.target.checked)}
                />
                <span>Share my 5-star review in the group feed</span>
              </label>
            )}

            <div style={{ display: 'flex', gap: '8px' }}>
              {canAccessEventPhotos && onUploadMedia ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    setTimeout(() => onUploadMedia(), 120);
                  }}
                  className="interactive-press"
                  style={{
                    padding: '12px 13px',
                    borderRadius: '12px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <Camera size={14} /> Add Media
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="interactive-press"
                  style={{
                    padding: '12px 14px',
                    borderRadius: '12px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-secondary)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Later
                </button>
              )}
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn btn-primary interactive-press"
                style={{
                  flex: 1,
                  padding: '12px 16px',
                  borderRadius: '12px',
                  fontSize: '0.88rem',
                  fontWeight: 800,
                  color: '#FFFFFF',
                  opacity: isSubmitting ? 0.7 : 1,
                }}
              >
                {isSubmitting ? 'Saving...' : 'Submit Rating'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
