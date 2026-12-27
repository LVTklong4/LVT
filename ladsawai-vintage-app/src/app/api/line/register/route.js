import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  pushLineMessage,
  buildFlexRegistrationSuccess,
  normalizeThaiPhoneNumber
} from '@/services/line/lineService';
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

    const { data: existingUser, error: existingUserError } = await supabaseAdmin
      .from('line_users')
      .select('phone')
      .eq('line_user_id', lineUserId)
      .maybeSingle();

    if (existingUserError) throw existingUserError;

    const isTestAccount = isLineTestUser(lineUserId);

    // 1.1 While LINE_TEST_MODE=true, block non-test accounts from binding or viewing customer data
    if (isLineTestMode() && !isTestAccount) {
      return NextResponse.json({
        success: false,
        error: 'test_mode_only',
        message: 'ระบบบริการตนเองผ่าน LINE อยู่ระหว่างทดสอบเฉพาะเจ้าหน้าที่ จะเปิดให้ใช้งานเร็วๆ นี้'
      }, { status: 403 });
    }

    const existingPhone = normalizeThaiPhoneNumber(existingUser?.phone);
    // 1.2 Real customers: lock 1 LINE ID -> 1 phone permanently (prevent self-switching to snoop on another phone)
    if (existingPhone && !isTestAccount) {
      if (existingPhone === cleanInputPhone) {
        return NextResponse.json({
          success: false,
          error: 'already_registered',
          message: 'บัญชี LINE นี้ได้ลงทะเบียนผูกกับเบอร์โทรศัพท์นี้แล้ว'
        }, { status: 409 });
      }
      return NextResponse.json({
        success: false,
        error: 'phone_locked',
        message: 'บัญชี LINE นี้ผูกกับเบอร์โทรศัพท์ไว้แล้ว ไม่สามารถเปลี่ยนเบอร์ด้วยตนเองได้ กรุณาติดต่อเจ้าหน้าที่ตลาด'
      }, { status: 403 });
    }

    // 1.3 Real customers: lock 1 phone -> 1 LINE ID (prevent another LINE account from hijacking an already-bound phone)
    if (!isTestAccount) {
      const { data: phoneOwners, error: ownerErr } = await supabaseAdmin
        .from('line_users')
        .select('line_user_id')
        .eq('phone', cleanInputPhone)
        .neq('line_user_id', lineUserId)
        .limit(5);

      if (ownerErr) throw ownerErr;

      const hasRealOwner = (phoneOwners || []).some(row => !isLineTestUser(row.line_user_id));
      if (hasRealOwner) {
        return NextResponse.json({
          success: false,
          error: 'phone_already_bound',
          message: 'เบอร์โทรศัพท์นี้ถูกผูกกับบัญชี LINE อื่นเรียบร้อยแล้ว หากต้องการเปลี่ยนบัญชี กรุณาติดต่อเจ้าหน้าที่ตลาด'
        }, { status: 409 });
      }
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
        updated_at: new Date().toISOString()
      }, { onConflict: 'line_user_id' });

    if (upsertError) {
      console.error('[LINE Register] Database Upsert Error:', upsertError);
      throw upsertError;
    }

    // 4. Send direct confirmation card only on first-time bind (avoid push spam when test user switches phones)
    const shouldPushConfirm = !(isTestAccount && allowSwitchPhone);
    if (shouldPushConfirm) {
      const flexSuccess = buildFlexRegistrationSuccess({
        customerName,
        phone: cleanInputPhone
      });
      await pushLineMessage(lineUserId, [flexSuccess]);
    }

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
