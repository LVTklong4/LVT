import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireStaffApiAuth } from '@/lib/serverAuth';
import { parseNumber, cleanStallName } from '@/utils/numberHelper';

const STAFF_EDIT_WINDOW_MINUTES = 10;
const ALLOWED_METHODS = new Set(['เงินสด', 'โอนเงิน']);

function parseCashTransferTotals(methodStr, fallbackAmount = 0) {
  const str = String(methodStr || '').trim();
  const amt = parseNumber(fallbackAmount);
  if (!str) return { cash: 0, transfer: 0 };
  if (str.includes('+') || str.includes(':')) {
    let cash = 0;
    let transfer = 0;
    str.split('+').forEach(part => {
      const seg = part.trim();
      if (!seg) return;
      if (seg.includes(':')) {
        const [m, v] = seg.split(':');
        const val = parseNumber(v);
        if (m.includes('สด')) cash += val;
        else if (m.includes('โอน')) transfer += val;
      } else if (seg.includes('สด')) {
        cash += amt;
      } else if (seg.includes('โอน')) {
        transfer += amt;
      }
    });
    return { cash, transfer };
  }
  if (str.includes('สด')) return { cash: amt, transfer: 0 };
  if (str.includes('โอน')) return { cash: 0, transfer: amt };
  return { cash: 0, transfer: 0 };
}

function getBangkokDateStr(isoStr) {
  const dt = new Date(isoStr);
  if (isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
}

async function evaluateEditEligibility(supabaseAdmin, bookingId, role) {
  const { data: booking, error: bErr } = await supabaseAdmin
    .from('bookings')
    .select('id, date, stall_name, booker_name, total_price, payment_method, status, type, master_id')
    .eq('id', bookingId)
    .maybeSingle();

  if (bErr) throw bErr;
  if (!booking) {
    return { ok: false, status: 404, error: 'ไม่พบข้อมูลการจองนี้' };
  }

  const isPaidBooking = booking.status === 'ชำระแล้ว' || booking.status === 'ไม่ว่าง';
  if (!isPaidBooking) {
    return { ok: true, canEdit: false, reason: 'not_paid', booking, txns: [] };
  }

  // Gather sibling booking IDs if grouped by master_id on the same date
  let bookingIds = [booking.id];
  if (booking.master_id) {
    const { data: siblings } = await supabaseAdmin
      .from('bookings')
      .select('id')
      .eq('date', booking.date)
      .eq('master_id', booking.master_id)
      .neq('status', 'ลา');
    if (siblings && siblings.length > 0) {
      bookingIds = Array.from(new Set(siblings.map(s => s.id)));
    }
  }

  const { data: txns, error: tErr } = await supabaseAdmin
    .from('transactions')
    .select('id, booking_ref, date, total_amount, method, timestamp, created_at, closing_id')
    .in('booking_ref', bookingIds)
    .order('timestamp', { ascending: false });

  if (tErr) throw tErr;
  if (!txns || txns.length === 0) {
    return { ok: true, canEdit: false, reason: 'no_payment_record', booking, bookingIds, txns: [] };
  }

  // Check if already locked by Daily Closing (either closing_id stamped OR closed_at >= payment timestamp)
  const latestTxn = txns[0];
  const paidIso = latestTxn.timestamp || latestTxn.created_at;
  const paidMs = paidIso ? new Date(paidIso).getTime() : NaN;
  if (isNaN(paidMs)) {
    return { ok: true, canEdit: false, reason: 'invalid_timestamp', booking, bookingIds, txns };
  }

  const hasStampedClosing = txns.some(t => Boolean(t.closing_id));
  if (hasStampedClosing) {
    return { ok: true, canEdit: false, isClosed: true, reason: 'daily_closed', booking, bookingIds, txns, paidMs };
  }

  const payDateBangkok = getBangkokDateStr(paidIso);
  if (payDateBangkok) {
    const { data: closingRow } = await supabaseAdmin
      .from('daily_closings')
      .select('status, closed_at')
      .eq('date', payDateBangkok)
      .maybeSingle();

    if (closingRow?.status === 'CLOSED' && closingRow.closed_at) {
      const closedMs = new Date(closingRow.closed_at).getTime();
      if (!isNaN(closedMs) && closedMs >= paidMs) {
        return { ok: true, canEdit: false, isClosed: true, reason: 'daily_closed', booking, bookingIds, txns, paidMs };
      }
    }
  }

  const elapsedMinutes = (Date.now() - paidMs) / 60000;
  const isAdmin = role === 'admin' || role === 'super_admin';
  const withinWindow = elapsedMinutes <= STAFF_EDIT_WINDOW_MINUTES;

  return {
    ok: true,
    canEdit: isAdmin ? true : withinWindow,
    isAdmin,
    isClosed: false,
    elapsedMinutes: Math.max(0, elapsedMinutes),
    reason: isAdmin || withinWindow ? 'eligible' : 'window_expired',
    booking,
    bookingIds,
    txns,
    paidMs
  };
}

export async function GET(req) {
  const auth = await requireStaffApiAuth(req);
  if (auth.error) return auth.error;

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, error: 'ระบบฐานข้อมูลไม่พร้อมใช้งาน' }, { status: 503 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const bookingId = (searchParams.get('bookingId') || '').trim();
    if (!bookingId) {
      return NextResponse.json({ success: false, error: 'กรุณาระบุรหัสการจอง' }, { status: 400 });
    }

    const check = await evaluateEditEligibility(supabaseAdmin, bookingId, auth.role);
    if (!check.ok) {
      return NextResponse.json({ success: false, error: check.error }, { status: check.status });
    }

    return NextResponse.json({
      success: true,
      canEdit: Boolean(check.canEdit),
      isAdmin: Boolean(check.isAdmin),
      isClosed: Boolean(check.isClosed),
      reason: check.reason
    });
  } catch (err) {
    console.error('[PaymentMethod GET Error]', err);
    return NextResponse.json({ success: false, error: err.message || 'ตรวจสอบสิทธิ์ไม่สำเร็จ' }, { status: 500 });
  }
}

export async function PATCH(req) {
  const auth = await requireStaffApiAuth(req);
  if (auth.error) return auth.error;

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, error: 'ระบบฐานข้อมูลไม่พร้อมใช้งาน' }, { status: 503 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const bookingId = String(body.bookingId || '').trim();
    const rawList = Array.isArray(body.paymentList) ? body.paymentList : [];
    const reasonText = String(body.reason || 'ลูกค้าเปลี่ยนใจ').trim().slice(0, 120) || 'ลูกค้าเปลี่ยนใจ';

    if (!bookingId) {
      return NextResponse.json({ success: false, error: 'กรุณาระบุรหัสการจอง' }, { status: 400 });
    }

    const check = await evaluateEditEligibility(supabaseAdmin, bookingId, auth.role);
    if (!check.ok) {
      return NextResponse.json({ success: false, error: check.error }, { status: check.status });
    }

    if (check.isClosed) {
      return NextResponse.json(
        { success: false, error: 'ไม่สามารถเปลี่ยนช่องทางชำระเงินได้ เนื่องจากวันดังกล่าวปิดยอดประจำวันแล้ว' },
        { status: 409 }
      );
    }

    if (!check.canEdit) {
      return NextResponse.json(
        { success: false, error: `เลยเวลา ${STAFF_EDIT_WINDOW_MINUTES} นาทีสำหรับการเปลี่ยนช่องทางชำระเงินแล้ว กรุณาติดต่อ Admin` },
        { status: 403 }
      );
    }

    // Validate new paymentList strictly (only allow switching method, never changing total amount!)
    const cleanedEntries = rawList
      .map(p => ({
        method: String(p?.method || '').trim(),
        amount: parseNumber(p?.amount)
      }))
      .filter(p => p.amount > 0);

    if (cleanedEntries.length === 0) {
      return NextResponse.json({ success: false, error: 'ไม่พบรายการชำระเงินที่ถูกต้อง' }, { status: 400 });
    }
    if (cleanedEntries.some(p => !ALLOWED_METHODS.has(p.method))) {
      return NextResponse.json({ success: false, error: 'กรุณาเลือกช่องทางชำระเงินเป็น เงินสด หรือ โอนเงิน เท่านั้น' }, { status: 400 });
    }

    const newTotal = cleanedEntries.reduce((sum, p) => sum + p.amount, 0);
    const txnTotal = check.txns.reduce((sum, t) => sum + parseNumber(t.total_amount), 0);
    const expectedTotal = txnTotal > 0 ? txnTotal : parseNumber(check.booking.total_price);

    if (newTotal < expectedTotal - 0.01) {
      return NextResponse.json(
        { success: false, error: 'ไม่สามารถลดยอดเงินชำระได้ กรุณาเปลี่ยนเฉพาะช่องทางชำระเงินเท่านั้น' },
        { status: 400 }
      );
    }

    // Merge duplicate methods cleanly; if single-method payment, lock exact bill total (avoid change overpayment on transfer)
    const mergedByMethod = [];
    cleanedEntries.forEach(entry => {
      const existing = mergedByMethod.find(item => item.method === entry.method);
      if (existing) existing.amount += entry.amount;
      else mergedByMethod.push({ ...entry });
    });

    if (mergedByMethod.length === 1) {
      mergedByMethod[0].amount = expectedTotal;
    } else if (Math.abs(newTotal - expectedTotal) > 0.01) {
      // For split payments where cash previously included change, trim excess cash down to exact bill total
      const cashRow = mergedByMethod.find(p => p.method === 'เงินสด');
      const excess = newTotal - expectedTotal;
      if (cashRow && cashRow.amount > excess) {
        cashRow.amount = Math.round((cashRow.amount - excess) * 100) / 100;
      } else {
        return NextResponse.json(
          { success: false, error: 'ยอดรวมแต่ละช่องทางต้องตรงกับยอดชำระเดิมของบิล' },
          { status: 400 }
        );
      }
    }

    const newMethodStr = mergedByMethod.map(p => `${p.method}:${p.amount}`).join(' + ');
    const oldMethodStr = String(check.booking.payment_method || check.txns[0]?.method || '-').trim();

    if (newMethodStr === oldMethodStr) {
      return NextResponse.json({ success: false, error: 'ช่องทางชำระเงินเหมือนเดิม ไม่มีการเปลี่ยนแปลง' }, { status: 400 });
    }

    // 1. Update bookings.payment_method across booking (and any grouped sibling rows)
    const { error: updBookingErr } = await supabaseAdmin
      .from('bookings')
      .update({ payment_method: newMethodStr })
      .in('id', check.bookingIds);

    if (updBookingErr) throw updBookingErr;

    // 2. Synchronize transactions.method so Daily Closing cash/transfer totals match 100%
    if (check.txns.length === 1) {
      const { error: updTxnErr } = await supabaseAdmin
        .from('transactions')
        .update({ method: newMethodStr })
        .eq('id', check.txns[0].id);
      if (updTxnErr) throw updTxnErr;
    } else {
      // Allocate new cash/transfer pool accurately across multiple incremental transactions
      let remainingCash = mergedByMethod.find(p => p.method === 'เงินสด')?.amount || 0;
      let remainingTransfer = mergedByMethod.find(p => p.method === 'โอนเงิน')?.amount || 0;

      for (const txn of check.txns) {
        const amt = parseNumber(txn.total_amount);
        const takeCash = Math.min(amt, remainingCash);
        remainingCash = Math.max(0, remainingCash - takeCash);
        const takeTransfer = Math.min(Math.max(0, amt - takeCash), remainingTransfer);
        remainingTransfer = Math.max(0, remainingTransfer - takeTransfer);

        const parts = [];
        if (takeCash > 0) parts.push(`เงินสด:${takeCash}`);
        if (takeTransfer > 0) parts.push(`โอนเงิน:${takeTransfer}`);
        const rowMethod = parts.join(' + ') || newMethodStr;

        const { error: updTxnErr } = await supabaseAdmin
          .from('transactions')
          .update({ method: rowMethod })
          .eq('id', txn.id);
        if (updTxnErr) throw updTxnErr;
      }
    }

    // 3. Write detailed Audit Trail to activity_logs (highlighting Cash -> Transfer switch)
    const oldBreak = parseCashTransferTotals(oldMethodStr, expectedTotal);
    const newBreak = parseCashTransferTotals(newMethodStr, expectedTotal);
    const isCashToTransfer = oldBreak.cash > newBreak.cash && newBreak.transfer > oldBreak.transfer;
    const elapsedMinsRounded = Math.round(check.elapsedMinutes || 0);
    const alertTag = isCashToTransfer ? '[เงินสด → โอนเงิน] ' : '';

    await supabaseAdmin.from('activity_logs').insert([{
      id: `ACT-PAYMETHOD-${Date.now()}`,
      timestamp: new Date().toISOString(),
      officer_name: auth.admin?.name || auth.user?.email || 'Staff',
      officer_role: auth.admin?.role || 'Staff',
      action_type: 'เปลี่ยนช่องทางชำระเงิน',
      details: `${alertTag}ล็อค ${cleanStallName(check.booking.stall_name)} (${check.booking.booker_name || '-'}) ยอด ${expectedTotal.toLocaleString('th-TH')} บ. เปลี่ยนจาก "${oldMethodStr}" → "${newMethodStr}" (หลังชำระ ${elapsedMinsRounded} นาที) เหตุผล: ${reasonText}`
    }]);

    return NextResponse.json({
      success: true,
      bookingId: check.booking.id,
      payment_method: newMethodStr,
      paymentList: mergedByMethod.map(p => ({ method: p.method, amount: p.amount, isSaved: true })),
      message: 'เปลี่ยนช่องทางชำระเงินเรียบร้อยแล้ว'
    });
  } catch (err) {
    console.error('[PaymentMethod PATCH Error]', err);
    return NextResponse.json({ success: false, error: err.message || 'เปลี่ยนช่องทางชำระเงินไม่สำเร็จ' }, { status: 500 });
  }
}
