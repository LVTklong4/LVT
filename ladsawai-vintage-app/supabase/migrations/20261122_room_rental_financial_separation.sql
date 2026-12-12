-- ==============================================================================
-- Migration: Room Rental & Separate Financial Closing Support
-- Description: Ensures database schema and indexes support room rental contracts,
--              separated daily closings (KBANK Market vs SCB Room), and utility tracking.
-- ==============================================================================

-- 1. Ensure transactions table supports utility breakdown & reconciliation
ALTER TABLE public.transactions 
ADD COLUMN IF NOT EXISTS water_amt NUMERIC(12, 2) DEFAULT 0.00;

ALTER TABLE public.transactions 
ADD COLUMN IF NOT EXISTS closing_id TEXT;

CREATE INDEX IF NOT EXISTS idx_transactions_closing_id ON public.transactions(closing_id);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON public.transactions(category);

-- 2. Verify monthly_bookings supports Room customer type
-- (customer_type values: 'Standard', 'Regular', 'VIP', 'Room')
CREATE INDEX IF NOT EXISTS idx_monthly_bookings_customer_type ON public.monthly_bookings(customer_type);

-- 3. Verify daily_closings table structure
-- (Stores Market closing in primary numeric columns and Room closing metadata in discrepancy_note / JSON)
CREATE INDEX IF NOT EXISTS idx_daily_closings_date ON public.daily_closings(date);
