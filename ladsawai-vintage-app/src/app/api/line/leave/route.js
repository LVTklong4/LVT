import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { normalizeThaiPhoneNumber } from '@/services/line/lineService';
import { authenticateLiffRequest, isLineSelfServiceEnabled } from '@/services/line/lineAuthService';
import { getBangkokNow } from '@/services/line/lineCustomerDataService';
import { cleanStallName, parseNumber } from '@/utils/numberHelper';

function getBangkokDateStr(dt) {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

/**
 * Checks whether a market date is still before the 12:00 PM Bangkok cutoff on that market day.
 */
function isBeforeMarketDayNoonCutoff(targetDateStr, bangkokNow) {
  const todayStr = getBangkokDateStr(bangkokNow);
  if (targetDateStr > todayStr) return true;
  if (targetDateStr < todayStr) return false;
  return bangkokNow.getHours() < 12;
}

async function verifyContractOwnership(supabaseAdmin, lineUserId, contractId) {
  const { data: lineUser } = await supabaseAdmin
    .from('line_users')
    .select('phone, display_name')
    .eq('line_user_id', lineUserId)
    .maybeSingle();

  if (!lineUser?.phone) return { ok: false, status: 403, error: 'กรุณาผูกเบอร์โทรศัพท์กับ LINE ก่อนทำรายการ' };

  const { data: contract } = await supabaseAdmin
    .from('monthly_bookings')
    .select('id, booker_name, phone, stalls, booking_month, total_price, paid_amount, status')
    .eq('id', contractId)
    .maybeSingle();

  if (!contract || contract.status === 'ยกเลิก') {
    return { ok: false, status: 404, error: 'ไม่พบรายการเช่าล็อครายเดือนที่ระบุ' };
  }

  if (normalizeThaiPhoneNumber(contract.phone) !== normalizeThaiPhoneNumber(lineUser.phone)) {
    return { ok: false, status: 403, error: 'ไม่มีสิทธิ์เข้าถึงรายการเช่าล็อครายเดือนนี้' };
  }

  return { ok: true, lineUser, contract };
}

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const { action = 'list', contractId, date } = body;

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

    const owned = await verifyContractOwnership(supabaseAdmin, auth.lineUserId, contractId);
    if (!owned.ok) {
      return NextResponse.json({ success: false, error: owned.error }, { status: owned.status });
    }

    const { contract } = owned;
    const bangkokNow = getBangkokNow(new Date());
    const todayStr = getBangkokDateStr(bangkokNow);

    // 1. LIST upcoming market days for this contract
    if (action === 'list') {
      const { data: rows, error } = await supabaseAdmin
        .from('bookings')
        .select('id, date, stall_name, status, note')
        .eq('master_id', contractId)
        .gte('date', todayStr)
        .order('date', { ascending: true });

      if (error) throw error;

      const byDate = new Map();
      (rows || []).forEach(r => {
        if (!byDate.has(r.date)) {
          byDate.set(r.date, { date: r.date, stalls: [], bookingIds: [], isOnLeave: true });
        }
        const entry = byDate.get(r.date);
        const sClean = cleanStallName(r.stall_name);
        if (sClean && !entry.stalls.includes(sClean)) entry.stalls.push(sClean);
        entry.bookingIds.push(r.id);
        if (r.status !== 'ลา') entry.isOnLeave = false;
      });

      const datesList = Array.from(byDate.values());

      // Check if any on-leave date has already been rebooked by a daily vendor
      const leaveDates = datesList.filter(d => d.isOnLeave).map(d => d.date);
      const rebookedSet = new Set();
      if (leaveDates.length > 0) {
        const { data: others } = await supabaseAdmin
          .from('bookings')
          .select('date, stall_name, master_id, status')
          .in('date', leaveDates)
          .neq('status', 'ลา')
          .neq('status', 'ยกเลิก');

        (others || []).forEach(o => {
          if (o.master_id === contractId) return;
          const cleanOther = cleanStallName(o.stall_name);
          const matchDay = datesList.find(d => d.date === o.date);
          if (matchDay && matchDay.stalls.includes(cleanOther)) {
            rebookedSet.add(o.date);
          }
        });
      }

      const items = datesList.map(d => {
        const beforeCutoff = isBeforeMarketDayNoonCutoff(d.date, bangkokNow);
        const isRebooked = rebookedSet.has(d.date);
        return {
          date: d.date,
          stalls: d.stalls,
          isOnLeave: d.isOnLeave,
          beforeCutoff,
          isRebooked,
          canLeave: !d.isOnLeave && beforeCutoff,
          canCancelLeave: d.isOnLeave && beforeCutoff && !isRebooked
        };
      });

      return NextResponse.json({ success: true, todayStr, items });
    }

    // 2. SUBMIT LEAVE for a specific market date (before 12:00 PM on that market day)
    if (action === 'leave') {
      if (!date) return NextResponse.json({ success: false, error: 'กรุณาเลือกวันที่ต้องการลาหยุด' }, { status: 400 });
      if (!isBeforeMarketDayNoonCutoff(date, bangkokNow)) {
        return NextResponse.json({
          success: false,
          error: 'เลยเวลาตัดรอบแจ้งลาหยุดแล้ว (ตัดรอบก่อน 12:00 น. ของวันตลาด) กรุณาติดต่อเจ้าหน้าที่โดยตรง'
        }, { status: 400 });
      }

      const { data: targetRows, error: fetchErr } = await supabaseAdmin
        .from('bookings')
        .select('id, stall_name, status')
        .eq('master_id', contractId)
        .eq('date', date);

      if (fetchErr) throw fetchErr;
      if (!targetRows || targetRows.length === 0) {
        return NextResponse.json({ success: false, error: 'ไม่พบคิวลงขายของท่านในวันที่เลือก' }, { status: 404 });
      }

      const { error: updErr } = await supabaseAdmin
        .from('bookings')
        .update({ status: 'ลา', note: 'แจ้งลาผ่าน LINE คืนล็อคขายรายวัน' })
        .eq('master_id', contractId)
        .eq('date', date);

      if (updErr) throw updErr;

      const stallsStr = targetRows.map(r => cleanStallName(r.stall_name)).join(', ');
      await supabaseAdmin.from('activity_logs').insert([{
        id: `ACT-LINE-LEAVE-${Date.now()}`,
        timestamp: new Date().toISOString(),
        officer_name: `LINE: ${contract.booker_name || auth.displayName || 'ผู้ค้า'}`,
        officer_role: 'Customer',
        action_type: 'LINE_LEAVE_NOTICE',
        details: `แจ้งลาหยุดผ่าน LINE วันที่ ${date} ล็อค ${stallsStr} (${contract.booking_month})`
      }]);

      return NextResponse.json({
        success: true,
        message: `บันทึกแจ้งลาหยุดวันที่ ${date} (ล็อค ${stallsStr}) เรียบร้อยแล้ว`
      });
    }

    // 3. CANCEL LEAVE (only before 12:00 PM and if no daily vendor already booked the stall)
    if (action === 'cancel_leave') {
      if (!date) return NextResponse.json({ success: false, error: 'กรุณาเลือกวันที่' }, { status: 400 });
      if (!isBeforeMarketDayNoonCutoff(date, bangkokNow)) {
        return NextResponse.json({
          success: false,
          error: 'เลยเวลาตัดรอบ 12:00 น. ของวันตลาดแล้ว กรุณาติดต่อเจ้าหน้าที่โดยตรง'
        }, { status: 400 });
      }

      const { data: myRows } = await supabaseAdmin
        .from('bookings')
        .select('id, stall_name')
        .eq('master_id', contractId)
        .eq('date', date);

      if (!myRows || myRows.length === 0) {
        return NextResponse.json({ success: false, error: 'ไม่พบรายการในวันที่เลือก' }, { status: 404 });
      }

      const myStalls = myRows.map(r => cleanStallName(r.stall_name));
      const { data: conflicts } = await supabaseAdmin
        .from('bookings')
        .select('id, stall_name, master_id, status')
        .eq('date', date)
        .neq('status', 'ลา')
        .neq('status', 'ยกเลิก');

      const hasConflict = (conflicts || []).some(
        c => c.master_id !== contractId && myStalls.includes(cleanStallName(c.stall_name))
      );
      if (hasConflict) {
        return NextResponse.json({
          success: false,
          error: 'ไม่สามารถยกเลิกการลาได้ เนื่องจากมีผู้ค้ารายวันจองล็อคนี้แทนแล้ว กรุณาติดต่อเจ้าหน้าที่'
        }, { status: 409 });
      }

      const restoredStatus = parseNumber(contract.paid_amount) >= parseNumber(contract.total_price)
        ? 'ชำระแล้ว'
        : 'ค้างชำระ';

      const { error: restoreErr } = await supabaseAdmin
        .from('bookings')
        .update({ status: restoredStatus, note: 'ยกเลิกแจ้งลาผ่าน LINE' })
        .eq('master_id', contractId)
        .eq('date', date);

      if (restoreErr) throw restoreErr;

      await supabaseAdmin.from('activity_logs').insert([{
        id: `ACT-LINE-UNLEAVE-${Date.now()}`,
        timestamp: new Date().toISOString(),
        officer_name: `LINE: ${contract.booker_name || auth.displayName || 'ผู้ค้า'}`,
        officer_role: 'Customer',
        action_type: 'LINE_LEAVE_CANCEL',
        details: `ยกเลิกแจ้งลาหยุดผ่าน LINE วันที่ ${date} ล็อค ${myStalls.join(', ')}`
      }]);

      return NextResponse.json({
        success: true,
        message: `ยกเลิกการลาหยุดวันที่ ${date} เรียบร้อยแล้ว`
      });
    }

    return NextResponse.json({ success: false, error: 'คำสั่งไม่ถูกต้อง' }, { status: 400 });
  } catch (err) {
    console.error('[LINE Leave API Error]', err);
    return NextResponse.json({ success: false, error: err.message || 'เกิดข้อผิดพลาด' }, { status: 500 });
  }
}
