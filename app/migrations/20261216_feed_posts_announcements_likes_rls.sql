-- Feed posts upgrades: announcement/pinned support, per-user likes table, indexes, and private-community RLS

-- 1. Add missing columns on public.feed_posts
ALTER TABLE public.feed_posts
  ADD COLUMN IF NOT EXISTS is_announcement boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_pinned boolean NOT NULL DEFAULT false;

ALTER TABLE public.feed_posts
  ALTER COLUMN likes SET DEFAULT 0,
  ALTER COLUMN comments SET DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_feed_posts_community_created
  ON public.feed_posts (community_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feed_posts_created
  ON public.feed_posts (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feed_posts_pinned_community
  ON public.feed_posts (community_id, created_at DESC)
  WHERE is_pinned = true;

-- 2. Per-user likes table (cross-device like state & accurate like/unlike counts)
CREATE TABLE IF NOT EXISTS public.feed_post_likes (
  post_id uuid NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_feed_post_likes_user_id
  ON public.feed_post_likes (user_id);

ALTER TABLE public.feed_post_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can see all feed post likes" ON public.feed_post_likes;
DROP POLICY IF EXISTS "Users can like posts" ON public.feed_post_likes;
DROP POLICY IF EXISTS "Users can unlike posts" ON public.feed_post_likes;
DROP POLICY IF EXISTS "Users read own feed post likes" ON public.feed_post_likes;
CREATE POLICY "Users read own feed post likes"
  ON public.feed_post_likes
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())::text
    OR (SELECT public.is_platform_admin())
  );

DROP POLICY IF EXISTS "Users insert own feed post likes" ON public.feed_post_likes;
CREATE POLICY "Users insert own feed post likes"
  ON public.feed_post_likes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Users delete own feed post likes" ON public.feed_post_likes;
CREATE POLICY "Users delete own feed post likes"
  ON public.feed_post_likes
  FOR DELETE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())::text
    OR (SELECT public.is_platform_admin())
  );

-- 3. Tighten feed_posts SELECT RLS so private / invite-only communities stay protected
DROP POLICY IF EXISTS "Anyone can view feed posts" ON public.feed_posts;
DROP POLICY IF EXISTS "Anon read public feed posts" ON public.feed_posts;
DROP POLICY IF EXISTS "Authenticated read accessible feed posts" ON public.feed_posts;

CREATE POLICY "Anon read public feed posts"
  ON public.feed_posts
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.communities c
      WHERE c.id = feed_posts.community_id
        AND c.id <> 'more-leaders-network'
        AND COALESCE(c.is_private, false) = false
        AND lower(COALESCE(c.visibility, 'public')) NOT IN ('private', 'invite-only')
    )
  );

CREATE POLICY "Authenticated read accessible feed posts"
  ON public.feed_posts
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.communities c
      WHERE c.id = feed_posts.community_id
        AND (
          (
            c.id <> 'more-leaders-network'
            AND COALESCE(c.is_private, false) = false
            AND lower(COALESCE(c.visibility, 'public')) NOT IN ('private', 'invite-only')
          )
          OR c.leader_id = (SELECT auth.uid())::text
          OR (SELECT public.is_platform_admin())
          OR EXISTS (
            SELECT 1
            FROM public.community_memberships cm
            WHERE cm.community_id = c.id
              AND cm.user_id = (SELECT auth.uid())::text
              AND lower(COALESCE(cm.role, '')) <> 'pending'
          )
          OR (
            c.id = 'more-leaders-network'
            AND (
              EXISTS (
                SELECT 1
                FROM public.communities lc
                WHERE lc.leader_id = (SELECT auth.uid())::text
              )
              OR EXISTS (
                SELECT 1
                FROM public.community_memberships lcm
                WHERE lcm.user_id = (SELECT auth.uid())::text
                  AND lcm.role = ANY (ARRAY['Leader'::text, 'Co-Leader'::text])
              )
            )
          )
        )
    )
  );
