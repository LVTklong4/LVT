import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { normalizeThaiPhoneNumber } from '@/services/line/lineService';
import { authenticateLiffRequest, isLineSelfServiceEnabled } from '@/services/line/lineAuthService';
import { cleanStallName, parseNumber } from '@/utils/numberHelper';
import { formatBookingMonth } from '@/utils/thaiDateHelper';

const ALLOWED_TYPES = new Set(['monthly', 'room', 'storage']);
const MAX_SLIP_BYTES = 5 * 1024 * 1024;

export async function POST(req) {
  try {
    let formData = null;
    try {
      formData = await req.formData();
    } catch (_) {
      formData = null;
    }

    const file = formData?.get('file');
    const idToken = String(formData?.get('idToken') || '');
    const accessToken = String(formData?.get('accessToken') || '');
    const targetType = String(formData?.get('targetType') || 'monthly');
    const targetId = String(formData?.get('targetId') || '');
    const sourceContractId = String(formData?.get('sourceContractId') || '');
    const targetMonth = String(formData?.get('targetMonth') || '');
    const submissionPurpose = String(formData?.get('submissionPurpose') || 'payment');
    const declaredAmount = parseNumber(formData?.get('declaredAmount') || 0);
    const note = String(formData?.get('note') || '').trim();

    const auth = await authenticateLiffRequest(req, { idToken, accessToken });
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    if (!formData) {
      return NextResponse.json({ success: false, error: 'รูปแบบข้อมูลไม่ถูกต้อง กรุณาส่งผ่านแบบฟอร์มแนบสลิป' }, { status: 400 });
    }
    if (!isLineSelfServiceEnabled(auth.lineUserId)) {
      return NextResponse.json({ success: false, error: 'ระบบบริการตนเองยังไม่เปิดใช้งานสำหรับบัญชีนี้' }, { status: 403 });
    }
    if (!ALLOWED_TYPES.has(targetType)) {
      return NextResponse.json({ success: false, error: 'ประเภทบิลไม่ถูกต้อง' }, { status: 400 });
    }
    if (declaredAmount <= 0) {
      return NextResponse.json({ success: false, error: 'กรุณาระบุยอดเงินที่โอนให้มากกว่า 0 บาท' }, { status: 400 });
    }
    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ success: false, error: 'กรุณาแนบรูปสลิปการโอนเงิน' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length === 0 || buffer.length > MAX_SLIP_BYTES) {
      return NextResponse.json({ success: false, error: 'ไฟล์สลิปต้องมีขนาดไม่เกิน 5 MB' }, { status: 400 });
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
      return NextResponse.json({ success: false, error: 'กรุณาผูกเบอร์โทรศัพท์ก่อนส่งสลิป' }, { status: 403 });
    }
    const cleanUserPhone = normalizeThaiPhoneNumber(lineUser.phone);

    let customerName = lineUser.display_name || '';
    let targetLabel = '';
    let resolvedTargetId = targetId;

    // Verify ownership per targetType
    if (targetType === 'monthly') {
      const checkId = submissionPurpose === 'renewal_advance' && sourceContractId ? sourceContractId : targetId;
      const { data: contract } = await supabaseAdmin
        .from('monthly_bookings')
        .select('id, booker_name, phone, stalls, booking_month, total_price, paid_amount, status')
        .eq('id', checkId)
        .maybeSingle();

      if (!contract || contract.status === 'ยกเลิก') {
        return NextResponse.json({ success: false, error: 'ไม่พบรายการเช่าล็อครายเดือนที่ระบุ' }, { status: 404 });
      }
      if (normalizeThaiPhoneNumber(contract.phone) !== cleanUserPhone) {
        return NextResponse.json({ success: false, error: 'ไม่มีสิทธิ์ส่งสลิปสำหรับรายการเช่าล็อคนี้' }, { status: 403 });
      }

      // If a separate next-month targetId was also supplied, verify it belongs to the same customer
      if (targetId && targetId !== checkId) {
        const { data: nextContract } = await supabaseAdmin
          .from('monthly_bookings')
          .select('id, phone, status')
          .eq('id', targetId)
          .maybeSingle();

        if (!nextContract || nextContract.status === 'ยกเลิก' || normalizeThaiPhoneNumber(nextContract.phone) !== cleanUserPhone) {
          return NextResponse.json({ success: false, error: 'ไม่มีสิทธิ์ส่งสลิปสำหรับรายการเช่าล็อคเดือนถัดไปนี้' }, { status: 403 });
        }
      }

      // Strict business rule: renewal advance payment is ONLY allowed once current month is 100% paid
      if (submissionPurpose === 'renewal_advance') {
        const curRem = Math.max(0, parseNumber(contract.total_price) - parseNumber(contract.paid_amount));
        if (curRem > 0) {
          return NextResponse.json({
            success: false,
            error: `กรุณาชำระค่าเช่ารอบ ${formatBookingMonth(contract.booking_month)} ให้ครบก่อน (คงเหลือ ${curRem.toLocaleString('th-TH')} บาท) จึงจะทำรายการต่อล็อคเดือนถัดไปได้`
          }, { status: 400 });
        }
      }

      customerName = contract.booker_name || customerName;
      const stallLabel = cleanStallName(contract.stalls || '-');
      targetLabel = submissionPurpose === 'renewal_advance'
        ? `ต่อล็อค ${stallLabel} (${targetMonth || 'เดือนถัดไป'})`
        : `ล็อค ${stallLabel} (${formatBookingMonth(contract.booking_month)})`;
      if (!resolvedTargetId) resolvedTargetId = contract.id;
    } else if (targetType === 'room') {
      const { data: inv } = await supabaseAdmin
        .from('room_invoices')
        .select('id, invoice_no, contract_id, billing_month, total_amount, paid_amount')
        .eq('id', targetId)
        .maybeSingle();

      if (!inv) {
        return NextResponse.json({ success: false, error: 'ไม่พบใบแจ้งหนี้ห้องเช่านี้' }, { status: 404 });
      }
      const { data: rc } = await supabaseAdmin
        .from('room_contracts')
        .select('id, tenant_name, phone, room_no')
        .eq('id', inv.contract_id)
        .maybeSingle();

      if (!rc || normalizeThaiPhoneNumber(rc.phone) !== cleanUserPhone) {
        return NextResponse.json({ success: false, error: 'ไม่มีสิทธิ์ส่งสลิปสำหรับห้องเช่านี้' }, { status: 403 });
      }
      customerName = rc.tenant_name || customerName;
      targetLabel = `ห้อง ${rc.room_no} (${formatBookingMonth(inv.billing_month)})`;
    } else if (targetType === 'storage') {
      const { data: st } = await supabaseAdmin
        .from('storage')
        .select('id, owner_name, phone, stall_name, end_date')
        .eq('id', targetId)
        .maybeSingle();

      if (!st || normalizeThaiPhoneNumber(st.phone) !== cleanUserPhone) {
        return NextResponse.json({ success: false, error: 'ไม่พบรายการฝากของหรือไม่มีสิทธิ์เข้าถึง' }, { status: 403 });
      }
      customerName = st.owner_name || customerName;
      targetLabel = `ฝากของ ล็อค ${cleanStallName(st.stall_name)}`;
    }

    // Always compute SHA-256 hash strictly server-side (never trust client-provided hash)
    const slipHash = crypto.createHash('sha256').update(buffer).digest('hex');
    const [dupTxnRes, dupSubRes] = await Promise.all([
      supabaseAdmin.from('transactions').select('id').eq('slip_hash', slipHash).limit(1),
      supabaseAdmin.from('payment_slip_submissions').select('id').eq('slip_hash', slipHash).neq('status', 'rejected').limit(1)
    ]);
    const isDuplicateHash = Boolean((dupTxnRes.data?.length || 0) > 0 || (dupSubRes.data?.length || 0) > 0);

    // Upload compressed slip to private bucket 'payment-slips'
    const mime = file.type || 'image/webp';
    const ext = mime.includes('webp') ? 'webp' : (mime.includes('png') ? 'png' : 'jpg');
    const now = new Date();
    const ymFolder = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const safeId = String(resolvedTargetId || 'item').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    const slipPath = `line/${targetType}/${ymFolder}/${safeId}_${Date.now()}.${ext}`;

    const { error: uploadErr } = await supabaseAdmin.storage
      .from('payment-slips')
      .upload(slipPath, buffer, { contentType: mime, upsert: false });

    if (uploadErr) throw uploadErr;

    const { data: inserted, error: insErr } = await supabaseAdmin
      .from('payment_slip_submissions')
      .insert([{
        line_user_id: auth.lineUserId,
        phone: cleanUserPhone,
        customer_name: customerName,
        target_type: targetType,
        target_id: resolvedTargetId,
        source_contract_id: sourceContractId || null,
        submission_purpose: submissionPurpose,
        target_month: targetMonth || null,
        target_label: targetLabel,
        declared_amount: declaredAmount,
        slip_path: slipPath,
        slip_hash: slipHash,
        is_duplicate_hash: isDuplicateHash,
        status: 'pending',
        note: note || null
      }])
      .select('id')
      .single();

    if (insErr) throw insErr;

    await supabaseAdmin.from('activity_logs').insert([{
      id: `ACT-LINE-SLIP-${Date.now()}`,
      timestamp: new Date().toISOString(),
      officer_name: `LINE: ${customerName || 'ผู้ค้า'}`,
      officer_role: 'Customer',
      action_type: submissionPurpose === 'renewal_advance' ? 'LINE_RENEWAL_SLIP' : 'LINE_SLIP_SUBMIT',
      details: `ส่งสลิปผ่าน LINE ${targetLabel} ยอด ${declaredAmount.toLocaleString('th-TH')} บาท${isDuplicateHash ? ' [ตรวจพบแฮชสลิปซ้ำ]' : ''}`
    }]);

    return NextResponse.json({
      success: true,
      submissionId: inserted?.id,
      isDuplicateHash,
      message: submissionPurpose === 'renewal_advance'
        ? 'ส่งหลักฐานชำระเงินต่อล็อคเรียบร้อยแล้ว เจ้าหน้าที่จะตรวจสอบและอนุมัติให้โดยเร็ว'
        : 'ส่งสลิปการโอนเงินเรียบร้อยแล้ว เจ้าหน้าที่จะตรวจสอบและตัดยอดให้โดยเร็ว'
    });
  } catch (err) {
    console.error('[LINE Submit Slip API Error]', err);
    return NextResponse.json({ success: false, error: err.message || 'ส่งสลิปไม่สำเร็จ' }, { status: 500 });
  }
}
