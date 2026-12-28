-- Harden RLS across partner_proposals, messages, channels, feed_posts, event_crew_plans/signups, and community_memberships
-- Prevents proposer self-approval, private side-group leaks, cross-club message/feed injection, and private roster leakage.

CREATE OR REPLACE FUNCTION private.is_approved_community_member(p_community_id text, p_uid text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p_uid IS NOT NULL AND (
      public.is_platform_admin()
      OR EXISTS (
        SELECT 1 FROM public.communities c
        WHERE c.id = p_community_id AND c.leader_id = p_uid
      )
      OR EXISTS (
        SELECT 1 FROM public.community_memberships cm
        WHERE cm.community_id = p_community_id
          AND cm.user_id = p_uid
          AND lower(COALESCE(cm.role, '')) <> 'pending'
      )
      OR (
        p_community_id = 'more-leaders-network'
        AND (
          EXISTS (SELECT 1 FROM public.communities lc WHERE lc.leader_id = p_uid)
          OR EXISTS (
            SELECT 1 FROM public.community_memberships lcm
            WHERE lcm.user_id = p_uid AND lcm.role IN ('Leader', 'Co-Leader')
          )
        )
      )
    );
$$;

CREATE OR REPLACE FUNCTION private.can_access_channel(p_community_id text, p_channel_id text, p_uid text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_type text;
  v_creator text;
  v_members text;
BEGIN
  IF p_channel_id IS NULL OR p_channel_id = 'general' THEN
    RETURN true;
  END IF;

  SELECT ch.type INTO v_type
  FROM public.channels ch
  WHERE ch.id = p_channel_id
    AND (p_community_id IS NULL OR ch.community_id = p_community_id)
  LIMIT 1;

  IF v_type IS NULL OR v_type NOT LIKE 'group%' THEN
    RETURN true;
  END IF;

  IF p_uid IS NULL THEN
    RETURN false;
  END IF;

  IF public.is_platform_admin() THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.communities c
    WHERE c.id = p_community_id AND c.leader_id = p_uid
  ) OR EXISTS (
    SELECT 1 FROM public.community_memberships cm
    WHERE cm.community_id = p_community_id
      AND cm.user_id = p_uid
      AND cm.role IN ('Leader', 'Co-Leader')
  ) THEN
    RETURN true;
  END IF;

  IF position('|c=' in v_type) > 0 THEN
    v_creator := split_part(split_part(v_type, '|c=', 2), '|', 1);
    IF v_creator = p_uid THEN
      RETURN true;
    END IF;
  END IF;

  IF position('|m=' in v_type) > 0 THEN
    v_members := split_part(split_part(v_type, '|m=', 2), '|', 1);
    IF p_uid = ANY(string_to_array(v_members, ',')) THEN
      RETURN true;
    END IF;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION private.is_public_or_accessible_community(p_community_id text, p_uid text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.communities c
    WHERE c.id = p_community_id
      AND (
        (
          c.id <> 'more-leaders-network'
          AND COALESCE(c.is_private, false) = false
          AND lower(COALESCE(c.visibility, 'public')) NOT IN ('private', 'invite-only')
        )
        OR private.is_approved_community_member(c.id, p_uid)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.protect_partner_proposals_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_jwt_role text := current_setting('request.jwt.claim.role', true);
  v_uid text := auth.uid()::text;
  v_is_leader boolean := false;
BEGIN
  IF v_jwt_role = 'service_role' OR public.is_platform_admin() THEN
    RETURN NEW;
  END IF;

  IF v_uid IS NOT NULL AND OLD.community_id IS NOT NULL THEN
    SELECT (
      EXISTS (SELECT 1 FROM public.communities c WHERE c.id = OLD.community_id AND c.leader_id = v_uid)
      OR EXISTS (
        SELECT 1 FROM public.community_memberships cm
        WHERE cm.community_id = OLD.community_id AND cm.user_id = v_uid AND cm.role IN ('Leader', 'Co-Leader')
      )
    ) INTO v_is_leader;
  END IF;

  IF v_is_leader THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'withdrawn' THEN
    RAISE EXCEPTION 'Forbidden: Only community leaders can change proposal status';
  END IF;
  IF NEW.monthly_amount IS DISTINCT FROM OLD.monthly_amount
     OR NEW.leader_cut IS DISTINCT FROM OLD.leader_cut
     OR NEW.sponsor_id IS DISTINCT FROM OLD.sponsor_id
     OR NEW.stripe_checkout_session_id IS DISTINCT FROM OLD.stripe_checkout_session_id
     OR NEW.stripe_subscription_id IS DISTINCT FROM OLD.stripe_subscription_id
     OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
     OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
     OR NEW.leader_note IS DISTINCT FROM OLD.leader_note
     OR NEW.community_id IS DISTINCT FROM OLD.community_id
     OR NEW.proposer_user_id IS DISTINCT FROM OLD.proposer_user_id THEN
    RAISE EXCEPTION 'Forbidden: Cannot modify protected proposal fields';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_partner_proposals_privileged ON public.partner_proposals;
CREATE TRIGGER trg_protect_partner_proposals_privileged
  BEFORE UPDATE ON public.partner_proposals
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_partner_proposals_privileged_columns();

DROP POLICY IF EXISTS "Anon read public community messages" ON public.messages;
CREATE POLICY "Anon read public community messages"
  ON public.messages
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.communities c
      WHERE c.id = messages.community_id
        AND c.id <> 'more-leaders-network'
        AND COALESCE(c.is_private, false) = false
        AND lower(COALESCE(c.visibility, 'public')) NOT IN ('private', 'invite-only')
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.channels ch
      WHERE ch.id = messages.channel
        AND ch.community_id = messages.community_id
        AND COALESCE(ch.type, '') LIKE 'group%'
    )
  );

DROP POLICY IF EXISTS "Authenticated read accessible community messages" ON public.messages;
CREATE POLICY "Authenticated read accessible community messages"
  ON public.messages
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_public_or_accessible_community(messages.community_id, (SELECT auth.uid())::text))
    AND (SELECT private.can_access_channel(messages.community_id, messages.channel, (SELECT auth.uid())::text))
  );

DROP POLICY IF EXISTS "Insert own messages" ON public.messages;
CREATE POLICY "Insert own messages"
  ON public.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid())::text = author_id
    AND (SELECT private.is_approved_community_member(messages.community_id, (SELECT auth.uid())::text))
    AND (SELECT private.can_access_channel(messages.community_id, messages.channel, (SELECT auth.uid())::text))
  );

DROP POLICY IF EXISTS "Public Read Channels" ON public.channels;
CREATE POLICY "Public Read Channels"
  ON public.channels
  FOR SELECT
  USING (
    (SELECT private.is_public_or_accessible_community(channels.community_id, (SELECT auth.uid())::text))
    AND (
      COALESCE(channels.type, 'text') NOT LIKE 'group%'
      OR (SELECT private.can_access_channel(channels.community_id, channels.id, (SELECT auth.uid())::text))
    )
  );

DROP POLICY IF EXISTS "Users can insert their own feed posts" ON public.feed_posts;
CREATE POLICY "Users can insert their own feed posts"
  ON public.feed_posts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid())::text = author_id
    AND (SELECT private.is_approved_community_member(feed_posts.community_id, (SELECT auth.uid())::text))
  );

DROP POLICY IF EXISTS "Public read event crew plans" ON public.event_crew_plans;
CREATE POLICY "Public read event crew plans"
  ON public.event_crew_plans
  FOR SELECT
  USING (
    (SELECT private.is_public_or_accessible_community(event_crew_plans.community_id, (SELECT auth.uid())::text))
  );

DROP POLICY IF EXISTS "Public read event crew signups" ON public.event_crew_signups;
CREATE POLICY "Public read event crew signups"
  ON public.event_crew_signups
  FOR SELECT
  USING (
    user_id = (SELECT auth.uid())::text
    OR (SELECT private.is_public_or_accessible_community(event_crew_signups.community_id, (SELECT auth.uid())::text))
  );

DROP POLICY IF EXISTS "Public Read Memberships" ON public.community_memberships;
CREATE POLICY "Public Read Memberships"
  ON public.community_memberships
  FOR SELECT
  USING (
    user_id = (SELECT auth.uid())::text
    OR (SELECT private.is_public_or_accessible_community(community_memberships.community_id, (SELECT auth.uid())::text))
  );

GRANT USAGE ON SCHEMA private TO anon, authenticated;
GRANT EXECUTE ON FUNCTION private.is_approved_community_member(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION private.can_access_channel(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION private.is_public_or_accessible_community(text, text) TO anon, authenticated;
