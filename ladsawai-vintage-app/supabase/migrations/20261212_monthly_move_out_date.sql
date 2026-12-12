-- Add move-out date and note to monthly_bookings for mid-month exit & stall release
ALTER TABLE public.monthly_bookings
  ADD COLUMN IF NOT EXISTS move_out_date DATE NULL,
  ADD COLUMN IF NOT EXISTS move_out_note TEXT NULL;
