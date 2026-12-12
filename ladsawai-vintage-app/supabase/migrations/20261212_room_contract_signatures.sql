-- Add digital signature & signing link token columns to room_contracts
ALTER TABLE public.room_contracts
  ADD COLUMN IF NOT EXISTS tenant_email VARCHAR(150) NULL,
  ADD COLUMN IF NOT EXISTS lessor_signature TEXT NULL,
  ADD COLUMN IF NOT EXISTS tenant_signature TEXT NULL,
  ADD COLUMN IF NOT EXISTS lessor_signed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS tenant_signed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS sign_token_lessor VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS sign_token_tenant VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS witness1_name VARCHAR(150) NULL,
  ADD COLUMN IF NOT EXISTS witness1_signature TEXT NULL,
  ADD COLUMN IF NOT EXISTS witness1_signed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS sign_token_witness1 VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS witness2_name VARCHAR(150) NULL,
  ADD COLUMN IF NOT EXISTS witness2_signature TEXT NULL,
  ADD COLUMN IF NOT EXISTS witness2_signed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS sign_token_witness2 VARCHAR(100) NULL;
