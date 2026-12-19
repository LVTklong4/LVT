-- ==============================================================================
-- Migration: Room Meter Photos Storage Bucket & Contract Expiry Alert Logs
-- Date: 2026-12-19
-- Description:
--   1. Create Supabase Storage bucket 'room-meters' for compressed WebP meter photos
--   2. Add water_photo_url & elec_photo_url columns to public.room_meter_readings
--   3. Create public.room_contract_alert_logs table (with RLS enabled) to track
--      contract expiry notifications at 90, 60, 30, 20, 15, 7, 0 days milestones
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Supabase Storage Bucket: 'room-meters'
--    Public read (unguessable random filenames for viewing & sharing via LINE)
--    Authenticated staff write/update/delete only
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'room-meters',
  'room-meters',
  true,
  2097152,
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/webp', 'image/jpeg', 'image/png'];

DROP POLICY IF EXISTS "room_meters_public_read" ON storage.objects;
CREATE POLICY "room_meters_public_read" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'room-meters');

DROP POLICY IF EXISTS "room_meters_authenticated_insert" ON storage.objects;
CREATE POLICY "room_meters_authenticated_insert" ON storage.objects
  FOR INSERT TO authenticated, service_role
  WITH CHECK (bucket_id = 'room-meters');

DROP POLICY IF EXISTS "room_meters_authenticated_update" ON storage.objects;
CREATE POLICY "room_meters_authenticated_update" ON storage.objects
  FOR UPDATE TO authenticated, service_role
  USING (bucket_id = 'room-meters');

DROP POLICY IF EXISTS "room_meters_authenticated_delete" ON storage.objects;
CREATE POLICY "room_meters_authenticated_delete" ON storage.objects
  FOR DELETE TO authenticated, service_role
  USING (bucket_id = 'room-meters');

-- ------------------------------------------------------------------------------
-- 2. Add separate water & electric meter photo URLs to room_meter_readings
-- ------------------------------------------------------------------------------
ALTER TABLE public.room_meter_readings
  ADD COLUMN IF NOT EXISTS water_photo_url TEXT NULL;

ALTER TABLE public.room_meter_readings
  ADD COLUMN IF NOT EXISTS elec_photo_url TEXT NULL;

-- ------------------------------------------------------------------------------
-- 3. Create table room_contract_alert_logs (Milestone 90/60/30/20/15/7/0 tracking)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.room_contract_alert_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.room_contracts(id) ON DELETE CASCADE,
  room_id UUID NULL REFERENCES public.rooms(id) ON DELETE SET NULL,
  milestone_days INTEGER NOT NULL,
  channel VARCHAR(30) NOT NULL DEFAULT 'manual',
  notified_by VARCHAR(120) NULL,
  note TEXT NULL,
  notified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT room_contract_alert_logs_unique_milestone UNIQUE (contract_id, milestone_days)
);

CREATE INDEX IF NOT EXISTS idx_room_contract_alert_logs_contract
  ON public.room_contract_alert_logs(contract_id);

CREATE INDEX IF NOT EXISTS idx_room_contract_alert_logs_milestone
  ON public.room_contract_alert_logs(milestone_days);

-- Enable RLS immediately (Staff authenticated & service_role only; zero anon access)
ALTER TABLE public.room_contract_alert_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "room_contract_alert_logs_authenticated_only" ON public.room_contract_alert_logs;
CREATE POLICY "room_contract_alert_logs_authenticated_only" ON public.room_contract_alert_logs
  FOR ALL TO authenticated, service_role
  USING (true)
  WITH CHECK (true);
