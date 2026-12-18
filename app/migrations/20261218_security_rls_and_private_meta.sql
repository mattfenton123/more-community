-- =============================================================================
-- Migration: 20261218_security_rls_and_private_meta (Phase 1 — zero-downtime)
-- 1. Guard privileged columns on public.users (role, is_suspended) against client self-escalation
-- 2. Guard privileged columns on public.event_rsvps (payment_status, ticket_type, stripe_session_id, checked_in)
-- 3. Tighten public.reviews INSERT RLS to require real attendance/membership
-- 4. Create RLS-protected public.community_waiver_signatures & public.community_private_meta
--    and backfill existing records from communities.external_links
-- 5. Create caller-scoped SECURITY DEFINER RPCs for private waiver/meta/RSVP details
-- 6. Create public.prescribing_links for persistent Council Social Prescribing links
-- =============================================================================

-- ── 1. Prevent self-escalation on public.users (role, is_suspended) ──────────
CREATE OR REPLACE FUNCTION private.guard_user_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND NOT public.is_platform_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Forbidden: cannot modify account role directly' USING ERRCODE = '42501';
    END IF;
    IF NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
      RAISE EXCEPTION 'Forbidden: cannot modify suspension status directly' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_user_privileged_columns ON public.users;
CREATE TRIGGER trg_guard_user_privileged_columns
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_user_privileged_columns();

-- ── 2. Prevent paid-ticket / approval / check-in spoofing on public.event_rsvps ─
CREATE OR REPLACE FUNCTION private.guard_event_rsvp_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid text := (SELECT auth.uid())::text;
  v_is_event_manager boolean := false;
  v_ticket_price numeric := 0;
  v_desc text := '';
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR public.is_platform_admin() THEN
    RETURN NEW;
  END IF;

  SELECT
    coalesce(e.ticket_price, 0),
    coalesce(e.description, ''),
    (
      c.leader_id = v_uid
      OR EXISTS (
        SELECT 1
        FROM public.community_memberships cm
        WHERE cm.user_id = v_uid
          AND cm.role IN ('Leader', 'Co-Leader', 'Admin')
          AND (
            cm.community_id = e.community_id
            OR (
              jsonb_typeof(coalesce(to_jsonb(e.cohost_community_ids), '[]'::jsonb)) = 'array'
              AND coalesce(to_jsonb(e.cohost_community_ids), '[]'::jsonb) @> jsonb_build_array(cm.community_id)
            )
          )
      )
    )
  INTO v_ticket_price, v_desc, v_is_event_manager
  FROM public.events e
  LEFT JOIN public.communities c ON c.id = e.community_id
  WHERE e.id = NEW.event_id;

  IF coalesce(v_is_event_manager, false) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF lower(coalesce(NEW.payment_status, '')) = 'paid'
       OR lower(coalesce(NEW.ticket_type, '')) = 'paid'
       OR NEW.stripe_session_id IS NOT NULL THEN
      RAISE EXCEPTION 'Forbidden: paid ticket confirmation requires verified Stripe checkout' USING ERRCODE = '42501';
    END IF;
    IF coalesce(NEW.checked_in, false) = true OR lower(coalesce(NEW.status, '')) = 'checked_in' THEN
      RAISE EXCEPTION 'Forbidden: direct check-in write not allowed' USING ERRCODE = '42501';
    END IF;
    IF lower(coalesce(NEW.status, '')) = 'going' AND (v_ticket_price > 0 OR v_desc ILIKE '%[Host Approval Required]%') THEN
      RAISE EXCEPTION 'Forbidden: this event requires paid checkout or host approval' USING ERRCODE = '42501';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.payment_status IS DISTINCT FROM OLD.payment_status AND lower(coalesce(NEW.payment_status, '')) = 'paid' THEN
      RAISE EXCEPTION 'Forbidden: cannot self-mark payment as paid' USING ERRCODE = '42501';
    END IF;
    IF NEW.ticket_type IS DISTINCT FROM OLD.ticket_type AND lower(coalesce(NEW.ticket_type, '')) = 'paid' THEN
      RAISE EXCEPTION 'Forbidden: cannot self-mark paid ticket' USING ERRCODE = '42501';
    END IF;
    IF NEW.stripe_session_id IS DISTINCT FROM OLD.stripe_session_id THEN
      RAISE EXCEPTION 'Forbidden: cannot modify Stripe session ID' USING ERRCODE = '42501';
    END IF;
    IF coalesce(NEW.checked_in, false) = true AND coalesce(OLD.checked_in, false) = false THEN
      RAISE EXCEPTION 'Forbidden: direct check-in write not allowed' USING ERRCODE = '42501';
    END IF;
    IF lower(coalesce(NEW.status, '')) = 'going'
       AND lower(coalesce(OLD.status, '')) <> 'going'
       AND (v_ticket_price > 0 OR v_desc ILIKE '%[Host Approval Required]%') THEN
      RAISE EXCEPTION 'Forbidden: this event requires paid checkout or host approval' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_event_rsvp_privileged_columns ON public.event_rsvps;
CREATE TRIGGER trg_guard_event_rsvp_privileged_columns
  BEFORE INSERT OR UPDATE ON public.event_rsvps
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_event_rsvp_privileged_columns();

-- ── 3. Tighten public.reviews INSERT RLS (attendees / members only) ──────────
DROP POLICY IF EXISTS "Users can insert own reviews" ON public.reviews;
DROP POLICY IF EXISTS "Allow authenticated insert on reviews" ON public.reviews;
CREATE POLICY "Users can insert own reviews"
  ON public.reviews
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid())::text = user_id
    AND (
      public.is_platform_admin()
      OR (
        target_type = 'event'
        AND EXISTS (
          SELECT 1
          FROM public.event_rsvps er
          WHERE er.event_id = reviews.target_id
            AND er.user_id = (SELECT auth.uid())::text
            AND (er.status IN ('going', 'checked_in') OR coalesce(er.checked_in, false) = true)
        )
      )
      OR (
        target_type <> 'event'
        AND (
          EXISTS (
            SELECT 1
            FROM public.community_memberships cm
            WHERE cm.community_id = reviews.target_id
              AND cm.user_id = (SELECT auth.uid())::text
              AND lower(coalesce(cm.role, '')) <> 'pending'
          )
          OR EXISTS (
            SELECT 1
            FROM public.events e
            JOIN public.event_rsvps er ON er.event_id = e.id
            WHERE e.community_id = reviews.target_id
              AND er.user_id = (SELECT auth.uid())::text
              AND (er.status IN ('going', 'checked_in') OR coalesce(er.checked_in, false) = true)
          )
        )
      )
    )
  );

-- ── 4. Dedicated RLS-protected table: public.community_waiver_signatures ─────
CREATE TABLE IF NOT EXISTS public.community_waiver_signatures (
  community_id text NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  name text,
  typed_name text NOT NULL,
  photo_opt_out boolean NOT NULL DEFAULT false,
  waiver_version text NOT NULL DEFAULT 'v1',
  signed_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  PRIMARY KEY (community_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_comm_waiver_sigs_user_id
  ON public.community_waiver_signatures (user_id);

ALTER TABLE public.community_waiver_signatures ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.community_waiver_signatures FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.community_waiver_signatures TO authenticated;

DROP POLICY IF EXISTS "Read own or led community waiver signatures" ON public.community_waiver_signatures;
CREATE POLICY "Read own or led community waiver signatures"
  ON public.community_waiver_signatures
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())::text
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1
      FROM public.communities c
      WHERE c.id = community_waiver_signatures.community_id
        AND c.leader_id = (SELECT auth.uid())::text
    )
    OR EXISTS (
      SELECT 1
      FROM public.community_memberships cm
      WHERE cm.community_id = community_waiver_signatures.community_id
        AND cm.user_id = (SELECT auth.uid())::text
        AND cm.role IN ('Leader', 'Co-Leader')
    )
  );

-- Backfill any existing waiver signatures from communities.external_links
INSERT INTO public.community_waiver_signatures (community_id, user_id, name, typed_name, photo_opt_out, waiver_version, signed_at)
SELECT
  c.id,
  kv.key,
  kv.value->>'name',
  coalesce(nullif(kv.value->>'typed_name', ''), nullif(kv.value->>'name', ''), 'Member'),
  coalesce((kv.value->>'photo_opt_out')::boolean, false),
  coalesce(nullif(kv.value->>'waiver_version', ''), 'v1'),
  coalesce((kv.value->>'signed_at')::timestamptz, now())
FROM public.communities c
CROSS JOIN LATERAL jsonb_array_elements(coalesce(c.external_links, '[]'::jsonb)) elem
CROSS JOIN LATERAL jsonb_each(coalesce(elem->'byUser', '{}'::jsonb)) kv
WHERE jsonb_typeof(c.external_links) = 'array'
  AND elem->>'__type' = 'waiver_signatures'
  AND jsonb_typeof(elem->'byUser') = 'object'
ON CONFLICT (community_id, user_id) DO NOTHING;

-- ── 5. Dedicated RLS-protected table: public.community_private_meta ──────────
CREATE TABLE IF NOT EXISTS public.community_private_meta (
  community_id text PRIMARY KEY REFERENCES public.communities(id) ON DELETE CASCADE,
  chapter_application_note text NOT NULL DEFAULT '',
  handover_token_hash text,
  handover_prev_role text,
  handover_created_at timestamptz,
  handover_created_by text,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.community_private_meta ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.community_private_meta FROM PUBLIC, anon, authenticated;

-- Backfill handover_invite & chapter_application_note from communities.external_links
INSERT INTO public.community_private_meta (
  community_id,
  chapter_application_note,
  handover_token_hash,
  handover_prev_role,
  handover_created_at,
  handover_created_by
)
SELECT
  c.id,
  coalesce(
    (
      SELECT elem->>'chapter_application_note'
      FROM jsonb_array_elements(coalesce(c.external_links, '[]'::jsonb)) elem
      WHERE elem->>'__type' = 'community_settings'
      LIMIT 1
    ),
    ''
  ),
  (
    SELECT elem->>'token_hash'
    FROM jsonb_array_elements(coalesce(c.external_links, '[]'::jsonb)) elem
    WHERE elem->>'__type' = 'handover_invite'
    LIMIT 1
  ),
  (
    SELECT elem->>'prev_role'
    FROM jsonb_array_elements(coalesce(c.external_links, '[]'::jsonb)) elem
    WHERE elem->>'__type' = 'handover_invite'
    LIMIT 1
  ),
  (
    SELECT (elem->>'created_at')::timestamptz
    FROM jsonb_array_elements(coalesce(c.external_links, '[]'::jsonb)) elem
    WHERE elem->>'__type' = 'handover_invite' AND elem->>'created_at' IS NOT NULL
    LIMIT 1
  ),
  (
    SELECT elem->>'created_by'
    FROM jsonb_array_elements(coalesce(c.external_links, '[]'::jsonb)) elem
    WHERE elem->>'__type' = 'handover_invite'
    LIMIT 1
  )
FROM public.communities c
WHERE jsonb_typeof(c.external_links) = 'array'
  AND (
    EXISTS (
      SELECT 1 FROM jsonb_array_elements(c.external_links) elem
      WHERE elem->>'__type' = 'handover_invite'
         OR (elem->>'__type' = 'community_settings' AND coalesce(elem->>'chapter_application_note', '') <> '')
    )
  )
ON CONFLICT (community_id) DO UPDATE SET
  chapter_application_note = CASE
    WHEN excluded.chapter_application_note <> '' THEN excluded.chapter_application_note
    ELSE public.community_private_meta.chapter_application_note
  END,
  handover_token_hash = coalesce(excluded.handover_token_hash, public.community_private_meta.handover_token_hash),
  handover_prev_role = coalesce(excluded.handover_prev_role, public.community_private_meta.handover_prev_role),
  handover_created_at = coalesce(excluded.handover_created_at, public.community_private_meta.handover_created_at),
  handover_created_by = coalesce(excluded.handover_created_by, public.community_private_meta.handover_created_by),
  updated_at = now();

-- ── 6. Caller-scoped SECURITY DEFINER RPCs for AppContext hydration ──────────
CREATE OR REPLACE FUNCTION public.get_my_accessible_waiver_signatures()
RETURNS TABLE (
  community_id text,
  user_id text,
  name text,
  typed_name text,
  photo_opt_out boolean,
  waiver_version text,
  signed_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    ws.community_id,
    ws.user_id,
    ws.name,
    ws.typed_name,
    ws.photo_opt_out,
    ws.waiver_version,
    ws.signed_at
  FROM public.community_waiver_signatures ws
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND (
      ws.user_id = (SELECT auth.uid())::text
      OR public.is_platform_admin()
      OR EXISTS (
        SELECT 1 FROM public.communities c
        WHERE c.id = ws.community_id AND c.leader_id = (SELECT auth.uid())::text
      )
      OR EXISTS (
        SELECT 1 FROM public.community_memberships cm
        WHERE cm.community_id = ws.community_id
          AND cm.user_id = (SELECT auth.uid())::text
          AND cm.role IN ('Leader', 'Co-Leader')
      )
    );
$$;

REVOKE ALL ON FUNCTION public.get_my_accessible_waiver_signatures() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_accessible_waiver_signatures() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_accessible_community_private_meta()
RETURNS TABLE (
  community_id text,
  chapter_application_note text,
  has_active_handover boolean
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    pm.community_id,
    pm.chapter_application_note,
    (pm.handover_token_hash IS NOT NULL AND pm.handover_token_hash <> '') AS has_active_handover
  FROM public.community_private_meta pm
  JOIN public.communities c ON c.id = pm.community_id
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND (
      public.is_platform_admin()
      OR c.leader_id = (SELECT auth.uid())::text
      OR EXISTS (
        SELECT 1 FROM public.community_memberships cm
        WHERE cm.community_id = pm.community_id
          AND cm.user_id = (SELECT auth.uid())::text
          AND cm.role IN ('Leader', 'Co-Leader')
      )
      OR EXISTS (
        SELECT 1
        FROM jsonb_array_elements(coalesce(c.external_links, '[]'::jsonb)) elem
        JOIN public.communities parent_c ON parent_c.id = elem->>'parent_community_id'
        WHERE jsonb_typeof(c.external_links) = 'array'
          AND elem->>'__type' = 'community_settings'
          AND (
            parent_c.leader_id = (SELECT auth.uid())::text
            OR EXISTS (
              SELECT 1 FROM public.community_memberships pcm
              WHERE pcm.community_id = parent_c.id
                AND pcm.user_id = (SELECT auth.uid())::text
                AND pcm.role IN ('Leader', 'Co-Leader')
            )
          )
      )
    );
$$;

REVOKE ALL ON FUNCTION public.get_my_accessible_community_private_meta() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_accessible_community_private_meta() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_accessible_rsvp_private_fields()
RETURNS TABLE (
  event_id text,
  user_id text,
  answer text,
  payment_status text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    er.event_id,
    er.user_id,
    er.answer,
    er.payment_status
  FROM public.event_rsvps er
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND (er.answer IS NOT NULL OR er.payment_status IS NOT NULL)
    AND (
      er.user_id = (SELECT auth.uid())::text
      OR public.is_platform_admin()
      OR EXISTS (
        SELECT 1
        FROM public.events e
        LEFT JOIN public.communities c ON c.id = e.community_id
        WHERE e.id = er.event_id
          AND (
            c.leader_id = (SELECT auth.uid())::text
            OR EXISTS (
              SELECT 1 FROM public.community_memberships cm
              WHERE cm.user_id = (SELECT auth.uid())::text
                AND cm.role IN ('Leader', 'Co-Leader')
                AND (
                  cm.community_id = e.community_id
                  OR (
                    jsonb_typeof(coalesce(to_jsonb(e.cohost_community_ids), '[]'::jsonb)) = 'array'
                    AND coalesce(to_jsonb(e.cohost_community_ids), '[]'::jsonb) @> jsonb_build_array(cm.community_id)
                  )
                )
            )
          )
      )
    );
$$;

REVOKE ALL ON FUNCTION public.get_my_accessible_rsvp_private_fields() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_accessible_rsvp_private_fields() TO authenticated;

-- ── 7. Persistent Council Social Prescribing Links table ─────────────────────
CREATE TABLE IF NOT EXISTS public.prescribing_links (
  id text PRIMARY KEY,
  label text NOT NULL,
  community_id text REFERENCES public.communities(id) ON DELETE SET NULL,
  uses integer NOT NULL DEFAULT 0,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.prescribing_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read prescribing links" ON public.prescribing_links;
CREATE POLICY "Public read prescribing links"
  ON public.prescribing_links
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins manage prescribing links" ON public.prescribing_links;
CREATE POLICY "Admins manage prescribing links"
  ON public.prescribing_links
  FOR ALL
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

CREATE OR REPLACE FUNCTION public.redeem_prescribing_link(p_code text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.prescribing_links
  SET uses = coalesce(uses, 0) + 1
  WHERE id = p_code;
$$;

REVOKE ALL ON FUNCTION public.redeem_prescribing_link(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_prescribing_link(text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
