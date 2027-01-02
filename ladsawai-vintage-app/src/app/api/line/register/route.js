import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  normalizeThaiPhoneNumber
} from '@/services/line/lineService';
import { linkVendorRichMenuToUser } from '@/services/line/lineRichMenuService';
import {
  authenticateLiffRequest,
  isLineSelfServiceEnabled,
  isLineTestMode,
  isLineTestUser
} from '@/services/line/lineAuthService';
import { findCustomerAcrossModules } from '@/services/line/lineCustomerDataService';

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const { phone, allowSwitchPhone = false } = body;

    // 1. Verify LIFF ID Token server-side (prevents spoofing another user's lineUserId)
    const auth = await authenticateLiffRequest(req, body);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: 'unauthorized', message: auth.error }, { status: auth.status });
    }

    const { lineUserId, displayName, pictureUrl } = auth;
    const isTestAccount = isLineTestUser(lineUserId);

    // STRICT SECURITY LOCK: Public self-registration is permanently disabled.
    // All real customers MUST bind via a 30-min one-time Staff Invite Link + PDPA (/api/line/invite/confirm).
    // This endpoint is retained strictly for owner sandbox test-phone switching inside LineCustomerHub.
    if (!isTestAccount || !allowSwitchPhone) {
      return NextResponse.json({
        success: false,
        error: 'self_registration_disabled',
        message: 'ระบบปิดการผูกเบอร์ด้วยตนเองแล้ว กรุณาขอรับลิงก์เปิดใช้งานสมาชิก (อายุ 30 นาที) จากเจ้าหน้าที่ตลาดนัดลาดสวายวินเทจ'
      }, { status: 403 });
    }

    const cleanInputPhone = normalizeThaiPhoneNumber(phone);

    if (!cleanInputPhone || cleanInputPhone.length < 9) {
      return NextResponse.json({
        success: false,
        error: 'invalid_phone',
        message: 'กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลักให้ถูกต้อง'
      }, { status: 400 });
    }

    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      console.error('[LINE Register] SUPABASE_SERVICE_ROLE_KEY is not configured.');
      return NextResponse.json({
        success: false,
        error: 'server_configuration',
        message: 'ระบบกำลังปรับปรุงการเชื่อมต่อ กรุณาลองใหม่ภายหลัง'
      }, { status: 503 });
    }

    // 2. Verify phone across all 3 modules (Monthly / Room / Storage) using supabaseAdmin
    const lookup = await findCustomerAcrossModules(supabaseAdmin, cleanInputPhone);

    if (!lookup.found) {
      return NextResponse.json({
        success: false,
        error: 'not_found',
        message: 'ไม่พบข้อมูลผู้ค้ารายเดือน ผู้เช่าห้อง หรือฝากของที่ตรงกับเบอร์โทรศัพท์นี้ กรุณาตรวจสอบเบอร์ที่แจ้งไว้กับตลาด หรือติดต่อเจ้าหน้าที่'
      }, { status: 404 });
    }

    const customerName = lookup.customerName || displayName || 'ผู้ค้า';

    // 3. Upsert into line_users table
    const { error: upsertError } = await supabaseAdmin
      .from('line_users')
      .upsert({
        line_user_id: lineUserId,
        phone: cleanInputPhone,
        display_name: displayName || customerName,
        picture_url: pictureUrl || '',
        rich_menu_tier: 'vendor',
        updated_at: new Date().toISOString()
      }, { onConflict: 'line_user_id' });

    if (upsertError) {
      console.error('[LINE Register] Database Upsert Error:', upsertError);
      throw upsertError;
    }

    // 4. Switch to Vendor Rich Menu (FREE 0 Push Quota; no auto Push message sent)
    await linkVendorRichMenuToUser(lineUserId);

    return NextResponse.json({
      success: true,
      customerName,
      phone: cleanInputPhone,
      categories: lookup.categories,
      featureEnabled: isLineSelfServiceEnabled(lineUserId),
      message: 'ผูกบัญชี LINE กับข้อมูลร้านค้าเรียบร้อยแล้ว'
    });
  } catch (err) {
    console.error('[LINE Register API Error]', err);
    return NextResponse.json({
      success: false,
      error: err.message || 'เกิดข้อผิดพลาดในการลงทะเบียน'
    }, { status: 500 });
  }
}
