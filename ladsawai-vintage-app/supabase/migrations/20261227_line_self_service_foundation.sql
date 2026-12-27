-- ==============================================================================
-- Migration: LINE Self-Service Phase 2 Foundation (Storage Slips + Submissions)
-- Date: 2026-12-27
-- Description:
--   1. Creates private Storage bucket 'payment-slips' (WebP/JPEG/PNG, max 5 MB)
--      with RLS restricted strictly to authenticated market staff & service_role
--   2. Adds slip_hash and slip_ref columns + index to transactions for duplicate detection
--   3. Creates payment_slip_submissions queue table with strict RLS enabled
-- ==============================================================================

-- 1. Private Storage Bucket for payment slips (never publicly listed/browsable)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-slips',
  'payment-slips',
  false,
  5242880,
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "payment_slips_staff_select" ON storage.objects;
DROP POLICY IF EXISTS "payment_slips_staff_insert" ON storage.objects;
DROP POLICY IF EXISTS "payment_slips_staff_delete" ON storage.objects;

CREATE POLICY "payment_slips_staff_select" ON storage.objects
  FOR SELECT TO authenticated, service_role
  USING (
    bucket_id = 'payment-slips'
    AND (public.current_admin_role() IS NOT NULL OR auth.role() = 'service_role')
  );

CREATE POLICY "payment_slips_staff_insert" ON storage.objects
  FOR INSERT TO authenticated, service_role
  WITH CHECK (
    bucket_id = 'payment-slips'
    AND (public.current_admin_role() IS NOT NULL OR auth.role() = 'service_role')
  );

CREATE POLICY "payment_slips_staff_delete" ON storage.objects
  FOR DELETE TO authenticated, service_role
  USING (
    bucket_id = 'payment-slips'
    AND (public.current_admin_role() IN ('super_admin', 'admin') OR auth.role() = 'service_role')
  );

-- 2. Add slip_hash and slip_ref to transactions for duplicate-slip detection
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS slip_hash text,
  ADD COLUMN IF NOT EXISTS slip_ref text;

CREATE INDEX IF NOT EXISTS idx_transactions_slip_hash
  ON public.transactions (slip_hash)
  WHERE slip_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_slip_ref
  ON public.transactions (slip_ref)
  WHERE slip_ref IS NOT NULL;

-- 3. Create payment_slip_submissions queue table for LINE 1-click admin approval
CREATE TABLE IF NOT EXISTS public.payment_slip_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  line_user_id text NOT NULL,
  phone text NOT NULL,
  customer_name text,
  target_type text NOT NULL CHECK (target_type IN ('monthly', 'room', 'storage', 'daily')),
  target_id text NOT NULL,
  target_label text,
  declared_amount numeric(12, 2) NOT NULL DEFAULT 0,
  slip_path text NOT NULL,
  slip_hash text,
  slip_ref text,
  is_duplicate_hash boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  note text,
  reviewed_by text,
  reviewed_at timestamptz,
  reject_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_slip_submissions_status_created
  ON public.payment_slip_submissions (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_slip_submissions_line_user
  ON public.payment_slip_submissions (line_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_slip_submissions_slip_hash
  ON public.payment_slip_submissions (slip_hash)
  WHERE slip_hash IS NOT NULL;

ALTER TABLE public.payment_slip_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "slip_submissions_staff_select" ON public.payment_slip_submissions;
DROP POLICY IF EXISTS "slip_submissions_staff_update" ON public.payment_slip_submissions;
DROP POLICY IF EXISTS "slip_submissions_service_all" ON public.payment_slip_submissions;

CREATE POLICY "slip_submissions_staff_select" ON public.payment_slip_submissions
  FOR SELECT TO authenticated, service_role
  USING (public.current_admin_role() IS NOT NULL OR auth.role() = 'service_role');

CREATE POLICY "slip_submissions_staff_update" ON public.payment_slip_submissions
  FOR UPDATE TO authenticated, service_role
  USING (public.current_admin_role() IS NOT NULL OR auth.role() = 'service_role')
  WITH CHECK (public.current_admin_role() IS NOT NULL OR auth.role() = 'service_role');

CREATE POLICY "slip_submissions_service_all" ON public.payment_slip_submissions
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);
