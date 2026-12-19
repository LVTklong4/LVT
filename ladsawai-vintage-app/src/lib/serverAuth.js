import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://vzdqdokpewvxeilggwjp.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export function normalizeRole(role) {
  const r = String(role || '').trim().toLowerCase().replace(/\s+/g, '');
  if (r === 'superadmin') return 'super_admin';
  if (r === 'admin') return 'admin';
  return 'staff';
}

/**
 * Verifies a Supabase Auth Bearer JWT on Next.js API routes and checks active admin_roles.
 * @param {Request} req
 * @param {{ allowedRoles?: Array<'super_admin'|'admin'|'staff'> }} [options]
 */
export async function requireStaffApiAuth(req, options = {}) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      return {
        error: NextResponse.json(
          { success: false, error: 'ไม่มีสิทธิ์เข้าใช้งาน กรุณาเข้าสู่ระบบเจ้าหน้าที่' },
          { status: 401 }
        )
      };
    }

    const verifier = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: userData, error: userErr } = await verifier.auth.getUser(token);
    const email = userData?.user?.email?.trim().toLowerCase();

    if (userErr || !email) {
      return {
        error: NextResponse.json(
          { success: false, error: 'เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่' },
          { status: 401 }
        )
      };
    }

    const dbClient = getSupabaseAdmin() || verifier;
    const { data: admin, error: roleErr } = await dbClient
      .from('admin_roles')
      .select('email, name, role, status, employee_id')
      .ilike('email', email)
      .eq('status', 'เปิด')
      .maybeSingle();

    if (roleErr || !admin) {
      return {
        error: NextResponse.json(
          { success: false, error: 'บัญชีนี้ไม่มีสิทธิ์เข้าใช้งานระบบ' },
          { status: 403 }
        )
      };
    }

    const normRole = normalizeRole(admin.role);
    if (Array.isArray(options.allowedRoles) && options.allowedRoles.length > 0) {
      if (!options.allowedRoles.includes(normRole)) {
        return {
          error: NextResponse.json(
            { success: false, error: 'ระดับสิทธิ์ของคุณไม่เพียงพอสำหรับทำรายการนี้' },
            { status: 403 }
          )
        };
      }
    }

    return { user: userData.user, admin, role: normRole };
  } catch (err) {
    console.error('[serverAuth] Verification error:', err);
    return {
      error: NextResponse.json(
        { success: false, error: 'ไม่สามารถตรวจสอบสิทธิ์ผู้ใช้งานได้' },
        { status: 500 }
      )
    };
  }
}
