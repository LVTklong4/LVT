import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  authenticateLiffRequest,
  isLineSelfServiceEnabled,
  isLineTestMode,
  isLineTestUser
} from '@/services/line/lineAuthService';
import { normalizeThaiPhoneNumber } from '@/services/line/lineService';
import { fetchUnifiedCustomerPortfolio } from '@/services/line/lineCustomerDataService';
import { linkVendorRichMenuToUser } from '@/services/line/lineRichMenuService';

const CURRENT_PDPA_VERSION = '2027-01';

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'preview';
    const token = String(body.token || '').trim();
    const pdpaAccepted = Boolean(body.pdpaAccepted);

    if (!token) {
      return NextResponse.json({ success: false, code: 'missing_token', error: 'ไม่พบรหัสลิงก์ยืนยันตัวตน' }, { status: 400 });
    }

    // 1. Verify authentic LINE User ID server-side via LINE OAuth2
    const auth = await authenticateLiffRequest(req, body);
    if (!auth.ok) {
      return NextResponse.json({ success: false, code: 'unauthorized', error: auth.error }, { status: auth.status });
    }

    const { lineUserId, displayName, pictureUrl } = auth;
    const isTestAccount = isLineTestUser(lineUserId);

    if (isLineTestMode() && !isTestAccount) {
      return NextResponse.json({
        success: false,
        code: 'test_mode_only',
        error: 'ระบบบริการตนเองผ่าน LINE อยู่ระหว่างการทดสอบเฉพาะเจ้าหน้าที่ จะเปิดให้ใช้งานเร็วๆ นี้'
      }, { status: 403 });
    }
    if (!isLineSelfServiceEnabled(lineUserId)) {
      return NextResponse.json({
        success: false,
        code: 'disabled',
        error: 'ระบบยังไม่เปิดใช้งานสำหรับบัญชีนี้'
      }, { status: 403 });
    }

    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      return NextResponse.json({ success: false, error: 'ระบบฐานข้อมูลไม่พร้อมใช้งาน' }, { status: 503 });
    }

    // 2. Load & validate invite token
    const { data: invite, error: invErr } = await supabaseAdmin
      .from('line_invite_tokens')
      .select('id, token, phone, customer_name, source_contract_id, target_type, expires_at, status, used_at')
      .eq('token', token)
      .maybeSingle();

    if (invErr) throw invErr;
    if (!invite) {
      return NextResponse.json({
        success: false,
        code: 'not_found',
        error: 'ไม่พบลิงก์ยืนยันตัวตนนี้ กรุณาตรวจสอบกับเจ้าหน้าที่ตลาด'
      }, { status: 404 });
    }

    if (invite.status === 'used') {
      return NextResponse.json({
        success: false,
        code: 'already_used',
        error: 'ลิงก์นี้ถูกใช้งานยืนยันตัวตนไปแล้ว ไม่สามารถใช้งานซ้ำได้'
      }, { status: 410 });
    }

    if (invite.status === 'revoked') {
      return NextResponse.json({
        success: false,
        code: 'revoked',
        error: 'ลิงก์นี้ถูกยกเลิกแล้ว เนื่องจากเจ้าหน้าที่ได้ออกลิงก์ใหม่ กรุณาใช้ลิงก์ล่าสุด'
      }, { status: 410 });
    }

    const expiresMs = new Date(invite.expires_at).getTime();
    if (isNaN(expiresMs) || expiresMs <= Date.now()) {
      if (invite.status === 'active') {
        await supabaseAdmin
          .from('line_invite_tokens')
          .update({ status: 'expired' })
          .eq('id', invite.id);
      }
      return NextResponse.json({
        success: false,
        code: 'expired',
        error: 'ลิงก์ยืนยันตัวตนนี้หมดอายุเกิน 30 นาทีแล้ว กรุณาแจ้งเจ้าหน้าที่ตลาดเพื่อออกลิงก์ใหม่'
      }, { status: 410 });
    }

    const cleanPhone = normalizeThaiPhoneNumber(invite.phone);
    const portfolio = await fetchUnifiedCustomerPortfolio(supabaseAdmin, cleanPhone);

    // 3A. PREVIEW MODE: return all active bills under this phone for customer review + PDPA notice
    if (action === 'preview') {
      return NextResponse.json({
        success: true,
        invite: {
          customerName: portfolio.customerName || invite.customer_name || 'ผู้ค้า',
          phone: cleanPhone,
          expiresAt: invite.expires_at,
          targetType: invite.target_type
        },
        profile: { lineUserId, displayName, pictureUrl },
        portfolio
      });
    }

    // 3B. CONFIRM MODE: require explicit PDPA acceptance, consume token atomically, bind LINE, switch Rich Menu (0 Push Quota!)
    if (action === 'confirm') {
      if (!pdpaAccepted) {
        return NextResponse.json({
          success: false,
          code: 'pdpa_required',
          error: 'กรุณาติ๊กยอมรับประกาศความเป็นส่วนตัว (PDPA) และยืนยันความถูกต้องของข้อมูลก่อนดำเนินการ'
        }, { status: 400 });
      }

      // Guard: prevent real customer whose LINE ID is already bound to a DIFFERENT phone from silently overwriting
      if (!isTestAccount) {
        const { data: curUser } = await supabaseAdmin
          .from('line_users')
          .select('phone')
          .eq('line_user_id', lineUserId)
          .maybeSingle();

        const boundPhone = normalizeThaiPhoneNumber(curUser?.phone || '');
        if (boundPhone && boundPhone !== cleanPhone) {
          return NextResponse.json({
            success: false,
            code: 'line_already_bound_other_phone',
            error: 'บัญชี LINE นี้ถูกผูกกับเบอร์โทรศัพท์อื่นไว้แล้ว กรุณาติดต่อเจ้าหน้าที่ตลาดเพื่อปลดผูกบัญชีก่อน'
          }, { status: 403 });
        }
      }

      const nowIso = new Date().toISOString();

      // Atomic one-time lock: succeed ONLY if status is still 'active' right now!
      const { data: consumed, error: consumeErr } = await supabaseAdmin
        .from('line_invite_tokens')
        .update({
          status: 'used',
          used_at: nowIso,
          used_by_line_user_id: lineUserId
        })
        .eq('id', invite.id)
        .eq('status', 'active')
        .select('id');

      if (consumeErr) throw consumeErr;
      if (!consumed || consumed.length === 0) {
        return NextResponse.json({
          success: false,
          code: 'already_used',
          error: 'ลิงก์นี้ถูกใช้งานไปแล้ว ไม่สามารถใช้ซ้ำได้'
        }, { status: 410 });
      }

      // Bind LINE User ID <-> Phone with PDPA consent evidence
      const { error: upsertErr } = await supabaseAdmin
        .from('line_users')
        .upsert({
          line_user_id: lineUserId,
          phone: cleanPhone,
          display_name: displayName || portfolio.customerName || invite.customer_name || 'ผู้ค้า',
          picture_url: pictureUrl || '',
          pdpa_accepted_at: nowIso,
          pdpa_version: CURRENT_PDPA_VERSION,
          rich_menu_tier: 'vendor',
          updated_at: nowIso
        }, { onConflict: 'line_user_id' });

      if (upsertErr) throw upsertErr;

      // Switch this user's LINE Rich Menu immediately to Vendor 4-button poster (FREE 0 Push Quota!)
      const richMenuRes = await linkVendorRichMenuToUser(lineUserId);

      // Audit log (NO Push Message sent — 0 Quota!)
      await supabaseAdmin.from('activity_logs').insert([{
        id: `ACT-LINE-CONFIRM-${Date.now()}`,
        timestamp: nowIso,
        officer_name: `LINE: ${portfolio.customerName || displayName || cleanPhone}`,
        officer_role: 'Customer',
        action_type: 'LINE_INVITE_CONFIRMED',
        details: `ยืนยันข้อมูลการเช่าและรับทราบ PDPA (${CURRENT_PDPA_VERSION}) ผ่านลิงก์ 30 นาที เบอร์ ${cleanPhone} (สลับเมนูสมาชิก: ${richMenuRes.ok ? 'สำเร็จ' : 'รอระบบ'})`
      }]);

      return NextResponse.json({
        success: true,
        phone: cleanPhone,
        customerName: portfolio.customerName || invite.customer_name || displayName,
        richMenuLinked: Boolean(richMenuRes.ok),
        portfolio,
        message: 'ยืนยันข้อมูลและเปิดใช้งานบัญชีสมาชิกเรียบร้อยแล้ว'
      });
    }

    return NextResponse.json({ success: false, error: 'คำสั่งไม่ถูกต้อง' }, { status: 400 });
  } catch (err) {
    console.error('[LINE Invite Confirm Error]', err);
    return NextResponse.json({ success: false, error: err.message || 'ไม่สามารถดำเนินการได้' }, { status: 500 });
  }
}
