-- Pre-launch security hardening & content hygiene (Phase 1 — zero-downtime)
-- 1. Backfill guest/subscriber emails into private.user_email_index and scrub PII from public.users
-- 2. Add least-privilege SECURITY DEFINER RPCs for private user/community fields & service-role guest email lookups
-- 3. Restrict public.messages SELECT RLS so private/invite-only communities require membership/leadership
-- 4. Mark more-leaders-network private and fix live venue/event title typos

-- ── 1. Backfill private.user_email_index before scrubbing public.users ────────
INSERT INTO private.user_email_index (email_normalized, user_id, updated_at)
SELECT DISTINCT ON (lower(trim(extracted)))
  lower(trim(extracted)),
  u.id,
  now()
FROM (
  SELECT id, private.extract_guest_email(bio, interests) AS extracted
  FROM public.users
  WHERE id LIKE 'guest_%' OR id LIKE 'sub_%'
) u
WHERE u.extracted IS NOT NULL AND u.extracted <> ''
ON CONFLICT (email_normalized) DO NOTHING;

-- Scrub plaintext emails from public.users.bio and public.users.interests
DO $$
DECLARE
  rec RECORD;
  item TEXT;
  new_interests TEXT[];
  meta_json JSONB;
  cleaned_meta JSONB;
  cleaned_bio TEXT;
BEGIN
  FOR rec IN
    SELECT id, bio, interests
    FROM public.users
    WHERE coalesce(bio, '') ~* '\[Email\s*:'
       OR EXISTS (
         SELECT 1
         FROM unnest(coalesce(interests, ARRAY[]::text[])) AS i
         WHERE lower(i) LIKE 'email:%'
            OR (i LIKE '__profile_meta:%' AND (i ILIKE '%"guest_email"%' OR i ILIKE '%"invited_by"%'))
       )
  LOOP
    cleaned_bio := trim(regexp_replace(coalesce(rec.bio, ''), '\[Email\s*:[^\]]*\]\s*', '', 'gi'));
    new_interests := ARRAY[]::text[];

    IF rec.interests IS NOT NULL THEN
      FOREACH item IN ARRAY rec.interests LOOP
        IF item IS NULL THEN
          CONTINUE;
        ELSIF lower(item) LIKE 'email:%' THEN
          CONTINUE;
        ELSIF item LIKE '__profile_meta:%' THEN
          BEGIN
            meta_json := substring(item FROM 16)::jsonb;
            cleaned_meta := meta_json - 'guest_email' - 'invited_by';
            IF cleaned_meta <> '{}'::jsonb THEN
              new_interests := array_append(new_interests, '__profile_meta:' || cleaned_meta::text);
            END IF;
          EXCEPTION WHEN others THEN
            -- Keep untouched only if no email address appears inside
            IF position('@' IN item) = 0 THEN
              new_interests := array_append(new_interests, item);
            END IF;
          END;
        ELSE
          new_interests := array_append(new_interests, item);
        END IF;
      END LOOP;
    END IF;

    UPDATE public.users
    SET bio = cleaned_bio,
        interests = new_interests
    WHERE id = rec.id;
  END LOOP;
END $$;

-- ── 2. Service-role-only guest email helpers (private.user_email_index) ───────
CREATE OR REPLACE FUNCTION public.register_guest_email(p_user_id text, p_email text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_email text;
  v_owner text;
BEGIN
  IF p_user_id IS NULL OR NOT (p_user_id LIKE 'guest_%' OR p_user_id LIKE 'sub_%') THEN
    RETURN;
  END IF;

  v_email := lower(trim(coalesce(p_email, '')));
  IF v_email = '' OR position('@' IN v_email) <= 1 THEN
    RETURN;
  END IF;

  SELECT user_id INTO v_owner
  FROM private.user_email_index
  WHERE email_normalized = v_email;

  IF v_owner IS NOT NULL AND v_owner <> p_user_id THEN
    RAISE EXCEPTION 'Duplicate email address: % already belongs to another user', v_email
      USING ERRCODE = '23505';
  END IF;

  INSERT INTO private.user_email_index (email_normalized, user_id, updated_at)
  VALUES (v_email, p_user_id, now())
  ON CONFLICT (email_normalized) DO UPDATE
    SET updated_at = now()
    WHERE private.user_email_index.user_id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.register_guest_email(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_guest_email(text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_user_email_by_id(p_user_id text)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT uei.email_normalized
  FROM private.user_email_index uei
  WHERE uei.user_id = p_user_id
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_user_email_by_id(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_email_by_id(text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_indexed_user_emails()
RETURNS TABLE (user_id text, email text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT uei.user_id, uei.email_normalized AS email
  FROM private.user_email_index uei;
$$;

REVOKE ALL ON FUNCTION public.get_indexed_user_emails() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_indexed_user_emails() TO service_role;

-- ── 3. Authenticated caller-scoped private field RPCs ─────────────────────────
CREATE OR REPLACE FUNCTION public.get_my_private_user_fields()
RETURNS TABLE (id text, dob text, calendar_token text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.id, u.dob, u.calendar_token
  FROM public.users u
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND u.id = (SELECT auth.uid())::text
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_my_private_user_fields() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_private_user_fields() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_led_community_secrets()
RETURNS TABLE (
  id text,
  invite_code text,
  calendar_token text,
  stripe_account_id text,
  insurance_policy_number text,
  contact_email text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    c.id,
    c.invite_code,
    c.calendar_token,
    c.stripe_account_id,
    c.insurance_policy_number,
    c.contact_email
  FROM public.communities c
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND (
      c.leader_id = (SELECT auth.uid())::text
      OR public.is_platform_admin()
      OR EXISTS (
        SELECT 1
        FROM public.community_memberships cm
        WHERE cm.community_id = c.id
          AND cm.user_id = (SELECT auth.uid())::text
          AND cm.role IN ('Leader', 'Co-Leader')
      )
    );
$$;

REVOKE ALL ON FUNCTION public.get_my_led_community_secrets() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_led_community_secrets() TO authenticated;

-- ── 4. Indexes + Private Community Messages RLS Hardening ─────────────────────
CREATE INDEX IF NOT EXISTS idx_messages_community_id
  ON public.messages (community_id);

CREATE INDEX IF NOT EXISTS idx_community_memberships_comm_user
  ON public.community_memberships (community_id, user_id);

DROP POLICY IF EXISTS "Public Read Messages" ON public.messages;
DROP POLICY IF EXISTS "Read messages in accessible communities" ON public.messages;

CREATE POLICY "Read messages in accessible communities"
  ON public.messages
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.communities c
      WHERE c.id = messages.community_id
        AND (
          (
            coalesce(c.is_private, false) = false
            AND lower(coalesce(c.visibility, 'public')) NOT IN ('private', 'invite-only')
          )
          OR (
            (SELECT auth.uid()) IS NOT NULL
            AND (
              c.leader_id = (SELECT auth.uid())::text
              OR public.is_platform_admin()
              OR (c.id = 'more-leaders-network' AND private.is_any_community_leader())
              OR EXISTS (
                SELECT 1
                FROM public.community_memberships cm
                WHERE cm.community_id = c.id
                  AND cm.user_id = (SELECT auth.uid())::text
                  AND lower(coalesce(cm.role, '')) <> 'pending'
              )
            )
          )
        )
    )
  );

-- ── 5. Mark Leaders Network Private & Clean Up Live Content Typos ─────────────
UPDATE public.communities
SET is_private = true,
    visibility = 'private'
WHERE id = 'more-leaders-network';

UPDATE public.events
SET title = replace(title, ' (Copy)', '')
WHERE title = 'Mankind Heathfield TUESDAY Peer Support Group (Copy)';

UPDATE public.communities
SET location_name = replace(location_name, ',,', ',')
WHERE location_name LIKE '%,,%';

UPDATE public.events
SET location = replace(location, ',,', ',')
WHERE location LIKE '%,,%';
