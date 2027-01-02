-- Migration: One-time 30-minute LINE member invite tokens & PDPA consent tracking
-- Enforces strict 1-use, 30-minute TTL onboarding links and records Thailand PDPA (B.E. 2562) notice acceptance.

CREATE TABLE IF NOT EXISTS public.line_invite_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  customer_name TEXT,
  source_contract_id TEXT,
  target_type TEXT NOT NULL DEFAULT 'monthly',
  created_by TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  used_at TIMESTAMPTZ,
  used_by_line_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_line_invite_tokens_phone_status
  ON public.line_invite_tokens (phone, status);

CREATE INDEX IF NOT EXISTS idx_line_invite_tokens_expires
  ON public.line_invite_tokens (expires_at);

ALTER TABLE public.line_invite_tokens ENABLE ROW LEVEL SECURITY;

-- Keep completely locked from anon/public; accessed strictly via Next.js server API using service role
DROP POLICY IF EXISTS "deny_all_anon_line_invite_tokens" ON public.line_invite_tokens;
CREATE POLICY "deny_all_anon_line_invite_tokens"
  ON public.line_invite_tokens
  FOR ALL
  TO anon
  USING (false)
  WITH CHECK (false);

-- Track PDPA acceptance & Rich Menu tier on line_users
ALTER TABLE public.line_users
  ADD COLUMN IF NOT EXISTS pdpa_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pdpa_version TEXT,
  ADD COLUMN IF NOT EXISTS rich_menu_tier TEXT DEFAULT 'vendor';

NOTIFY pgrst, 'reload schema';
