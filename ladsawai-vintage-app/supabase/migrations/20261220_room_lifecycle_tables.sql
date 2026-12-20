-- ==============================================================================
-- Migration: Room Rental Full Lifecycle Tables (Move-in, Reservations, Move-out)
-- Date: 2026-12-20
-- Description:
--   1. Enhance public.room_payments to support move-in deposits, booking deposits,
--      and deposit refunds (contract_id, payment_type, recorded_by, nullable invoice_id)
--   2. Create public.room_reservations (pre-contract room hold & booking deposit)
--   3. Create public.room_move_out_settlements (final meter, deductions & deposit refund)
--   4. Enable strict RLS (authenticated staff & service_role only; zero anon access)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Enhance public.room_payments
-- ------------------------------------------------------------------------------
ALTER TABLE public.room_payments
  ADD COLUMN IF NOT EXISTS contract_id UUID NULL REFERENCES public.room_contracts(id) ON DELETE SET NULL;

ALTER TABLE public.room_payments
  ADD COLUMN IF NOT EXISTS payment_type VARCHAR(40) NOT NULL DEFAULT 'monthly_rent';

ALTER TABLE public.room_payments
  ADD COLUMN IF NOT EXISTS recorded_by VARCHAR(120) NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'room_payments'
      AND column_name = 'invoice_id'
      AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE public.room_payments ALTER COLUMN invoice_id DROP NOT NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_room_payments_contract ON public.room_payments(contract_id);
CREATE INDEX IF NOT EXISTS idx_room_payments_type ON public.room_payments(payment_type);

-- ------------------------------------------------------------------------------
-- 2. Create public.room_reservations (การจองห้องเช่าล่วงหน้าและเงินมัดจำจอง)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.room_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  room_no VARCHAR(20) NOT NULL,
  customer_name VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  citizen_id VARCHAR(20) NULL,
  business_type VARCHAR(100) NULL DEFAULT 'ค้าขายทั่วไป',
  booking_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_move_in_date DATE NULL,
  deposit_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  payment_method VARCHAR(30) NOT NULL DEFAULT 'transfer_scb',
  slip_url TEXT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'reserved',
  note TEXT NULL,
  created_by VARCHAR(120) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_room_reservations_room ON public.room_reservations(room_id);
CREATE INDEX IF NOT EXISTS idx_room_reservations_status ON public.room_reservations(status);

ALTER TABLE public.room_reservations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "room_reservations_authenticated_only" ON public.room_reservations;
CREATE POLICY "room_reservations_authenticated_only" ON public.room_reservations
  FOR ALL TO authenticated, service_role
  USING (true)
  WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 3. Create public.room_move_out_settlements (สรุปย้ายออกและคืนเงินประกัน)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.room_move_out_settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.room_contracts(id) ON DELETE CASCADE,
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  room_no VARCHAR(20) NOT NULL,
  tenant_name VARCHAR(150) NOT NULL,
  move_out_date DATE NOT NULL DEFAULT CURRENT_DATE,
  prev_water NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  final_water NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  water_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  prev_elec NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  final_elec NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  elec_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  unpaid_rent_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  damage_fee NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  cleaning_fee NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  other_deduction NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  deposit_held NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  total_deductions NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  net_refund_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  refund_method VARCHAR(30) NULL DEFAULT 'transfer_scb',
  water_photo_url TEXT NULL,
  elec_photo_url TEXT NULL,
  note TEXT NULL,
  processed_by VARCHAR(120) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_room_move_out_contract ON public.room_move_out_settlements(contract_id);
CREATE INDEX IF NOT EXISTS idx_room_move_out_room ON public.room_move_out_settlements(room_id);

ALTER TABLE public.room_move_out_settlements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "room_move_out_settlements_authenticated_only" ON public.room_move_out_settlements;
CREATE POLICY "room_move_out_settlements_authenticated_only" ON public.room_move_out_settlements
  FOR ALL TO authenticated, service_role
  USING (true)
  WITH CHECK (true);
