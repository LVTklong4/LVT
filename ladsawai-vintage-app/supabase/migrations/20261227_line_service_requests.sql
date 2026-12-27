-- ==============================================================================
-- Migration: LINE Service Requests (Non-Renewal Queue) & Slip Renewal Purpose
-- Date: 2026-12-27
-- Description:
--   1. Adds submission_purpose and source_contract_id to payment_slip_submissions
--      so renewal advance payments (25%) are cleanly distinguished from regular payments
--   2. Creates line_service_requests table for non-renewal requests requiring
--      staff review & confirmation (with strict RLS enabled)
-- ==============================================================================

ALTER TABLE public.payment_slip_submissions
  ADD COLUMN IF NOT EXISTS submission_purpose text NOT NULL DEFAULT 'payment',
  ADD COLUMN IF NOT EXISTS source_contract_id text,
  ADD COLUMN IF NOT EXISTS target_month text;

CREATE TABLE IF NOT EXISTS public.line_service_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  line_user_id text NOT NULL,
  phone text NOT NULL,
  customer_name text,
  request_type text NOT NULL CHECK (request_type IN ('non_renewal')),
  contract_id text NOT NULL,
  stalls text,
  booking_month text,
  reason text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  reviewed_by text,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_line_service_requests_status
  ON public.line_service_requests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_line_service_requests_contract
  ON public.line_service_requests (contract_id, status);

ALTER TABLE public.line_service_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "line_service_requests_staff_select" ON public.line_service_requests;
DROP POLICY IF EXISTS "line_service_requests_staff_update" ON public.line_service_requests;
DROP POLICY IF EXISTS "line_service_requests_service_all" ON public.line_service_requests;

CREATE POLICY "line_service_requests_staff_select" ON public.line_service_requests
  FOR SELECT TO authenticated, service_role
  USING (public.current_admin_role() IS NOT NULL OR auth.role() = 'service_role');

CREATE POLICY "line_service_requests_staff_update" ON public.line_service_requests
  FOR UPDATE TO authenticated, service_role
  USING (public.current_admin_role() IS NOT NULL OR auth.role() = 'service_role')
  WITH CHECK (public.current_admin_role() IS NOT NULL OR auth.role() = 'service_role');

CREATE POLICY "line_service_requests_service_all" ON public.line_service_requests
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);
