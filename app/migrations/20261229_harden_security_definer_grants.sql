-- Harden SECURITY DEFINER functions flagged by Supabase Security Advisor:
-- 1. Move partner_proposals BEFORE UPDATE trigger function into non-exposed `private` schema and drop public copy.
-- 2. Revoke anon/PUBLIC execute on public.redeem_prescribing_link(text) and require auth.uid() IS NOT NULL.

CREATE OR REPLACE FUNCTION private.protect_partner_proposals_privileged_columns()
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

REVOKE ALL ON FUNCTION private.protect_partner_proposals_privileged_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_partner_proposals_privileged ON public.partner_proposals;
CREATE TRIGGER trg_protect_partner_proposals_privileged
  BEFORE UPDATE ON public.partner_proposals
  FOR EACH ROW
  EXECUTE FUNCTION private.protect_partner_proposals_privileged_columns();

DROP FUNCTION IF EXISTS public.protect_partner_proposals_privileged_columns();

CREATE OR REPLACE FUNCTION public.redeem_prescribing_link(p_code text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.prescribing_links
  SET uses = coalesce(uses, 0) + 1
  WHERE id = p_code
    AND auth.uid() IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.redeem_prescribing_link(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_prescribing_link(text) TO authenticated, service_role;
