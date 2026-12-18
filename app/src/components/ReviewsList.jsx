import { useState, useMemo } from 'react';
import { Star, Trash as Trash2, CheckCircle as CheckCircle2 } from '@phosphor-icons/react';
import { useAppContext } from '../context/AppContext';
import { useToast } from './Toast';
import { resolveUserAvatar } from '../lib/avatar';
import { parseReviewContent, isVerifiedCommunityAttendee } from '../lib/communityExtras';

export default function ReviewsList({ communityId, onAddReview, canReview = true }) {
  const { reviews, users, user, events = [], eventRsvps = {}, deleteReview } = useAppContext();
  const { toast } = useToast();
  const [deletingId, setDeletingId] = useState(null);

  const handleDeleteReview = async (reviewId) => {
    if (typeof deleteReview !== 'function') return;
    if (typeof window !== 'undefined' && !window.confirm('Delete this review permanently?')) return;
    setDeletingId(reviewId);
    try {
      await deleteReview(reviewId);
      toast.success('Review Deleted', 'The review has been removed.');
    } catch (err) {
      toast.error('Could not delete review', err?.message || 'Please try again.');
    } finally {
      setDeletingId(null);
    }
  };
  
  // Filter and sort reviews
  const communityReviews = useMemo(
    () =>
      (reviews || [])
        .filter((r) => r.target_id === communityId && r.target_type === 'community')
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at)),
    [reviews, communityId]
  );

  // Aggregate Newcomer Vibe Tags across reviews ("What First-Timers Say")
  const topVibeTags = useMemo(() => {
    const counts = {};
    communityReviews.forEach((r) => {
      const { tags } = parseReviewContent(r.comment || r.content || '');
      tags.forEach((t) => {
        counts[t] = (counts[t] || 0) + 1;
      });
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [communityReviews]);

  // Calculate stats
  const totalReviews = communityReviews.length;
  const averageRating = totalReviews > 0 
    ? (communityReviews.reduce((acc, r) => acc + r.rating, 0) / totalReviews).toFixed(1)
    : '0.0';

  const ratingCounts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  communityReviews.forEach(r => ratingCounts[r.rating]++);

  return (
    <div style={{ marginBottom: '32px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ fontSize: '1.2rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', margin: '0 0 4px 0' }}>Reviews</h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', margin: 0 }}>Real feedback &amp; verified check-ins from members</p>
        </div>
        {canReview ? (
          <button 
            onClick={onAddReview}
            className="btn btn-primary interactive-press" 
            style={{ padding: '8px 16px', fontSize: '0.85rem', borderRadius: '12px', color: '#FFFFFF' }}
          >
            Leave a Review
          </button>
        ) : (
          <span
            title="Attend a session to unlock verified reviews"
            style={{ fontSize: '0.74rem', fontWeight: 700, padding: '6px 11px', borderRadius: '99px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', color: 'var(--ink-muted)' }}
          >
            ✓ Verified attendees only
          </span>
        )}
      </div>

      {/* Stats Breakdown */}
      {totalReviews > 0 ? (
        <div className="review-stats-card" style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px', padding: '18px 20px', marginBottom: '18px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', gap: '24px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ textAlign: 'center', minWidth: '96px' }}>
              <div style={{ fontSize: '2.8rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', lineHeight: 1 }}>{averageRating}</div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '2px', color: '#f59e0b', margin: '8px 0' }}>
                {[1, 2, 3, 4, 5].map(i => (
                  <Star key={i} size={15} weight={i <= Math.round(Number(averageRating)) ? 'fill' : 'duotone'} />
                ))}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>{totalReviews} {totalReviews === 1 ? 'Review' : 'Reviews'}</div>
            </div>
            
            <div style={{ flex: 1, minWidth: '180px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
              {[5, 4, 3, 2, 1].map(stars => {
                const count = ratingCounts[stars];
                const pct = totalReviews > 0 ? (count / totalReviews) * 100 : 0;
                return (
                  <div key={stars} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)', width: '44px' }}>{stars} Stars</div>
                    <div style={{ flex: 1, height: '8px', background: 'var(--surface-elevated)', borderRadius: '4px', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: 'var(--brand-accent)', borderRadius: '4px' }} />
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', width: '30px', textAlign: 'right' }}>{pct > 0 ? `${Math.round(pct)}%` : ''}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Airbnb-style "What First-Timers Say" Structured Tag Summary */}
          {topVibeTags.length > 0 && (
            <div style={{ paddingTop: '12px', borderTop: '1px solid var(--hairline-border)' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-muted)', marginBottom: '8px' }}>
                What First-Timers &amp; Members Highlight
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {topVibeTags.map(([tag, count]) => (
                  <span
                    key={tag}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '5px 10px',
                      borderRadius: '99px',
                      background: 'rgba(16, 185, 129, 0.1)',
                      border: '1px solid rgba(16, 185, 129, 0.28)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#10b981',
                    }}
                  >
                    ✓ {tag} <span style={{ opacity: 0.8 }}>({count})</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div style={{ padding: '32px', textAlign: 'center', background: 'var(--surface-card)', borderRadius: '16px', border: '1px dashed var(--hairline-border-strong)', marginBottom: '24px' }}>
          <Star size={32} color="var(--ink-muted)" style={{ margin: '0 auto 12px' }} />
          <p style={{ color: 'var(--ink-secondary)', margin: '0 0 12px 0' }}>No reviews yet. Be the first to share what newcomers can expect!</p>
        </div>
      )}

      {/* Review Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {communityReviews.map(review => {
          const author = users.find(u => u.id === review.user_id) || { name: 'Community Member' };
          const { body, tags } = parseReviewContent(review.comment || review.content || '');
          const isVerified = isVerifiedCommunityAttendee(review.user_id, communityId, events, eventRsvps);
          return (
            <div key={review.id} className="review-card" style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '16px', padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '11px', alignItems: 'center' }}>
                  <img src={resolveUserAvatar(author, author.name)} alt={author.name} style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover' }} />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '0.92rem' }}>{author.name}</span>
                      {isVerified && (
                        <span
                          title="Verified by check-in or past attendance at this community"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            fontSize: '0.66rem',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: '99px',
                            background: 'rgba(16, 185, 129, 0.14)',
                            border: '1px solid rgba(16, 185, 129, 0.34)',
                            color: '#10b981',
                          }}
                        >
                          <CheckCircle2 size={11} weight="fill" /> Verified Attendee
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                      {new Date(review.created_at).toLocaleDateString('en-GB', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ display: 'flex', gap: '2px', color: '#f59e0b' }}>
                    {[1, 2, 3, 4, 5].map(i => (
                      <Star key={i} size={14} weight={i <= review.rating ? 'fill' : 'duotone'} />
                    ))}
                  </div>
                  {(user?.id === review.user_id || user?.isAdmin) && (
                    <button
                      type="button"
                      disabled={deletingId === review.id}
                      onClick={() => handleDeleteReview(review.id)}
                      aria-label="Delete review"
                      title="Delete review"
                      style={{
                        background: 'rgba(239,68,68,0.1)',
                        border: '1px solid rgba(239,68,68,0.28)',
                        color: '#f87171',
                        borderRadius: '8px',
                        padding: '4px 7px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
              {body && (
                <p style={{ color: 'var(--ink-primary)', fontSize: '0.92rem', lineHeight: 1.58, margin: 0 }}>
                  {body}
                </p>
              )}
              {tags.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: body ? '10px' : 0 }}>
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      style={{
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        padding: '3px 9px',
                        borderRadius: '99px',
                        background: 'var(--surface-elevated)',
                        border: '1px solid var(--hairline-border-strong)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      ✓ {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
