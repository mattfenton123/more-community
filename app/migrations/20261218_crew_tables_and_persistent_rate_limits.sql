-- Dedicated Event Crew tables (atomic volunteer shift signups — zero JSON race conditions)
-- + Persistent Serverless API Rate Limiter table & atomic RPC

CREATE TABLE IF NOT EXISTS public.event_crew_plans (
  event_id text PRIMARY KEY,
  community_id text NOT NULL,
  roles jsonb NOT NULL DEFAULT '[]'::jsonb,
  tasks jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_crew_plans_community_id
  ON public.event_crew_plans (community_id);

CREATE TABLE IF NOT EXISTS public.event_crew_signups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL,
  community_id text NOT NULL,
  role_id text NOT NULL,
  user_id text NOT NULL,
  user_name text,
  signed_up_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, role_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_crew_signups_event_id
  ON public.event_crew_signups (event_id);

CREATE INDEX IF NOT EXISTS idx_event_crew_signups_community_id
  ON public.event_crew_signups (community_id);

ALTER TABLE public.event_crew_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_crew_signups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read event crew plans" ON public.event_crew_plans;
CREATE POLICY "Public read event crew plans"
  ON public.event_crew_plans
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read event crew signups" ON public.event_crew_signups;
CREATE POLICY "Public read event crew signups"
  ON public.event_crew_signups
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Backfill any existing event_crew_plans stored inside communities.external_links
INSERT INTO public.event_crew_plans (event_id, community_id, roles, tasks, updated_at)
SELECT
  ev.key AS event_id,
  c.id AS community_id,
  coalesce(
    (
      SELECT jsonb_agg(r - 'volunteers')
      FROM jsonb_array_elements(coalesce(ev.value->'roles', '[]'::jsonb)) r
    ),
    '[]'::jsonb
  ) AS roles,
  coalesce(ev.value->'tasks', '[]'::jsonb) AS tasks,
  coalesce((ev.value->>'updatedAt')::timestamptz, now()) AS updated_at
FROM public.communities c
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(c.external_links) = 'array' THEN c.external_links ELSE '[]'::jsonb END
) elem
CROSS JOIN LATERAL jsonb_each(coalesce(elem->'byEvent', '{}'::jsonb)) ev
WHERE elem->>'__type' = 'event_crew_plans'
  AND jsonb_typeof(ev.value) = 'object'
ON CONFLICT (event_id) DO NOTHING;

INSERT INTO public.event_crew_signups (event_id, community_id, role_id, user_id, user_name, signed_up_at)
SELECT
  ev.key AS event_id,
  c.id AS community_id,
  r->>'id' AS role_id,
  v->>'userId' AS user_id,
  coalesce(v->>'name', 'Volunteer') AS user_name,
  coalesce((v->>'signedUpAt')::timestamptz, now()) AS signed_up_at
FROM public.communities c
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(c.external_links) = 'array' THEN c.external_links ELSE '[]'::jsonb END
) elem
CROSS JOIN LATERAL jsonb_each(coalesce(elem->'byEvent', '{}'::jsonb)) ev
CROSS JOIN LATERAL jsonb_array_elements(coalesce(ev.value->'roles', '[]'::jsonb)) r
CROSS JOIN LATERAL jsonb_array_elements(coalesce(r->'volunteers', '[]'::jsonb)) v
WHERE elem->>'__type' = 'event_crew_plans'
  AND coalesce(r->>'id', '') <> ''
  AND coalesce(v->>'userId', '') <> ''
ON CONFLICT (event_id, role_id, user_id) DO NOTHING;

-- Persistent serverless API rate limiter (private to service_role only)
CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL DEFAULT 1,
  reset_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_rate_limits_reset_at
  ON public.api_rate_limits (reset_at);

ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.check_api_rate_limit(
  p_key text,
  p_limit integer DEFAULT 20,
  p_window_ms integer DEFAULT 60000
)
RETURNS TABLE(allowed boolean, remaining integer, reset_ms bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_window interval := (greatest(1000, p_window_ms) || ' milliseconds')::interval;
  v_count integer;
  v_reset timestamptz;
BEGIN
  -- Occasional lightweight cleanup of expired buckets (~2% of calls)
  IF random() < 0.02 THEN
    DELETE FROM public.api_rate_limits WHERE reset_at < v_now - interval '5 minutes';
  END IF;

  INSERT INTO public.api_rate_limits (key, count, reset_at)
  VALUES (p_key, 1, v_now + v_window)
  ON CONFLICT (key) DO UPDATE
    SET count = CASE
          WHEN public.api_rate_limits.reset_at <= v_now THEN 1
          ELSE public.api_rate_limits.count + 1
        END,
        reset_at = CASE
          WHEN public.api_rate_limits.reset_at <= v_now THEN v_now + v_window
          ELSE public.api_rate_limits.reset_at
        END
  RETURNING public.api_rate_limits.count, public.api_rate_limits.reset_at
  INTO v_count, v_reset;

  RETURN QUERY SELECT
    (v_count <= greatest(1, p_limit)) AS allowed,
    greatest(0, greatest(1, p_limit) - v_count) AS remaining,
    (extract(epoch FROM v_reset) * 1000)::bigint AS reset_ms;
END;
$$;

REVOKE ALL ON FUNCTION public.check_api_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_api_rate_limit(text, integer, integer) TO service_role;

NOTIFY pgrst, 'reload schema';
