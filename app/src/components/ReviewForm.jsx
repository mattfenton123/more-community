"use client";
import React, { useState } from 'react';
import { Star, ShareNetwork as Share2 } from '@phosphor-icons/react';
import { useAppContext } from '../context/AppContext';
import { useFeed } from '../context/FeedContext';
import { useToast } from './Toast';
import { submitReviewAction } from '../lib/actions';
import { supabase } from '../lib/supabaseClient';
import { NEWCOMER_REVIEW_TAGS, encodeReviewWithTags } from '../lib/communityExtras';
import BaseModal from './ui/BaseModal';

export default function ReviewForm({ communityId, onClose }) {
  const { user, addReview } = useAppContext();
  const { createFeedPost } = useFeed();
  const { toast } = useToast();
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState([]);
  const [content, setContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const toggleTag = (tag) => {
    setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() && selectedTags.length === 0) {
      toast.error('Missing feedback', 'Please share a short note or pick a tag.');
      return;
    }

    const encodedReview = encodeReviewWithTags(content.trim(), selectedTags);

    setIsSubmitting(true);
    try {
      const sessionResponse = await supabase.auth.getSession();
      const token = sessionResponse.data.session?.access_token;

      const data = await submitReviewAction(user.id, communityId, 'community', rating, encodedReview, token);

      addReview({
        ...data,
        user_id: user.id,
        content: encodedReview,
        comment: encodedReview,
        created_at: new Date().toISOString(),
      });

      if (rating === 5 && content.trim()) {
        try {
          await createFeedPost(communityId, `⭐️⭐️⭐️⭐️⭐️\n\nJust left a 5-star review: "${content.trim()}"`);
        } catch (feedErr) {
          console.warn('Could not auto-post review to feed:', feedErr);
        }
      }

      toast.success('Review published!', 'Thank you for your feedback.');
      setIsSuccess(true);
    } catch (err) {
      toast.error('Could not submit review', err.message);
      setIsSubmitting(false);
    }
  };

  return (
    <BaseModal
      isOpen={true}
      onClose={onClose}
      size="md"
      closedby={isSubmitting || (!isSuccess && Boolean(content.trim())) ? 'none' : 'any'}
      dirtyGuard={!isSuccess && Boolean(content.trim()) && !isSubmitting}
      preventClose={isSubmitting}
      title={isSuccess ? 'Review Published! 🎉' : 'Leave a Review'}
      icon={<Star size={18} />}
      footer={
        isSuccess ? (
          <div style={{ width: '100%', display: 'flex', gap: '10px' }}>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-outline interactive-press"
              style={{
                flex: 1,
                padding: '12px',
                minHeight: '44px',
                borderRadius: '12px',
                fontSize: '0.92rem',
                borderColor: 'var(--hairline-border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              Close
            </button>
            {rating === 5 && (
              <button
                type="button"
                onClick={() => {
                  if (navigator.share) {
                    navigator
                      .share({
                        title: 'My 5-Star Review',
                        text: `I just gave a 5-star review on More Community: "${content}"`,
                        url: window.location.href,
                      })
                      .catch(console.error);
                  } else {
                    navigator.clipboard?.writeText(window.location.href);
                    toast.info('Copied link!', 'Share this with your friends.');
                  }
                }}
                className="btn btn-primary interactive-press"
                style={{
                  flex: 1,
                  padding: '12px',
                  minHeight: '44px',
                  borderRadius: '12px',
                  fontSize: '0.92rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                <Share2 size={16} /> Share Card
              </button>
            )}
          </div>
        ) : (
          <div style={{ width: '100%', display: 'flex', gap: '10px' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="btn btn-outline interactive-press"
              style={{
                flex: 1,
                padding: '12px',
                minHeight: '44px',
                borderRadius: '12px',
                fontSize: '0.92rem',
                borderColor: 'var(--hairline-border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="community-review-form"
              disabled={isSubmitting}
              className="btn btn-primary interactive-press"
              style={{
                flex: 1,
                padding: '12px',
                minHeight: '44px',
                borderRadius: '12px',
                fontSize: '0.92rem',
                fontWeight: 700,
                opacity: isSubmitting ? 0.7 : 1,
              }}
            >
              {isSubmitting ? 'Submitting...' : 'Submit Review'}
            </button>
          </div>
        )
      }
    >
      {isSuccess ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '18px' }}>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', margin: 0, textAlign: 'center', lineHeight: 1.5 }}>
            {rating === 5
              ? 'Thank you for the 5-star rating! Your review has been posted to the community feed.'
              : 'Thank you for your feedback. We appreciate your honesty.'}
          </p>

          {rating === 5 && (
            <div
              style={{
                width: '100%',
                background: 'linear-gradient(135deg, #D94628, #1B1B1B)',
                borderRadius: '16px',
                padding: '22px',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <div style={{ position: 'absolute', top: '-20px', right: '-20px', opacity: 0.1 }}>
                <Star size={120} color="#FFFFFF" weight="fill" />
              </div>
              <div style={{ position: 'relative', zIndex: 1 }}>
                <div style={{ display: 'flex', gap: '4px', color: '#fbbf24', marginBottom: '12px' }}>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Star key={i} size={16} weight="fill" />
                  ))}
                </div>
                <h2 style={{ fontSize: '1.28rem', fontFamily: 'var(--font-heading)', color: '#FFFFFF', margin: '0 0 14px 0', lineHeight: 1.3 }}>
                  &ldquo;{content}&rdquo;
                </h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {user?.avatar && (
                    <img src={user.avatar} alt="" style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover' }} />
                  )}
                  <div style={{ fontSize: '0.84rem', color: 'rgba(255,255,255,0.85)' }}>
                    <strong>{user?.name}</strong> on More Community
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <form id="community-review-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-secondary)', marginBottom: '8px' }}>
              Your Rating
            </label>
            <div style={{ display: 'flex', gap: '6px' }}>
              {[1, 2, 3, 4, 5].map((i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Rate ${i} out of 5`}
                  onClick={() => setRating(i)}
                  className="interactive-press"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px' }}
                >
                  <Star
                    size={36}
                    weight={i <= rating ? 'fill' : 'duotone'}
                    color={i <= rating ? '#f59e0b' : 'var(--ink-muted)'}
                  />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-secondary)', marginBottom: '8px' }}>
              What helps first-timers know what to expect? <span style={{ fontWeight: 400, color: 'var(--ink-muted)' }}>(optional)</span>
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
              {NEWCOMER_REVIEW_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className="interactive-press"
                    style={{
                      padding: '6px 11px',
                      borderRadius: '99px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: active ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                      background: active ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                      color: active ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                    }}
                  >
                    {active ? '✓ ' : '+ '}
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="review-feedback-textarea"
              style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-secondary)', marginBottom: '6px' }}
            >
              Your Feedback
            </label>
            <textarea
              id="review-feedback-textarea"
              autoFocus
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="What do you love about this community? Great for nervous newcomers?"
              style={{
                width: '100%',
                background: 'var(--surface-elevated)',
                border: '1px solid var(--hairline-border-strong)',
                borderRadius: '12px',
                padding: '14px',
                color: 'var(--ink-primary)',
                minHeight: '110px',
                fontSize: '0.94rem',
                fontFamily: 'inherit',
                resize: 'vertical',
                outline: 'none',
              }}
              required={selectedTags.length === 0}
            />
          </div>
        </form>
      )}
    </BaseModal>
  );
}
