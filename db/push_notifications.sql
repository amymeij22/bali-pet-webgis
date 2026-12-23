-- Tabel untuk menyimpan push notification subscriptions
-- Setiap user yang enable notification akan punya subscription entry

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  
  -- Metadata untuk tracking
  last_notified_batch_id UUID REFERENCES public.forecast_batches(id) ON DELETE SET NULL,
  last_notified_at TIMESTAMPTZ
);

-- Index untuk query aktif subscriptions
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_active 
ON public.push_subscriptions(is_active, created_at DESC)
WHERE is_active = TRUE;

-- Index untuk endpoint lookup
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_endpoint 
ON public.push_subscriptions(endpoint);

-- Trigger untuk update updated_at
CREATE OR REPLACE FUNCTION public.set_push_subscription_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS push_subscriptions_set_updated_at ON public.push_subscriptions;
CREATE TRIGGER push_subscriptions_set_updated_at
BEFORE UPDATE ON public.push_subscriptions
FOR EACH ROW EXECUTE FUNCTION public.set_push_subscription_updated_at();

-- Function untuk mendapatkan semua active subscriptions (hanya service_role)
CREATE OR REPLACE FUNCTION public.get_active_push_subscriptions()
RETURNS TABLE (
  id UUID,
  endpoint TEXT,
  p256dh TEXT,
  auth TEXT,
  user_agent TEXT
)
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ps.id,
    ps.endpoint,
    ps.p256dh,
    ps.auth,
    ps.user_agent
  FROM public.push_subscriptions ps
  WHERE ps.is_active = TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.get_active_push_subscriptions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_active_push_subscriptions() TO service_role;

-- RPC aman untuk mendaftarkan/memperbarui subscription milik browser pemanggil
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

-- RPC aman untuk menonaktifkan subscription berdasarkan endpoint spesifik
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
