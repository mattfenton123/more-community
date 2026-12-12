import React, { useState, useEffect } from 'react';
import { PaperPlaneRight as Send, Trash as Trash2, Flag, Image as ImageIcon, Smiley as Smile } from '@phosphor-icons/react';
import { useRouter as useNavigate } from 'next/navigation';
import { supabase } from '../lib/supabaseClient';
import { useAppContext } from '../context/AppContext';
import { useFeed } from '../context/FeedContext';
import { useToast } from './Toast';
import { getCommentsAction, reportMemberAction } from '../lib/actions';
import dynamic from 'next/dynamic';

const EmojiPicker = dynamic(() => import('emoji-picker-react'), { ssr: false });

export default function InlineComments({ post }) {
  const navigate = useNavigate();
  const { users, user, communities, uploadImage, theme } = useAppContext();
  const { deleteComment, createFeedComment } = useFeed();
  const { toast } = useToast();
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [newCommentImage, setNewCommentImage] = useState(null);
  const [newCommentPreviewUrl, setNewCommentPreviewUrl] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [reportingCommentId, setReportingCommentId] = useState(null);
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  const isLightTheme =
    theme === 'light' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: light)').matches);

  useEffect(() => {
    if (!newCommentImage) {
      setNewCommentPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(newCommentImage);
    setNewCommentPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [newCommentImage]);

  const onEmojiClick = (emojiObject) => {
    setNewComment(prev => prev + emojiObject.emoji);
    setShowEmojiPicker(false);
  };

  useEffect(() => {
    if (!post) return;
    setIsLoading(true);
    
    // Fetch initial comments
    const fetchComments = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const data = await getCommentsAction(post.id, post.communityId, session?.access_token);
        if (data) setComments(data);
      } catch (e) {
        console.error("Failed to load comments", e);
      }
      setIsLoading(false);
    };
    
    fetchComments();
    
    // Subscribe to new comments
    const sub = supabase.channel('comments:' + post.id)
      .on('postgres_changes', { 
        event: 'INSERT', 
        schema: 'public', 
        table: 'messages',
        filter: `channel=eq.${post.id}`
      }, payload => {
        setComments(prev => (prev.some(c => c.id === payload.new.id) ? prev : [...prev, payload.new]));
      })
      .subscribe();
      
    return () => supabase.removeChannel(sub);
  }, [post]);

  if (!post) return null;

  const postCommunity = post.communityId ? communities.find(c => c.id === post.communityId) : null;
  const canModeratePost = Boolean(
    user?.id && (
      user.isAdmin ||
      postCommunity?.leader_id === user.id ||
      postCommunity?.creator_id === user.id ||
      (post.communityId && user.ledCommunities?.includes(post.communityId))
    )
  );

  const handleReportComment = async (comment) => {
    if (!user?.id) {
      toast.info('Sign in required', 'Please sign in to report a comment.');
      setReportingCommentId(null);
      return;
    }
    setIsSubmittingReport(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in again to submit a report.');
      const snippet = String(comment.text || '').trim().slice(0, 140);
      await reportMemberAction(
        comment.author_id,
        post.communityId || 'feed',
        `Reported comment on post ${post.id}: "${snippet || '(image comment)'}"`,
        session.access_token
      );
      toast.success('Report Submitted', 'Our moderation team has received your report.');
      setReportingCommentId(null);
    } catch (err) {
      toast.error('Could Not Report', err?.message || 'Please try again.');
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if ((!newComment.trim() && !newCommentImage) || isSubmitting) return;
    
    setIsSubmitting(true);
    try {
      let mediaUrl = null;
      if (newCommentImage) {
        mediaUrl = await uploadImage(newCommentImage, 'comments');
      }
      await createFeedComment(post.id, newComment, post.communityId, mediaUrl);
      setNewComment('');
      setNewCommentImage(null);
    } catch (err) {
      console.error(err);
      toast.error('Could Not Post Comment', err?.message || 'Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{
      background: 'var(--surface-card)',
      borderTop: '1px solid var(--hairline-border)',
      display: 'flex',
      flexDirection: 'column'
    }}>
      {/* Comments List */}
      <div style={{
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        maxHeight: '400px',
        overflowY: 'auto'
      }}>
        {isLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '4px 0' }} aria-busy="true" aria-label="Loading comments">
            <div className="skeleton skeleton-chat-bubble left" style={{ height: '42px' }} />
            <div className="skeleton skeleton-chat-bubble left" style={{ height: '36px', width: '58%' }} />
          </div>
        ) : comments.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--ink-muted)', fontSize: '0.85rem', padding: '12px 0' }}>
            No comments yet. Be the first to reply!
          </div>
        ) : (
          comments.map(comment => {
            const author = users.find(u => u.id === comment.author_id) || { name: 'Unknown User', avatar: '/images/default-avatar.svg' };
            const isReportingThis = reportingCommentId === comment.id;
            return (
              <div key={comment.id} style={{ display: 'flex', gap: '10px' }}>
                <img onClick={() => navigate.push(`/profile/${author.id}`)} src={author.avatar} alt="" style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover', marginTop: '2px', cursor: 'pointer' }} />
                <div style={{ flex: 1, background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', padding: '10px 14px', borderRadius: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
                      <span onClick={() => navigate.push(`/profile/${author.id}`)} style={{ fontWeight: '600', color: 'var(--ink-primary)', fontSize: '0.85rem', cursor: 'pointer' }}>{author.name}</span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
                        {new Date(comment.created_at).toLocaleDateString()}{comment.timestamp ? ` at ${comment.timestamp}` : ''}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {(canModeratePost || comment.author_id === user?.id) && (
                        <button
                          type="button"
                          aria-label="Delete comment"
                          title="Delete comment"
                          onClick={() => deleteComment(comment.id, post.id)}
                          className="interactive-press"
                          style={{ background: 'none', border: 'none', color: 'var(--red-400)', cursor: 'pointer', padding: '4px', opacity: 0.85 }}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                      {comment.author_id !== user?.id && (
                        <button
                          type="button"
                          aria-label="Report comment"
                          title="Report comment"
                          onClick={() => setReportingCommentId(isReportingThis ? null : comment.id)}
                          className="interactive-press"
                          style={{ background: 'none', border: 'none', color: isReportingThis ? 'var(--brand-accent)' : 'var(--ink-muted)', cursor: 'pointer', padding: '4px', opacity: 0.85 }}
                        >
                          <Flag size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                  <div style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', marginTop: '2px', lineHeight: '1.4' }}>
                    {comment.text}
                  </div>
                  {comment.media_url && (
                    <div style={{ marginTop: '8px', borderRadius: '12px', overflow: 'hidden' }}>
                      <img src={comment.media_url} alt="Comment media" style={{ width: '100%', maxHeight: '150px', objectFit: 'cover' }} />
                    </div>
                  )}
                  {isReportingThis && (
                    <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--hairline-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>Report this comment to moderators?</span>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => setReportingCommentId(null)}
                          disabled={isSubmittingReport}
                          style={{ padding: '4px 10px', borderRadius: '8px', background: 'transparent', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-secondary)', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReportComment(comment)}
                          disabled={isSubmittingReport}
                          style={{ padding: '4px 10px', borderRadius: '8px', background: 'var(--red-500)', border: 'none', color: '#FFFFFF', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                          {isSubmittingReport ? 'Reporting...' : 'Report'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Input Area */}
      {newCommentPreviewUrl && (
        <div style={{ padding: '0 16px 8px' }}>
          <div style={{ position: 'relative', display: 'inline-block' }}>
            <img src={newCommentPreviewUrl} alt="Preview" style={{ height: '50px', borderRadius: '8px', objectFit: 'cover' }} />
            <button type="button" aria-label="Remove image" onClick={() => setNewCommentImage(null)} style={{ position: 'absolute', top: '-6px', right: '-6px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-primary)', width: '18px', height: '18px', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px' }}>✕</button>
          </div>
        </div>
      )}
      <form onSubmit={handleSubmit} style={{
        padding: '12px 16px',
        borderTop: '1px solid var(--hairline-border)',
        display: 'flex',
        gap: '8px',
        alignItems: 'center'
      }}>
        <label aria-label="Attach image" style={{
          cursor: 'pointer',
          color: 'var(--ink-muted)',
          padding: '6px',
          display: 'flex',
          alignItems: 'center'
        }}>
          <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => setNewCommentImage(e.target.files?.[0] || null)} />
          <ImageIcon size={18} />
        </label>
        <div style={{ position: 'relative' }}>
          <button type="button" aria-label="Toggle emoji picker" onClick={() => setShowEmojiPicker(!showEmojiPicker)} className="interactive-press" style={{ background: 'none', border: 'none', color: showEmojiPicker ? 'var(--brand-accent)' : 'var(--ink-muted)', padding: '6px', cursor: 'pointer', display: 'flex' }}>
            <Smile size={18} />
          </button>
          {showEmojiPicker && (
            <div style={{ position: 'absolute', bottom: '40px', left: '0', zIndex: 100 }}>
              <EmojiPicker onEmojiClick={onEmojiClick} theme={isLightTheme ? 'light' : 'dark'} width={300} height={400} />
            </div>
          )}
        </div>
        <input
          type="text"
          value={newComment}
          onChange={e => setNewComment(e.target.value)}
          placeholder="Write a comment..."
          style={{
            flex: 1,
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border-strong)',
            borderRadius: '20px',
            padding: '8px 14px',
            color: 'var(--ink-primary)',
            outline: 'none',
            fontSize: '0.9rem'
          }}
        />
        <button 
          type="submit" 
          aria-label="Send comment"
          disabled={(!newComment.trim() && !newCommentImage) || isSubmitting}
          className="interactive-press"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            background: (newComment.trim() || newCommentImage) ? 'var(--brand-accent)' : 'transparent',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: (newComment.trim() || newCommentImage) ? '#FFFFFF' : 'var(--ink-muted)',
            cursor: (newComment.trim() || newCommentImage) ? 'pointer' : 'default',
            transition: 'all 0.2s'
          }}
        >
          {isSubmitting ? <div className="spinner" style={{ width: '14px', height: '14px', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#FFFFFF', borderRadius: '50%', animation: 'spin 1s linear infinite' }} /> : <Send size={14} style={{ marginLeft: '2px' }} />}
        </button>
      </form>
    </div>
  );
}
