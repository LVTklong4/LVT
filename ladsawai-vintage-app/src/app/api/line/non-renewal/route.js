import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { normalizeThaiPhoneNumber } from '@/services/line/lineService';
import { authenticateLiffRequest, isLineSelfServiceEnabled } from '@/services/line/lineAuthService';
import { cleanStallName } from '@/utils/numberHelper';
import { formatBookingMonth } from '@/utils/thaiDateHelper';

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const { contractId, reason = '' } = body;

    const auth = await authenticateLiffRequest(req, body);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    if (!isLineSelfServiceEnabled(auth.lineUserId)) {
      return NextResponse.json({ success: false, error: 'ระบบบริการตนเองยังไม่เปิดใช้งานสำหรับบัญชีนี้' }, { status: 403 });
    }
    if (!contractId) {
      return NextResponse.json({ success: false, error: 'กรุณาระบุรหัสรายการเช่าล็อค' }, { status: 400 });
    }

    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      return NextResponse.json({ success: false, error: 'ระบบฐานข้อมูลไม่พร้อมใช้งาน' }, { status: 503 });
    }

    const { data: lineUser } = await supabaseAdmin
      .from('line_users')
      .select('phone, display_name')
      .eq('line_user_id', auth.lineUserId)
      .maybeSingle();

    if (!lineUser?.phone) {
      return NextResponse.json({ success: false, error: 'กรุณาผูกเบอร์โทรศัพท์ก่อนทำรายการ' }, { status: 403 });
    }

    const { data: contract } = await supabaseAdmin
      .from('monthly_bookings')
      .select('id, booker_name, phone, stalls, booking_month, renewal_status, status')
      .eq('id', contractId)
      .maybeSingle();

    if (!contract || contract.status === 'ยกเลิก') {
      return NextResponse.json({ success: false, error: 'ไม่พบรายการเช่าล็อครายเดือนนี้' }, { status: 404 });
    }
    if (normalizeThaiPhoneNumber(contract.phone) !== normalizeThaiPhoneNumber(lineUser.phone)) {
      return NextResponse.json({ success: false, error: 'ไม่มีสิทธิ์แจ้งรายการสำหรับล็อคนี้' }, { status: 403 });
    }
    if (contract.renewal_status === 'ไม่ต่อสัญญา') {
      return NextResponse.json({ success: false, error: 'รายการเช่าล็อคนี้ถูกบันทึกเป็นไม่ต่อล็อคเรียบร้อยแล้ว' }, { status: 409 });
    }

    const { data: existing } = await supabaseAdmin
      .from('line_service_requests')
      .select('id')
      .eq('contract_id', contractId)
      .eq('request_type', 'non_renewal')
      .eq('status', 'pending')
      .limit(1);

    if (existing && existing.length > 0) {
      return NextResponse.json({
        success: false,
        error: 'ท่านได้ส่งคำร้องแจ้งไม่ต่อล็อคไว้แล้ว อยู่ระหว่างรอเจ้าหน้าที่ตรวจสอบ'
      }, { status: 409 });
    }

    const cleanStalls = cleanStallName(contract.stalls || '-');
    const monthLabel = formatBookingMonth(contract.booking_month);

    const { data: inserted, error: insErr } = await supabaseAdmin
      .from('line_service_requests')
      .insert([{
        line_user_id: auth.lineUserId,
        phone: normalizeThaiPhoneNumber(lineUser.phone),
        customer_name: contract.booker_name || lineUser.display_name || '',
        request_type: 'non_renewal',
        contract_id: contract.id,
        stalls: cleanStalls,
        booking_month: monthLabel,
        reason: String(reason || '').trim() || 'ผู้ค้าแจ้งความประสงค์ไม่ต่อล็อคผ่าน LINE',
        status: 'pending'
      }])
      .select('id')
      .single();

    if (insErr) throw insErr;

    await supabaseAdmin.from('activity_logs').insert([{
      id: `ACT-LINE-NONREN-${Date.now()}`,
      timestamp: new Date().toISOString(),
      officer_name: `LINE: ${contract.booker_name || lineUser.display_name || 'ผู้ค้า'}`,
      officer_role: 'Customer',
      action_type: 'LINE_NON_RENEWAL_REQUEST',
      details: `ส่งคำร้องแจ้งไม่ต่อล็อค ล็อค ${cleanStalls} (${monthLabel}) รอเจ้าหน้าที่ตรวจสอบ`
    }]);

    return NextResponse.json({
      success: true,
      requestId: inserted?.id,
      message: 'ส่งความประสงค์ไม่ต่อล็อคเรียบร้อยแล้ว เจ้าหน้าที่จะตรวจสอบยอดค้างและยืนยันให้ต่อไป'
    });
  } catch (err) {
    console.error('[LINE Non-Renewal API Error]', err);
    return NextResponse.json({ success: false, error: err.message || 'เกิดข้อผิดพลาด' }, { status: 500 });
  }
}
