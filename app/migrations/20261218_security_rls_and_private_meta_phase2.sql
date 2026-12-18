-- Phase-2 Column Lockdown & Public JSONB Scrub
-- IMPORTANT: Run ONLY AFTER the frontend bundle using PUBLIC_EVENT_RSVP_COLUMNS
-- and get_my_accessible_waiver_signatures() / get_my_accessible_community_private_meta()
-- / get_my_accessible_rsvp_private_fields() is live in production!

BEGIN;

-- 1. Column-level SELECT restriction on public.event_rsvps for anon & authenticated
-- Private columns (answer, payment_status, stripe_session_id) remain accessible via
-- service_role and the caller-scoped SECURITY DEFINER RPC get_my_accessible_rsvp_private_fields().
REVOKE SELECT ON TABLE public.event_rsvps FROM anon, authenticated;
GRANT SELECT (
  id,
  event_id,
  user_id,
  status,
  created_at,
  checked_in,
  ticket_type,
  referred_by,
  guest_name
) ON TABLE public.event_rsvps TO anon, authenticated;

-- 2. Scrub migrated private payloads from public communities.external_links
-- (waiver_signatures, handover_invite, and community_settings.chapter_application_note
-- were backfilled into community_waiver_signatures and community_private_meta in Phase-1).
UPDATE public.communities
SET external_links = (
  SELECT coalesce(
    jsonb_agg(
      CASE
        WHEN elem->>'__type' = 'community_settings' THEN elem - 'chapter_application_note'
        ELSE elem
      END
    ),
    '[]'::jsonb
  )
  FROM jsonb_array_elements(external_links) elem
  WHERE elem->>'__type' NOT IN ('waiver_signatures', 'handover_invite')
)
WHERE jsonb_typeof(external_links) = 'array'
  AND (
    EXISTS (
      SELECT 1 FROM jsonb_array_elements(external_links) e
      WHERE e->>'__type' IN ('waiver_signatures', 'handover_invite')
    )
    OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(external_links) e
      WHERE e->>'__type' = 'community_settings' AND e ? 'chapter_application_note'
    )
  );

NOTIFY pgrst, 'reload schema';

COMMIT;
