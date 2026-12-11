-- Migration: partner_proposals_and_welcome_emails
-- Persists Business Sponsor & Guest Workshop proposals, enriches live sponsor placements,
-- and tracks idempotent Member Welcome / Day-3 Activation email delivery.

CREATE TABLE IF NOT EXISTS public.partner_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('business_sponsor', 'guest_session')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved_awaiting_payment', 'active', 'declined', 'archived')),
  proposer_user_id text NOT NULL,
  proposer_name text,
  contact_email text,
  community_id text NOT NULL,
  target_community_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  title text NOT NULL,
  tagline text,
  category text,
  description text,
  perk text,
  tier text,
  monthly_amount numeric(10, 2) NOT NULL DEFAULT 0,
  leader_cut numeric(10, 2) NOT NULL DEFAULT 0,
  website text,
  cta_text text,
  cta_url text,
  banner_url text,
  session_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  sponsor_id uuid,
  stripe_checkout_session_id text,
  stripe_subscription_id text,
  leader_note text,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS partner_proposals_proposer_idx
  ON public.partner_proposals (proposer_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS partner_proposals_community_status_idx
  ON public.partner_proposals (community_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS partner_proposals_stripe_sub_idx
  ON public.partner_proposals (stripe_subscription_id)
  WHERE stripe_subscription_id IS NOT NULL;

ALTER TABLE public.partner_proposals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "partner_proposals_select_own_or_leader" ON public.partner_proposals;
CREATE POLICY "partner_proposals_select_own_or_leader"
  ON public.partner_proposals
  FOR SELECT
  TO authenticated
  USING (
    proposer_user_id = (SELECT auth.uid())::text
    OR EXISTS (
      SELECT 1 FROM public.communities c
      WHERE c.id = partner_proposals.community_id
        AND c.leader_id = (SELECT auth.uid())::text
    )
    OR EXISTS (
      SELECT 1 FROM public.community_memberships cm
      WHERE cm.community_id = partner_proposals.community_id
        AND cm.user_id = (SELECT auth.uid())::text
        AND cm.role IN ('Leader', 'Co-Leader')
    )
  );

DROP POLICY IF EXISTS "partner_proposals_insert_own" ON public.partner_proposals;
CREATE POLICY "partner_proposals_insert_own"
  ON public.partner_proposals
  FOR INSERT
  TO authenticated
  WITH CHECK (
    proposer_user_id = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "partner_proposals_update_own_or_leader" ON public.partner_proposals;
CREATE POLICY "partner_proposals_update_own_or_leader"
  ON public.partner_proposals
  FOR UPDATE
  TO authenticated
  USING (
    proposer_user_id = (SELECT auth.uid())::text
    OR EXISTS (
      SELECT 1 FROM public.communities c
      WHERE c.id = partner_proposals.community_id
        AND c.leader_id = (SELECT auth.uid())::text
    )
    OR EXISTS (
      SELECT 1 FROM public.community_memberships cm
      WHERE cm.community_id = partner_proposals.community_id
        AND cm.user_id = (SELECT auth.uid())::text
        AND cm.role IN ('Leader', 'Co-Leader')
    )
  )
  WITH CHECK (
    proposer_user_id = (SELECT auth.uid())::text
    OR EXISTS (
      SELECT 1 FROM public.communities c
      WHERE c.id = partner_proposals.community_id
        AND c.leader_id = (SELECT auth.uid())::text
    )
    OR EXISTS (
      SELECT 1 FROM public.community_memberships cm
      WHERE cm.community_id = partner_proposals.community_id
        AND cm.user_id = (SELECT auth.uid())::text
        AND cm.role IN ('Leader', 'Co-Leader')
    )
  );

ALTER TABLE public.sponsors
  ADD COLUMN IF NOT EXISTS contact_email text,
  ADD COLUMN IF NOT EXISTS tagline text,
  ADD COLUMN IF NOT EXISTS bio text,
  ADD COLUMN IF NOT EXISTS perk text,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS hero_image text,
  ADD COLUMN IF NOT EXISTS community_support_statement text,
  ADD COLUMN IF NOT EXISTS cta_text text,
  ADD COLUMN IF NOT EXISTS cta_url text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS owner_user_id text,
  ADD COLUMN IF NOT EXISTS proposal_id uuid,
  ADD COLUMN IF NOT EXISTS stripe_subscription_id text;

CREATE INDEX IF NOT EXISTS sponsors_proposal_idx
  ON public.sponsors (proposal_id)
  WHERE proposal_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS sponsors_stripe_sub_idx
  ON public.sponsors (stripe_subscription_id)
  WHERE stripe_subscription_id IS NOT NULL;

ALTER TABLE public.user_email_preferences
  ADD COLUMN IF NOT EXISTS welcome_email_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS day3_nudge_sent_at timestamptz;
