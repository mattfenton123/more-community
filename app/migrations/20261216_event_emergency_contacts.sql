-- Leader-toggled Emergency Contact (ICE) on Event Sign-Up
-- 1. Optional per-event toggle: public.events.require_emergency_contact (default false)
-- 2. Private saved profile defaults on public.users (protected by existing column-level SELECT grants)
-- 3. Dedicated RLS-protected table public.event_rsvp_emergency_contacts
--    Readable ONLY by the attendee themselves, platform admins, or the event's community leaders/co-leaders

-- ── 1. Per-event toggle column ────────────────────────────────────────────────
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS require_emergency_contact boolean NOT NULL DEFAULT false;

-- ── 2. Private saved emergency contact fields on public.users ─────────────────
-- Note: public.users uses explicit column-level SELECT grants for anon & authenticated,
-- so these new columns are automatically unreadable via direct SELECT by other users.
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS emergency_contact_name text,
  ADD COLUMN IF NOT EXISTS emergency_contact_phone text;

CREATE OR REPLACE FUNCTION public.get_my_emergency_contact()
RETURNS TABLE (
  id text,
  emergency_contact_name text,
  emergency_contact_phone text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    u.id,
    u.emergency_contact_name,
    u.emergency_contact_phone
  FROM public.users u
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND u.id = (SELECT auth.uid())::text
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_my_emergency_contact() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_emergency_contact() TO authenticated;

-- ── 3. Per-event emergency contacts table with strict RLS ─────────────────────
CREATE TABLE IF NOT EXISTS public.event_rsvp_emergency_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  contact_name text NOT NULL,
  contact_phone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT event_rsvp_emergency_contacts_event_user_key UNIQUE (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_rsvp_ec_event_id
  ON public.event_rsvp_emergency_contacts (event_id);

CREATE INDEX IF NOT EXISTS idx_event_rsvp_ec_user_id
  ON public.event_rsvp_emergency_contacts (user_id);

ALTER TABLE public.event_rsvp_emergency_contacts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.event_rsvp_emergency_contacts FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.event_rsvp_emergency_contacts TO authenticated;

DROP POLICY IF EXISTS "Read own or led event emergency contacts" ON public.event_rsvp_emergency_contacts;
CREATE POLICY "Read own or led event emergency contacts"
  ON public.event_rsvp_emergency_contacts
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())::text
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1
      FROM public.events e
      LEFT JOIN public.communities c ON c.id = e.community_id
      WHERE e.id = event_rsvp_emergency_contacts.event_id
        AND (
          c.leader_id = (SELECT auth.uid())::text
          OR EXISTS (
            SELECT 1
            FROM public.community_memberships cm
            WHERE cm.user_id = (SELECT auth.uid())::text
              AND cm.role IN ('Leader', 'Co-Leader')
              AND (
                cm.community_id = e.community_id
                OR (
                  jsonb_typeof(coalesce(e.cohost_community_ids, '[]'::jsonb)) = 'array'
                  AND e.cohost_community_ids ? cm.community_id
                )
              )
          )
          OR EXISTS (
            SELECT 1
            FROM public.communities co_c
            WHERE co_c.leader_id = (SELECT auth.uid())::text
              AND jsonb_typeof(coalesce(e.cohost_community_ids, '[]'::jsonb)) = 'array'
              AND e.cohost_community_ids ? co_c.id
          )
        )
    )
  );

DROP POLICY IF EXISTS "Insert own event emergency contact" ON public.event_rsvp_emergency_contacts;
CREATE POLICY "Insert own event emergency contact"
  ON public.event_rsvp_emergency_contacts
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS "Update own event emergency contact" ON public.event_rsvp_emergency_contacts;
CREATE POLICY "Update own event emergency contact"
  ON public.event_rsvp_emergency_contacts
  FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid())::text)
  WITH CHECK (user_id = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS "Delete own event emergency contact" ON public.event_rsvp_emergency_contacts;
CREATE POLICY "Delete own event emergency contact"
  ON public.event_rsvp_emergency_contacts
  FOR DELETE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())::text
    OR public.is_platform_admin()
  );

NOTIFY pgrst, 'reload schema';
