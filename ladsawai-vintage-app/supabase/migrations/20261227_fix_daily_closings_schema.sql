-- Migration: Sync daily_closings & transactions schema with FinanceContext daily closing logic
-- Fixes silent failure since 2026-12-06 where 4 post_closing_* columns were missing in daily_closings.

ALTER TABLE public.daily_closings
  ADD COLUMN IF NOT EXISTS post_closing_included BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS post_closing_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS post_closing_cash NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS post_closing_transfer NUMERIC(12,2) NOT NULL DEFAULT 0;

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS closing_id TEXT;

CREATE INDEX IF NOT EXISTS idx_transactions_closing_id
  ON public.transactions (closing_id);

NOTIFY pgrst, 'reload schema';
