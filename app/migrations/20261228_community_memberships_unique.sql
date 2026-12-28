-- Ensure ON CONFLICT (community_id, user_id) upserts succeed cleanly in production
-- Verified 0 duplicate (community_id, user_id) pairs before adding constraint.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.community_memberships'::regclass
      AND contype = 'u'
      AND conname = 'community_memberships_community_id_user_id_key'
  ) THEN
    ALTER TABLE public.community_memberships
      ADD CONSTRAINT community_memberships_community_id_user_id_key
      UNIQUE (community_id, user_id);
  END IF;
END $$;

DROP INDEX IF EXISTS public.idx_community_memberships_comm_user;
