-- =========================================================================
-- Migration 001: Harden push_subscriptions RLS & RPC boundaries
-- =========================================================================

DROP POLICY IF EXISTS "Allow public read access to push_subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Allow public insert access to push_subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Allow public update access to push_subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Allow service_role full access to push_subscriptions" ON public.push_subscriptions;

CREATE POLICY "Allow service_role full access to push_subscriptions"
  ON public.push_subscriptions FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON FUNCTION public.get_active_push_subscriptions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_active_push_subscriptions() TO service_role;

CREATE OR REPLACE FUNCTION public.upsert_push_subscription(
  p_endpoint TEXT,
  p_p256dh TEXT,
  p_auth TEXT,
  p_user_agent TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
BEGIN
  IF p_endpoint IS NULL OR p_endpoint !~ '^https://' THEN
    RAISE EXCEPTION 'Invalid push endpoint';
  END IF;
  IF p_p256dh IS NULL OR length(trim(p_p256dh)) = 0 OR p_auth IS NULL OR length(trim(p_auth)) = 0 THEN
    RAISE EXCEPTION 'Invalid push encryption keys';
  END IF;

  INSERT INTO public.push_subscriptions (endpoint, p256dh, auth, user_agent, is_active)
  VALUES (trim(p_endpoint), trim(p_p256dh), trim(p_auth), p_user_agent, TRUE)
  ON CONFLICT (endpoint) DO UPDATE SET
    p256dh = EXCLUDED.p256dh,
    auth = EXCLUDED.auth,
    user_agent = COALESCE(EXCLUDED.user_agent, public.push_subscriptions.user_agent),
    is_active = TRUE
  RETURNING id, endpoint, is_active INTO v_row;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'endpoint', v_row.endpoint,
    'is_active', v_row.is_active
  );
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_push_subscription(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_push_subscription(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.deactivate_push_subscription(
  p_endpoint TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_endpoint IS NULL OR length(trim(p_endpoint)) = 0 THEN
    RETURN FALSE;
  END IF;

  UPDATE public.push_subscriptions
  SET is_active = FALSE
  WHERE endpoint = trim(p_endpoint);

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.deactivate_push_subscription(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.deactivate_push_subscription(TEXT) TO anon, authenticated, service_role;
