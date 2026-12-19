-- ==============================================================================
-- Migration: Fix admin email typo (yosdonmaung@gmail.com) & Secure Room RLS
-- Date: 2026-12-19
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- ส่วนที่ 1: แก้ไขอีเมลของ "แอดมินยศ" ให้ตรงกับบัญชี Google จริง (รันได้ทันที)
-- ------------------------------------------------------------------------------
UPDATE public.admin_roles
SET email = 'yosdonmaung@gmail.com',
    updated_at = NOW()
WHERE LOWER(email) = 'yosdaonmuang@gmail.com';

-- ------------------------------------------------------------------------------
-- ส่วนที่ 2: ปิดสิทธิ์ anon บนตารางห้องเช่า (PDPA & Security Hardening)
-- หมายเหตุสำคัญ: ก่อนรันส่วนที่ 2 กรุณาตรวจสอบว่าได้ตั้งค่าตัวแปรแวดล้อม
-- SUPABASE_SERVICE_ROLE_KEY บน Vercel แล้ว เพื่อให้ลิงก์ลงนามภายนอก (/room-sign/[token])
-- ยังทำงานผ่าน API ฝั่ง Server ได้ตามปกติ
-- ------------------------------------------------------------------------------
/*
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_meter_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access to rooms" ON public.rooms;
DROP POLICY IF EXISTS "Allow authenticated insert/update to rooms" ON public.rooms;
CREATE POLICY "rooms_authenticated_only" ON public.rooms
  FOR ALL TO authenticated, service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read access to room_contracts" ON public.room_contracts;
DROP POLICY IF EXISTS "Allow authenticated insert/update to room_contracts" ON public.room_contracts;
CREATE POLICY "room_contracts_authenticated_only" ON public.room_contracts
  FOR ALL TO authenticated, service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read access to room_meter_readings" ON public.room_meter_readings;
DROP POLICY IF EXISTS "Allow authenticated insert/update to room_meter_readings" ON public.room_meter_readings;
CREATE POLICY "room_meter_readings_authenticated_only" ON public.room_meter_readings
  FOR ALL TO authenticated, service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read access to room_invoices" ON public.room_invoices;
DROP POLICY IF EXISTS "Allow authenticated insert/update to room_invoices" ON public.room_invoices;
CREATE POLICY "room_invoices_authenticated_only" ON public.room_invoices
  FOR ALL TO authenticated, service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read access to room_payments" ON public.room_payments;
DROP POLICY IF EXISTS "Allow authenticated insert/update to room_payments" ON public.room_payments;
DROP POLICY IF EXISTS "Allow all on room_payments" ON public.room_payments;
CREATE POLICY "room_payments_authenticated_only" ON public.room_payments
  FOR ALL TO authenticated, service_role USING (true) WITH CHECK (true);
*/
