/**
 * Central 3-tier RBAC permission helpers for LVMS.
 * Roles in `admin_roles`: 'Super Admin' | 'Admin' | 'Staff'
 */

export function normalizeUserRole(userOrRole) {
  const raw = typeof userOrRole === 'string' ? userOrRole : userOrRole?.role;
  const r = String(raw || '').trim().toLowerCase().replace(/\s+/g, '');
  if (r === 'superadmin') return 'super_admin';
  if (r === 'admin') return 'admin';
  return 'staff';
}

export function isActiveUser(user) {
  return Boolean(user && user.status === 'เปิด');
}

export function isSuperAdminUser(user) {
  return isActiveUser(user) && normalizeUserRole(user) === 'super_admin';
}

export function isAdminOrAbove(user) {
  if (!isActiveUser(user)) return false;
  const role = normalizeUserRole(user);
  return role === 'super_admin' || role === 'admin';
}

/** Executive Dashboard (/dashboard) — Admin & Super Admin only */
export function canAccessExecutiveDashboard(user) {
  return isAdminOrAbove(user);
}

/** Staff Audit Activity Logs — Admin & Super Admin only */
export function canViewActivityLogs(user) {
  return isAdminOrAbove(user);
}

/** System Settings, Admin Roles Management, & Database Purge Archive — Super Admin only */
export function canManageSettings(user) {
  return isSuperAdminUser(user);
}
