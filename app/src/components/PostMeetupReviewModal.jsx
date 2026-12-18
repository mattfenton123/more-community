"use client";
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Star, Camera, CalendarBlank as Calendar, Users, CheckCircle as CheckCircle2, Sparkle as Sparkles, CaretRight as ChevronRight } from '@phosphor-icons/react';
import { useAppContext } from '../context/AppContext';
import { useFeed } from '../context/FeedContext';
import { useToast } from './Toast';
import { submitReviewAction } from '../lib/actions';
import { supabase } from '../lib/supabaseClient';
import { getEventPath } from '../lib/eventLinks';
import { getCommunityPath } from '../lib/communityLinks';
import { getCollabCommunityIds } from '../lib/eventCollaboration';
import { isCommunityEligibleForUser } from '../lib/audienceFilter';
import { NEWCOMER_REVIEW_TAGS, encodeReviewWithTags } from '../lib/communityExtras';
import BaseModal from './ui/BaseModal';

const VIBE_TAGS = NEWCOMER_REVIEW_TAGS;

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
  const { user, communities = [], addReview, joinCommunity } = useAppContext();
  const { createFeedPost } = useFeed();
  const { toast } = useToast();

  const [rating, setRating] = useState(5);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [selectedTags, setSelectedTags] = useState([]);
  const [note, setNote] = useState('');
  const [shareToFeed, setShareToFeed] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [joiningCollabId, setJoiningCollabId] = useState(null);
  const [joinedCollabIds, setJoinedCollabIds] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    setRating(5);
    setHoveredRating(0);
    setSelectedTags([]);
    setNote('');
    setShareToFeed(true);
    setIsSubmitting(false);
    setSubmitted(false);
  }, [isOpen, event?.id]);

  if (!isOpen || !event) return null;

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
    const baseBody = trimmedNote || (selectedTags.length === 0 ? `${RATING_LABELS[rating] || 'Great meetup'} at ${event.title}` : '');
    const finalComment = encodeReviewWithTags(baseBody, selectedTags);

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
  const activeStarValue = hoveredRating || rating;

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      closedby={isSubmitting ? 'none' : 'any'}
      preventClose={isSubmitting}
      eyebrow={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
          <Sparkles size={12} /> Post-Meetup Check-In
        </span>
      }
      title={
        showWrapUpStep
          ? submitted
            ? 'Thank you for sharing! 🎉'
            : `Great seeing you at ${event.title}!`
          : `How was ${event.title}?`
      }
      footer={
        showWrapUpStep ? (
          <button
            type="button"
            onClick={onClose}
            className="btn btn-outline interactive-press"
            style={{
              width: '100%',
              padding: '11px',
              minHeight: '44px',
              borderRadius: '12px',
              borderColor: 'var(--hairline-border-strong)',
              color: 'var(--ink-primary)',
              fontWeight: 700,
              fontSize: '0.88rem',
            }}
          >
            Done
          </button>
        ) : (
          <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
            {canAccessEventPhotos && onUploadMedia ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setTimeout(() => onUploadMedia(), 120);
                }}
                className="interactive-press"
                style={{
                  padding: '12px 14px',
                  minHeight: '44px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.82rem',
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
                  minHeight: '44px',
                  borderRadius: '12px',
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-secondary)',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Later
              </button>
            )}
            <button
              type="submit"
              form="post-meetup-review-form"
              disabled={isSubmitting}
              className="btn btn-primary interactive-press"
              style={{
                flex: 1,
                padding: '12px 16px',
                minHeight: '44px',
                borderRadius: '12px',
                fontSize: '0.9rem',
                fontWeight: 800,
                color: '#FFFFFF',
                opacity: isSubmitting ? 0.7 : 1,
              }}
            >
              {isSubmitting ? 'Saving...' : 'Submit Rating'}
            </button>
          </div>
        )
      }
    >
      {showWrapUpStep ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'var(--brand-secondary-soft)',
              border: '1px solid rgba(58, 142, 118, 0.35)',
              color: 'var(--brand-secondary)',
              fontSize: '0.82rem',
              fontWeight: 700,
            }}
          >
            <CheckCircle2 size={15} />
            {submitted
              ? `Your review for ${community?.name || 'this group'} is live.`
              : `You've already reviewed ${community?.name || 'this group'} — thank you!`}
          </div>

          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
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
                  minHeight: '44px',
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
                  minHeight: '44px',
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
                  minHeight: '44px',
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

            {/* Post-Collab Cross-Join Prompt: 1-tap join co-hosting partner clubs */}
            {(() => {
              const allEventClubIds = [
                event?.communityId,
                ...getCollabCommunityIds(event),
              ].filter(Boolean);
              if (allEventClubIds.length < 2) return null;
              const alreadyJoined = new Set([
                ...(user?.joinedCommunities || []),
                ...joinedCollabIds,
              ]);
              const partnerClubsToJoin = allEventClubIds
                .map((cid) => communities.find((c) => c.id === cid))
                .filter(
                  (c) =>
                    c &&
                    !alreadyJoined.has(c.id) &&
                    isCommunityEligibleForUser(c, user, { strictForUnknownGender: false })
                );
              if (partnerClubsToJoin.length === 0) return null;
              return (
                <div
                  style={{
                    marginTop: '4px',
                    padding: '12px',
                    borderRadius: '14px',
                    background: 'var(--surface-elevated)',
                    border: '1.5px solid rgba(235, 87, 56, 0.3)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
                    🤝 Enjoyed meeting our co-hosts? Join in 1 tap:
                  </div>
                  {partnerClubsToJoin.map((pc) => {
                    const isBusy = joiningCollabId === pc.id;
                    return (
                      <div
                        key={pc.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          padding: '8px 10px',
                          borderRadius: '10px',
                          background: 'var(--surface-card)',
                          border: '1px solid var(--hairline-border)',
                        }}
                      >
                        <div
                          onClick={() => {
                            onClose();
                            router.push(getCommunityPath(pc, communities));
                          }}
                          style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1, cursor: 'pointer' }}
                        >
                          {(pc.logo_url || pc.image || pc.cover_image) && (
                            <img
                              src={pc.logo_url || pc.image || pc.cover_image}
                              alt={pc.name}
                              style={{ width: '30px', height: '30px', borderRadius: '8px', objectFit: pc.logo_url ? 'contain' : 'cover', background: pc.logo_url ? '#ffffff' : 'transparent', flexShrink: 0 }}
                            />
                          )}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--ink-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {pc.name}
                            </div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
                              Co-host · {pc.members ?? pc.member_count ?? 1} members
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            if (!user?.id || typeof joinCommunity !== 'function') {
                              onClose();
                              router.push(getCommunityPath(pc, communities));
                              return;
                            }
                            setJoiningCollabId(pc.id);
                            try {
                              await joinCommunity(pc.id);
                              setJoinedCollabIds((prev) => [...prev, pc.id]);
                              toast.success(`Joined ${pc.name}! 🎉`, 'Welcome to the community — you will now see their upcoming sessions.');
                            } catch (err) {
                              toast.error('Could not join', err?.message || 'Please open the club page to join.');
                            } finally {
                              setJoiningCollabId(null);
                            }
                          }}
                          className="btn btn-primary interactive-press"
                          style={{ padding: '6px 12px', borderRadius: '99px', fontSize: '0.75rem', fontWeight: 800, color: '#FFFFFF', whiteSpace: 'nowrap' }}
                        >
                          {isBusy ? 'Joining...' : '+ Join Club'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      ) : (
        <form id="post-meetup-review-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
            Takes 10 seconds — your quick rating helps new people feel confident joining <strong>{community?.name || 'this group'}</strong>.
          </p>

          {/* Star Selector with gentle hover/press scale */}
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
            <div style={{ display: 'flex', gap: '6px' }} onMouseLeave={() => setHoveredRating(0)}>
              {[1, 2, 3, 4, 5].map((starVal) => {
                const filled = starVal <= activeStarValue;
                const isHovered = starVal === hoveredRating;
                return (
                  <button
                    key={starVal}
                    type="button"
                    onClick={() => setRating(starVal)}
                    onMouseEnter={() => setHoveredRating(starVal)}
                    aria-label={`Rate ${starVal} out of 5`}
                    className="interactive-press"
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '4px',
                      transform: isHovered ? 'scale(1.14)' : 'scale(1)',
                      transition: 'transform 140ms var(--ease-spring)',
                    }}
                  >
                    <Star
                      size={34}
                      weight={filled ? 'fill' : 'duotone'}
                      color={filled ? '#f59e0b' : 'var(--ink-muted)'}
                    />
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
              {RATING_LABELS[activeStarValue]}
            </div>
          </div>

          {/* 1-Tap Vibe Chips */}
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '7px' }}>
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
                      padding: '7px 12px',
                      borderRadius: '999px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: active ? 'var(--brand-accent)' : 'var(--surface-elevated)',
                      color: active ? '#FFFFFF' : 'var(--ink-secondary)',
                      border: active ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                    }}
                  >
                    {active ? '✓ ' : ''}
                    {tag}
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
                fontSize: '0.88rem',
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
                alignItems: 'flex-start',
                gap: '9px',
                fontSize: '0.8rem',
                color: 'var(--ink-secondary)',
                cursor: 'pointer',
                lineHeight: 1.4,
              }}
            >
              <input
                type="checkbox"
                checked={shareToFeed}
                onChange={(e) => setShareToFeed(e.target.checked)}
                style={{ marginTop: '2px' }}
              />
              <span>Also share this shout-out publicly in the club feed</span>
            </label>
          )}
        </form>
      )}
    </BaseModal>
  );
}
