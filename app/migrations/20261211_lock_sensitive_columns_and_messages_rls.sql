-- Pre-launch security hardening (Phase 2 — applied after explicit-column client bundle is live)
-- 1. Split public.messages SELECT RLS cleanly for anon vs authenticated (avoids private schema function error for anon)
-- 2. Restrict sensitive columns on public.users, public.communities, and public.sponsors for anon & authenticated
--    (service_role and caller-scoped SECURITY DEFINER RPCs retain full access)

-- ── 1. Split public.messages SELECT RLS policies ──────────────────────────────
DROP POLICY IF EXISTS "Public Read Messages" ON public.messages;
DROP POLICY IF EXISTS "Read messages in accessible communities" ON public.messages;
DROP POLICY IF EXISTS "Anon read public community messages" ON public.messages;
DROP POLICY IF EXISTS "Authenticated read accessible community messages" ON public.messages;

CREATE POLICY "Anon read public community messages"
  ON public.messages
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.communities c
      WHERE c.id = messages.community_id
        AND coalesce(c.is_private, false) = false
        AND lower(coalesce(c.visibility, 'public')) NOT IN ('private', 'invite-only')
    )
  );

CREATE POLICY "Authenticated read accessible community messages"
  ON public.messages
  FOR SELECT
  TO authenticated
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
          OR c.leader_id = (SELECT auth.uid())::text
          OR public.is_platform_admin()
          OR EXISTS (
            SELECT 1
            FROM public.community_memberships cm
            WHERE cm.community_id = c.id
              AND cm.user_id = (SELECT auth.uid())::text
              AND lower(coalesce(cm.role, '')) <> 'pending'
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
                  AND lcm.role IN ('Leader', 'Co-Leader')
              )
            )
          )
        )
    )
  );

-- ── 2. Column-level SELECT lockdown for anon & authenticated ──────────────────
-- public.users: hide dob, calendar_token, auth_uid (own user reads dob/calendar_token via get_my_private_user_fields())
REVOKE SELECT ON TABLE public.users FROM anon, authenticated;
GRANT SELECT (
  id, name, role, joined, bio, avatar, interests, onboarded,
  gender, location, is_suspended, privacy_visibility, privacy_dms, privacy_activity
) ON TABLE public.users TO anon, authenticated;

-- public.communities: hide invite_code, calendar_token, stripe_account_id, insurance_policy_number, contact_email, search_embedding
-- (leaders & admins read their own club secrets via get_my_led_community_secrets())
REVOKE SELECT ON TABLE public.communities FROM anon, authenticated;
GRANT SELECT (
  id, name, description, tags, cover_image, lat, lng, created_at, image,
  leader_id, activity_level, instagram, website, cost, members, verified,
  instagram_handle, whatsapp_group, subscription_price, category, is_private,
  target_audience, location_name, gallery_photos, guidelines, highlights,
  welcome_video_url, visibility, require_approval, external_links, is_flagged,
  flag_reason, is_banned, is_insured, insurance_tier, insurance_expires_at, featured
) ON TABLE public.communities TO anon, authenticated;

-- public.sponsors: hide contact_email and stripe_subscription_id from public REST reads
REVOKE SELECT ON TABLE public.sponsors FROM anon, authenticated;
GRANT SELECT (
  id, name, logo, url, tier, created_at, tagline, bio, perk, category,
  location, hero_image, community_support_statement, cta_text, cta_url,
  status, owner_user_id, proposal_id
) ON TABLE public.sponsors TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
