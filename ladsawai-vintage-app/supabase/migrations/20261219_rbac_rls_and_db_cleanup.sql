-- ==============================================================================
-- Migration: 3-Tier RBAC RLS Enforcement & Database Cleanup
-- Date: 2026-12-19
-- Description:
--   1. Adds helper function public.current_admin_role() reading JWT email -> admin_roles
--   2. Restricts admin_roles writes strictly to Super Admin (prevents privilege escalation)
--   3. Restricts activity_logs SELECT to Admin / Super Admin (Staff can INSERT logs only)
--   4. Removes unused test account 'test@example.com' from admin_roles
-- ==============================================================================

-- 1. Role lookup helper function (SECURITY DEFINER to safely inspect admin_roles)
CREATE OR REPLACE FUNCTION public.current_admin_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN LOWER(REPLACE(COALESCE(role, ''), ' ', '')) = 'superadmin' THEN 'super_admin'
    WHEN LOWER(TRIM(COALESCE(role, ''))) = 'admin' THEN 'admin'
    ELSE 'staff'
  END
  FROM public.admin_roles
  WHERE LOWER(email) = LOWER(COALESCE(auth.jwt()->>'email', ''))
    AND status = 'เปิด'
  LIMIT 1;
$$;

-- 2. Restrict admin_roles write policy strictly to Super Admin (and service_role)
DROP POLICY IF EXISTS "admin_roles_write_policy" ON public.admin_roles;
CREATE POLICY "admin_roles_super_admin_write_policy" ON public.admin_roles
  FOR ALL TO authenticated, service_role
  USING (public.current_admin_role() = 'super_admin' OR auth.role() = 'service_role')
  WITH CHECK (public.current_admin_role() = 'super_admin' OR auth.role() = 'service_role');

-- 3. Restrict activity_logs SELECT to Admin & Super Admin; allow all active staff to INSERT
DROP POLICY IF EXISTS "activity_logs_staff_policy" ON public.activity_logs;
DROP POLICY IF EXISTS "activity_logs_select_admin_policy" ON public.activity_logs;
DROP POLICY IF EXISTS "activity_logs_insert_staff_policy" ON public.activity_logs;

CREATE POLICY "activity_logs_select_admin_policy" ON public.activity_logs
  FOR SELECT TO authenticated, service_role
  USING (public.current_admin_role() IN ('super_admin', 'admin') OR auth.role() = 'service_role');

CREATE POLICY "activity_logs_insert_staff_policy" ON public.activity_logs
  FOR INSERT TO authenticated, service_role
  WITH CHECK (public.current_admin_role() IS NOT NULL OR auth.role() = 'service_role');

-- 4. Clean up legacy dev test account from admin_roles
DELETE FROM public.admin_roles
WHERE LOWER(email) = 'test@example.com';
