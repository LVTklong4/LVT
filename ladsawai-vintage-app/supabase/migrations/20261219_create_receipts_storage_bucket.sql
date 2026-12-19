-- ==============================================================================
-- Migration: Create Supabase Storage bucket 'receipts' for Mobile Receipt Links
-- Date: 2026-12-19
-- Description: Public read (unguessable rcpt_<token>.png) + Authenticated staff upload
-- ==============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'receipts',
  'receipts',
  true,
  2097152,
  ARRAY['image/png', 'image/webp', 'image/jpeg']
)
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/png', 'image/webp', 'image/jpeg'];

DROP POLICY IF EXISTS "receipts_public_read" ON storage.objects;
CREATE POLICY "receipts_public_read" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'receipts');

DROP POLICY IF EXISTS "receipts_authenticated_insert" ON storage.objects;
CREATE POLICY "receipts_authenticated_insert" ON storage.objects
  FOR INSERT TO authenticated, service_role
  WITH CHECK (bucket_id = 'receipts');

DROP POLICY IF EXISTS "receipts_authenticated_update" ON storage.objects;
CREATE POLICY "receipts_authenticated_update" ON storage.objects
  FOR UPDATE TO authenticated, service_role
  USING (bucket_id = 'receipts');

DROP POLICY IF EXISTS "receipts_authenticated_delete" ON storage.objects;
CREATE POLICY "receipts_authenticated_delete" ON storage.objects
  FOR DELETE TO authenticated, service_role
  USING (bucket_id = 'receipts');
