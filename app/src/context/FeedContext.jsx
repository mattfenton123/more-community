"use client";
import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from './AuthContext';
import { useAppContext } from './AppContext';
import {
  createFeedPostAction,
  toggleFeedPostLikeAction,
  createFeedPostCommentAction,
  deleteFeedPostAction,
  deleteCommentAction,
  getUserLikesAction,
} from '../lib/actions';

const FeedContext = createContext({});

function mapFeedPostRow(post, likedSet = new Set()) {
  const createdAt = post.created_at || post.createdAt || new Date().toISOString();
  const isAnnouncement = Boolean(post.is_announcement ?? post.isAnnouncement);
  const isPinned = Boolean(post.is_pinned ?? post.isPinned);
  return {
    id: post.id,
    communityId: post.community_id ?? post.communityId,
    authorId: post.author_id ?? post.authorId,
    text: post.text || '',
    media: post.media || null,
    likes: Number(post.likes || 0),
    comments: Number(post.comments || 0),
    liked: likedSet.has(post.id),
    is_announcement: isAnnouncement,
    isAnnouncement,
    is_pinned: isPinned,
    isPinned,
    postType: post.post_type || post.postType || null,
    createdAt,
    timestamp: createdAt,
  };
}

export function FeedProvider({ children }) {
  const { authUser } = useAuth();
  const { user } = useAppContext();
  const [feedPosts, setFeedPosts] = useState([]);
  const [isFeedLoading, setIsFeedLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchFeedData = async () => {
      setIsFeedLoading(true);
      try {
        const { data } = await supabase
          .from('feed_posts')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100);

        if (!active) return;

        let localLikes = [];
        try {
          localLikes = JSON.parse(localStorage.getItem('user_likes') || '[]');
          if (!Array.isArray(localLikes)) localLikes = [];
        } catch {
          localLikes = [];
        }

        const postIds = (data || []).map((p) => p.id);
        let serverLikes = null;
        if (authUser?.id && postIds.length > 0) {
          try {
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.access_token) {
              serverLikes = await getUserLikesAction(postIds, authUser.id, session.access_token);
            }
          } catch {
            serverLikes = null;
          }
        }

        if (!active) return;

        const likedList = Array.isArray(serverLikes) ? serverLikes : localLikes;
        if (Array.isArray(serverLikes)) {
          try {
            localStorage.setItem('user_likes', JSON.stringify(serverLikes));
          } catch {}
        }
        const likedSet = new Set(likedList);

        if (data) {
          setFeedPosts(data.map((post) => mapFeedPostRow(post, likedSet)));
        }
      } catch (err) {
        console.error('Feed fetch error:', err);
      } finally {
        if (active) setIsFeedLoading(false);
      }
    };

    fetchFeedData();

    // Realtime Subscriptions (INSERT, UPDATE, DELETE)
    const subFeed = supabase
      .channel('feed:posts')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'feed_posts' }, (payload) => {
        setFeedPosts((prev) => {
          if (prev.some((p) => p.id === payload.new.id)) return prev;
          return [mapFeedPostRow(payload.new), ...prev];
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'feed_posts' }, (payload) => {
        setFeedPosts((prev) =>
          prev.map((p) =>
            p.id === payload.new.id
              ? {
                  ...p,
                  text: payload.new.text ?? p.text,
                  media: payload.new.media !== undefined ? payload.new.media : p.media,
                  likes: Number(payload.new.likes ?? p.likes ?? 0),
                  comments: Number(payload.new.comments ?? p.comments ?? 0),
                  is_announcement: Boolean(payload.new.is_announcement ?? p.is_announcement),
                  isAnnouncement: Boolean(payload.new.is_announcement ?? p.isAnnouncement),
                  is_pinned: Boolean(payload.new.is_pinned ?? p.is_pinned),
                  isPinned: Boolean(payload.new.is_pinned ?? p.isPinned),
                }
              : p
          )
        );
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'feed_posts' }, (payload) => {
        if (!payload.old?.id) return;
        setFeedPosts((prev) => prev.filter((p) => p.id !== payload.old.id));
      })
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(subFeed);
    };
  }, [authUser?.id, user?.id]);

  const createFeedPost = async (communityId, text, media = null, isAnnouncement = false, isPinned = false) => {
    if (!user?.id) throw new Error('Please sign in to post.');
    try {
      const sessionResponse = await supabase.auth.getSession();
      const token = sessionResponse.data.session?.access_token;
      const result = await createFeedPostAction(
        communityId,
        user.id,
        text,
        media,
        isAnnouncement,
        isPinned,
        token
      );
      if (result && result.error) throw new Error(result.error);
      const newPost = mapFeedPostRow(result.data);
      setFeedPosts((prev) => (prev.some((p) => p.id === newPost.id) ? prev : [newPost, ...prev]));
      return newPost;
    } catch (err) {
      console.error(err);
      throw err;
    }
  };

  const likeFeedPost = async (postId) => {
    if (!user?.id) return;
    const post = feedPosts.find((p) => p.id === postId);
    if (!post) return;

    const wasLiked = Boolean(post.liked);
    const nextLiked = !wasLiked;
    const delta = nextLiked ? 1 : -1;

    // Optimistic update
    setFeedPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, likes: Math.max(0, (p.likes || 0) + delta), liked: nextLiked }
          : p
      )
    );

    const syncLocalLikes = (likedNow) => {
      try {
        const currentLikes = JSON.parse(localStorage.getItem('user_likes') || '[]');
        const safe = Array.isArray(currentLikes) ? currentLikes : [];
        const updated = likedNow
          ? Array.from(new Set([...safe, postId]))
          : safe.filter((id) => id !== postId);
        localStorage.setItem('user_likes', JSON.stringify(updated));
      } catch {}
    };
    syncLocalLikes(nextLiked);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const result = await toggleFeedPostLikeAction(postId, user.id, nextLiked, session?.access_token);
      if (result && result.error) throw new Error(result.error);
      if (result && typeof result.likes === 'number') {
        setFeedPosts((prev) =>
          prev.map((p) =>
            p.id === postId ? { ...p, likes: result.likes, liked: Boolean(result.liked) } : p
          )
        );
        syncLocalLikes(Boolean(result.liked));
      }
    } catch (err) {
      console.error(err);
      // Revert on failure
      setFeedPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, likes: Math.max(0, (p.likes || 0) - delta), liked: wasLiked }
            : p
        )
      );
      syncLocalLikes(wasLiked);
    }
  };

  const createFeedComment = async (postId, text, communityId, mediaUrl = null) => {
    if (!user?.id || (!text.trim() && !mediaUrl)) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const result = await createFeedPostCommentAction(
        postId,
        communityId,
        user.id,
        text,
        mediaUrl,
        session?.access_token
      );
      if (result && result.error) throw new Error(result.error);
      setFeedPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, comments: (p.comments || 0) + 1 } : p))
      );
    } catch (err) {
      console.error(err);
      throw err;
    }
  };

  const deleteFeedPost = async (postId) => {
    if (!user?.id) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      await deleteFeedPostAction(postId, session?.access_token);
      setFeedPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (err) {
      console.error(err);
      throw err;
    }
  };

  const deleteComment = async (commentId, postId) => {
    if (!user?.id) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      await deleteCommentAction(commentId, postId, session?.access_token);
      setFeedPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, comments: Math.max(0, (p.comments || 0) - 1) } : p
        )
      );
    } catch (err) {
      console.error(err);
      throw err;
    }
  };

  return (
    <FeedContext.Provider
      value={{
        feedPosts,
        isFeedLoading,
        createFeedPost,
        likeFeedPost,
        createFeedComment,
        deleteFeedPost,
        deleteComment,
      }}
    >
      {children}
    </FeedContext.Provider>
  );
}

export const useFeed = () => useContext(FeedContext);
