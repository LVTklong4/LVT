import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireStaffApiAuth } from '@/lib/serverAuth';
import { getLineLiffId } from '@/services/line/lineAuthService';
import { syncMemberRichMenuByPhone } from '@/services/line/lineRichMenuService';
import {
  fetchLineInboxSnapshot,
  approveLineSlipSubmission
} from '@/services/line/lineInboxService';
import { parseNumber, cleanStallName } from '@/utils/numberHelper';

export async function GET(req) {
  const auth = await requireStaffApiAuth(req);
  if (auth.error) return auth.error;

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, error: 'Database admin client unavailable' }, { status: 503 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const monthKey = searchParams.get('month') || '';
    const countsOnly = searchParams.get('countsOnly') === 'true';

    const data = await fetchLineInboxSnapshot(supabaseAdmin, { monthKey, countsOnly });
    return NextResponse.json({ success: true, ...data });
  } catch (err) {
    console.error('[LINE Inbox GET Error]', err);
    return NextResponse.json({ success: false, error: err.message || 'โหลดข้อมูลศูนย์รับเรื่องไม่สำเร็จ' }, { status: 500 });
  }
}

export async function POST(req) {
  const auth = await requireStaffApiAuth(req);
  if (auth.error) return auth.error;

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, error: 'Database admin client unavailable' }, { status: 503 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { action } = body;
    const nowIso = new Date().toISOString();
    const officerName = auth.admin?.name || auth.admin?.email || 'Admin';

    // 1. Approve slip -> posts real payment to transactions + monthly_bookings / room_invoices
    if (action === 'approve_slip') {
      const result = await approveLineSlipSubmission(supabaseAdmin, {
        submissionId: body.submissionId,
        approvedAmount: body.approvedAmount,
        admin: auth.admin
      });
      return NextResponse.json({
        success: true,
        ...result,
        message: 'อนุมัติสลิปและบันทึกรับชำระเงินเรียบร้อยแล้ว'
      });
    }

    // 2. Reject slip with reason -> notifies customer (respecting test mode)
    if (action === 'reject_slip') {
      const { submissionId, rejectReason = '' } = body;
      const reasonText = String(rejectReason || '').trim() || 'สลิปไม่ชัดเจนหรือยอดเงินไม่ตรง กรุณาส่งใหม่อีกครั้ง';

      const { data: sub } = await supabaseAdmin
        .from('payment_slip_submissions')
        .select('*')
        .eq('id', submissionId)
        .maybeSingle();

      if (!sub) return NextResponse.json({ success: false, error: 'ไม่พบรายการสลิป' }, { status: 404 });
      if (sub.status !== 'pending') return NextResponse.json({ success: false, error: 'รายการนี้ถูกดำเนินการไปแล้ว' }, { status: 409 });

      const { error: updErr } = await supabaseAdmin
        .from('payment_slip_submissions')
        .update({
          status: 'rejected',
          reject_reason: reasonText,
          reviewed_by: officerName,
          reviewed_at: nowIso,
          updated_at: nowIso
        })
        .eq('id', submissionId);
      if (updErr) throw updErr;

      await supabaseAdmin.from('activity_logs').insert([{
        id: `ACT-LINE-REJ-${Date.now()}`,
        timestamp: nowIso,
        officer_name: officerName,
        officer_role: auth.admin?.role || 'Staff',
        action_type: 'LINE_SLIP_REJECTED',
        details: `ปฏิเสธสลิป LINE ${sub.customer_name} (${sub.target_label}): ${reasonText}`
      }]);

      let lineDisplayName = '';
      if (sub.line_user_id) {
        const { data: lu } = await supabaseAdmin
          .from('line_users')
          .select('display_name')
          .eq('line_user_id', sub.line_user_id)
          .maybeSingle();
        lineDisplayName = lu?.display_name || '';
      }

      const liffUrl = `https://liff.line.me/${getLineLiffId()}?tab=overview`;
      const copyReplyText = `⚠️ แจ้งผลการตรวจสอบสลิป (${sub.target_label})\nยังไม่สามารถอนุมัติได้ เนื่องจาก: ${reasonText}\nกรุณาส่งสลิปใหม่อีกครั้งผ่านศูนย์บริการ: ${liffUrl}`;

      return NextResponse.json({
        success: true,
        copyReplyText,
        lineDisplayName,
        customerName: sub.customer_name || '',
        message: 'ปฏิเสธสลิปเรียบร้อยแล้ว (คัดลอกข้อความแจ้งลูกค้าด้านบนได้ฟรี 0 โควตา)'
      });
    }

    // 3. Confirm Non-Renewal Request (staff manually closes process after checking balance)
    if (action === 'confirm_non_renewal') {
      const { requestId, reviewNote = '' } = body;
      const { data: reqRow } = await supabaseAdmin
        .from('line_service_requests')
        .select('*')
        .eq('id', requestId)
        .maybeSingle();

      if (!reqRow) return NextResponse.json({ success: false, error: 'ไม่พบคำร้อง' }, { status: 404 });
      if (reqRow.status !== 'pending') return NextResponse.json({ success: false, error: 'คำร้องนี้ถูกปิดไปแล้ว' }, { status: 409 });

      const { error: mbErr } = await supabaseAdmin
        .from('monthly_bookings')
        .update({ renewal_status: 'ไม่ต่อสัญญา', updated_at: nowIso })
        .eq('id', reqRow.contract_id);
      if (mbErr) throw mbErr;

      const { error: reqErr } = await supabaseAdmin
        .from('line_service_requests')
        .update({
          status: 'confirmed',
          reviewed_by: officerName,
          reviewed_at: nowIso,
          review_note: String(reviewNote || '').trim() || 'เจ้าหน้าที่ตรวจสอบและยืนยันไม่ต่อล็อคเดือนถัดไปแล้ว',
          updated_at: nowIso
        })
        .eq('id', requestId);
      if (reqErr) throw reqErr;

      await supabaseAdmin.from('activity_logs').insert([{
        id: `ACT-LINE-NR-OK-${Date.now()}`,
        timestamp: nowIso,
        officer_name: officerName,
        officer_role: auth.admin?.role || 'Staff',
        action_type: 'LINE_NON_RENEWAL_CONFIRMED',
        details: `ยืนยันไม่ต่อล็อคเดือนถัดไป ${reqRow.customer_name} ล็อค ${reqRow.stalls} (${reqRow.booking_month})`
      }]);

      // Safely downgrade Rich Menu ONLY if customer has no other active/unpaid assets
      if (reqRow.phone) {
        await syncMemberRichMenuByPhone(supabaseAdmin, reqRow.phone).catch(() => {});
      }

      let lineDisplayName = '';
      if (reqRow.line_user_id) {
        const { data: lu } = await supabaseAdmin
          .from('line_users')
          .select('display_name')
          .eq('line_user_id', reqRow.line_user_id)
          .maybeSingle();
        lineDisplayName = lu?.display_name || '';
      }

      const copyReplyText = `📋 เจ้าหน้าที่ได้รับทราบและบันทึกการ "ไม่ต่อล็อคเดือนถัดไป" ล็อค ${reqRow.stalls} (${reqRow.booking_month}) เรียบร้อยแล้วค่ะ ขอบคุณที่ร่วมค้าขายกับตลาดนัดลาดสวายวินเทจ`;

      return NextResponse.json({
        success: true,
        copyReplyText,
        lineDisplayName,
        customerName: reqRow.customer_name || '',
        message: 'ยืนยันการไม่ต่อล็อคเรียบร้อยแล้ว'
      });
    }

    // 4. Cancel Non-Renewal Request (customer decided to keep stall)
    if (action === 'cancel_non_renewal') {
      const { requestId, reviewNote = '' } = body;
      const { data: reqRow } = await supabaseAdmin
        .from('line_service_requests')
        .select('*')
        .eq('id', requestId)
        .maybeSingle();

      if (!reqRow) return NextResponse.json({ success: false, error: 'ไม่พบคำร้อง' }, { status: 404 });

      await supabaseAdmin
        .from('line_service_requests')
        .update({
          status: 'cancelled',
          reviewed_by: officerName,
          reviewed_at: nowIso,
          review_note: String(reviewNote || '').trim() || 'ยกเลิกคำร้อง (ต่อล็อคตามปกติ)',
          updated_at: nowIso
        })
        .eq('id', requestId);

      let lineDisplayName = '';
      if (reqRow.line_user_id) {
        const { data: lu } = await supabaseAdmin
          .from('line_users')
          .select('display_name')
          .eq('line_user_id', reqRow.line_user_id)
          .maybeSingle();
        lineDisplayName = lu?.display_name || '';
      }

      const copyReplyText = `ℹ️ ยกเลิกคำร้องแจ้งไม่ต่อล็อค ล็อค ${reqRow.stalls} เรียบร้อยแล้ว สามารถชำระเงินต่อล็อคได้ตามปกติค่ะ`;

      return NextResponse.json({
        success: true,
        copyReplyText,
        lineDisplayName,
        customerName: reqRow.customer_name || '',
        message: 'ยกเลิกคำร้องเรียบร้อยแล้ว'
      });
    }

    // 5. Staff manual release of Unconfirmed Renewal -> marks non-renewal & releases unpaid next-month stalls
    if (action === 'release_unconfirmed_next_month') {
      const { contractId, nextContractId } = body;
      if (!contractId) return NextResponse.json({ success: false, error: 'ไม่พบรหัสรายการเช่าล็อค' }, { status: 400 });

      const { data: cur } = await supabaseAdmin
        .from('monthly_bookings')
        .select('id, booker_name, phone, stalls, booking_month')
        .eq('id', contractId)
        .maybeSingle();
      if (!cur) return NextResponse.json({ success: false, error: 'ไม่พบรายการเช่าล็อคเดือนปัจจุบัน' }, { status: 404 });

      let releasedNextMsg = '';
      if (nextContractId) {
        const { data: nextC } = await supabaseAdmin
          .from('monthly_bookings')
          .select('id, paid_amount, booking_month, stalls')
          .eq('id', nextContractId)
          .maybeSingle();

        if (nextC) {
          if (parseNumber(nextC.paid_amount) > 0) {
            return NextResponse.json({
              success: false,
              error: `ไม่สามารถปลดล็อคอัตโนมัติได้ เนื่องจากรายการเช่าล็อคเดือนถัดไปมียอดชำระแล้ว ${parseNumber(nextC.paid_amount).toLocaleString('th-TH')} บาท กรุณาจัดการผ่านหน้ารายเดือนโดยตรง`
            }, { status: 409 });
          }

          await supabaseAdmin
            .from('bookings')
            .delete()
            .eq('master_id', nextContractId);

          await supabaseAdmin
            .from('monthly_bookings')
            .update({
              status: 'ยกเลิก',
              note: `ปลดล็อคเนื่องจากไม่ยืนยันต่อล็อคภายในกำหนด โดย ${officerName}`,
              updated_at: nowIso
            })
            .eq('id', nextContractId);

          releasedNextMsg = ` และปลดล็อคเดือนถัดไป (${nextC.booking_month}) คืนเป็นล็อคว่างแล้ว`;
        }
      }

      const { error: curErr } = await supabaseAdmin
        .from('monthly_bookings')
        .update({ renewal_status: 'ไม่ต่อสัญญา', updated_at: nowIso })
        .eq('id', contractId);
      if (curErr) throw curErr;

      // Safely downgrade Rich Menu ONLY if customer has no other active/unpaid assets
      if (cur.phone) {
        await syncMemberRichMenuByPhone(supabaseAdmin, cur.phone).catch(() => {});
      }

      await supabaseAdmin.from('activity_logs').insert([{
        id: `ACT-RELEASE-NR-${Date.now()}`,
        timestamp: nowIso,
        officer_name: officerName,
        officer_role: auth.admin?.role || 'Staff',
        action_type: 'STAFF_RELEASE_UNCONFIRMED_RENEWAL',
        details: `ตั้งไม่ต่อล็อค ${cur.booker_name} ล็อค ${cleanStallName(cur.stalls)} (${cur.booking_month})${releasedNextMsg}`
      }]);

      return NextResponse.json({
        success: true,
        message: `บันทึกไม่ต่อล็อค ล็อค ${cleanStallName(cur.stalls)}${releasedNextMsg}`
      });
    }

    return NextResponse.json({ success: false, error: 'คำสั่งไม่ถูกต้อง' }, { status: 400 });
  } catch (err) {
    console.error('[LINE Inbox POST Error]', err);
    return NextResponse.json({ success: false, error: err.message || 'ดำเนินการไม่สำเร็จ' }, { status: 500 });
  }
}
