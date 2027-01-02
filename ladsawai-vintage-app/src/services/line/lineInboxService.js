import { parseNumber, cleanStallName } from '@/utils/numberHelper';
import { monthNamesFull, formatBookingMonth } from '@/utils/thaiDateHelper';
import { getBookingMonthKey, getBangkokCurrentMonthKey } from './lineService';
import { getLineLiffId } from './lineAuthService';
import { getBangkokNow } from './lineCustomerDataService';
import { calculateStallDayPrice, checkIsFullPackage } from '@/services/monthly/monthlyPricingService';
import { parseContractYearMonth } from '@/services/monthly/invoiceMinimumDueService';

function getTodayBangkokStr() {
  const d = getBangkokNow(new Date());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getNextMonthMeta(monthKey) {
  const [yStr, mStr] = String(monthKey || '').split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10) - 1;
  if (isNaN(y) || isNaN(m)) return null;
  const nextDt = new Date(y, m + 1, 1);
  const ny = nextDt.getFullYear();
  const nm = nextDt.getMonth();
  return {
    year: ny,
    monthIdx: nm,
    monthKey: `${ny}-${String(nm + 1).padStart(2, '0')}`,
    thaiLabel: `${monthNamesFull[nm]} ${ny + 543}`
  };
}

/**
 * Safely creates the next month's contract & daily bookings using supabaseAdmin
 * when a customer pays renewal advance (25%) before staff runs bulk renewal.
 */
async function ensureNextMonthContractServer(supabaseAdmin, sourceContract) {
  const ym = parseContractYearMonth(sourceContract);
  if (!ym) throw new Error('ไม่สามารถระบุรอบเดือนของรายการเช่าล็อคต้นทางได้');
  const nextDt = new Date(ym.year, ym.month + 1, 1);
  const nextYear = nextDt.getFullYear();
  const nextMonthIdx = nextDt.getMonth();
  const nextMonthKey = `${nextYear}-${String(nextMonthIdx + 1).padStart(2, '0')}`;
  const nextThaiLabel = `${monthNamesFull[nextMonthIdx]} ${nextYear + 543}`;

  // 1. Check if next month's contract already exists for this customer & stall
  const cleanPhone = String(sourceContract.phone || '').replace(/[^0-9]/g, '');
  const tail4 = cleanPhone.slice(-4);
  const mid4 = cleanPhone.slice(-8, -4);
  const pattern = cleanPhone.length >= 8 ? `%${mid4}%${tail4}%` : `%${cleanPhone}%`;
  const sourceStallKey = cleanStallName(sourceContract.stalls || '').toLowerCase();

  const { data: candidates } = await supabaseAdmin
    .from('monthly_bookings')
    .select('*')
    .ilike('phone', pattern)
    .neq('status', 'ยกเลิก')
    .limit(40);

  const existingNext = (candidates || []).find(c =>
    getBookingMonthKey(c.booking_month) === nextMonthKey &&
    cleanStallName(c.stalls || '').toLowerCase() === sourceStallKey
  );
  if (existingNext) return existingNext;

  // 2. Otherwise build next month's contract + daily bookings (matching monthlyBulkRenewService)
  const { data: stallsMaster } = await supabaseAdmin
    .from('stalls')
    .select('name, type, price_wed, price_fri, price_sat, price_sun, price_month');

  let details = [];
  try {
    details = typeof sourceContract.stall_details === 'string'
      ? JSON.parse(sourceContract.stall_details || '[]')
      : (Array.isArray(sourceContract.stall_details) ? sourceContract.stall_details : []);
  } catch (e) {}

  const isFullPackage = checkIsFullPackage(sourceContract);
  const lastDay = new Date(nextYear, nextMonthIdx + 1, 0).getDate();
  const newBookingId = `MB-${Date.now()}`;
  const nowIso = new Date().toISOString();
  const dailyBookings = [];

  for (let d = 1; d <= lastDay; d++) {
    const dow = new Date(nextYear, nextMonthIdx, d).getDay();
    const dateStr = `${nextYear}-${String(nextMonthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    details.forEach(st => {
      const days = Array.isArray(st?.days) ? st.days : [];
      if (!days.includes(dow)) return;
      const sMaster = (stallsMaster || []).find(
        s => s.name === st.name || cleanStallName(s.name) === cleanStallName(st.name)
      );
      const price = sMaster
        ? calculateStallDayPrice(sMaster, dow, sourceContract.customer_type, isFullPackage)
        : 0;
      const elecUnits = parseNumber(sourceContract.elec_unit || 0);
      dailyBookings.push({
        id: `${newBookingId}-${dateStr}-${cleanStallName(st.name)}`,
        date: dateStr,
        stall_name: st.name,
        booker_name: sourceContract.booker_name,
        customer_name: sourceContract.booker_name,
        product: sourceContract.product,
        type: 'รายเดือน',
        elec_unit: elecUnits,
        elec_price: elecUnits * 10,
        stall_price: price,
        total_price: price + elecUnits * 10,
        payment_method: 'โอนเงิน',
        status: 'ค้างชำระ',
        note: 'ต่อล็อคอัตโนมัติจากการอนุมัติสลิป LINE',
        storage_fee: parseNumber(sourceContract.storage_fee || 0),
        master_id: newBookingId
      });
    });
  }

  const rentTotal = dailyBookings.reduce((s, b) => s + b.stall_price, 0);
  const uniqueDates = new Set(dailyBookings.map(b => b.date)).size;
  const elecTotal = uniqueDates * parseNumber(sourceContract.elec_unit || 0) * 10;
  const storageFeeVal = parseNumber(sourceContract.storage_fee || 0);
  const monthlyTotal =
    sourceContract.customer_type === 'VIP' || sourceContract.customer_type === 'Room'
      ? parseNumber(sourceContract.total_price)
      : (rentTotal + elecTotal + storageFeeVal || parseNumber(sourceContract.total_price));

  const nextStartDateStr = `${nextYear}-${String(nextMonthIdx + 1).padStart(2, '0')}-01`;
  const newMonthlyRow = {
    id: newBookingId,
    timestamp: nowIso,
    start_date: nextStartDateStr,
    booker_name: sourceContract.booker_name,
    customer_name: sourceContract.booker_name,
    stalls: sourceContract.stalls,
    product: sourceContract.product,
    status: 'ค้างชำระ',
    elec_unit: sourceContract.elec_unit,
    total_price: monthlyTotal,
    paid_amount: 0,
    note: `ต่อล็อคจากสลิป LINE [${sourceContract.customer_type || 'Standard'}]`,
    payment_method: 'โอนเงิน',
    selected_days: sourceContract.selected_days,
    booking_month: nextThaiLabel,
    phone: sourceContract.phone,
    stall_details: sourceContract.stall_details,
    customer_type: sourceContract.customer_type || 'Standard',
    storage_fee: storageFeeVal,
    renewal_status: ''
  };

  if (dailyBookings.length > 0) {
    const { error: dbErr } = await supabaseAdmin.from('bookings').insert(dailyBookings);
    if (dbErr) throw dbErr;
  }

  const { data: inserted, error: mbErr } = await supabaseAdmin
    .from('monthly_bookings')
    .insert([newMonthlyRow])
    .select('*')
    .single();
  if (mbErr) throw mbErr;

  return inserted;
}

/**
 * Fetches full 3-tab Staff LINE Inbox data (or fast badge counts only).
 */
export async function fetchLineInboxSnapshot(supabaseAdmin, { monthKey, countsOnly = false } = {}) {
  const activeMonthKey = monthKey || getBangkokCurrentMonthKey(new Date());
  const nextMeta = getNextMonthMeta(activeMonthKey);

  const [slipsRes, reqsRes, monthlyRes] = await Promise.all([
    supabaseAdmin
      .from('payment_slip_submissions')
      .select('id, line_user_id, phone, customer_name, target_type, target_id, source_contract_id, submission_purpose, target_month, target_label, declared_amount, slip_path, slip_hash, is_duplicate_hash, status, note, reviewed_by, reviewed_at, reject_reason, created_at')
      .order('created_at', { ascending: false })
      .limit(countsOnly ? 100 : 80),
    supabaseAdmin
      .from('line_service_requests')
      .select('id, line_user_id, phone, customer_name, request_type, contract_id, stalls, booking_month, reason, status, reviewed_by, reviewed_at, review_note, created_at')
      .order('created_at', { ascending: false })
      .limit(countsOnly ? 100 : 80),
    supabaseAdmin
      .from('monthly_bookings')
      .select('id, booker_name, phone, stalls, product, booking_month, total_price, paid_amount, status, customer_type, renewal_status, move_out_date, created_at')
      .neq('status', 'ยกเลิก')
      .order('created_at', { ascending: false })
      .limit(1000)
  ]);

  const allSlips = slipsRes.data || [];
  const allReqs = reqsRes.data || [];
  const allMonthly = (monthlyRes.data || []).filter(m => m.customer_type !== 'Regular');

  const pendingSlipsCount = allSlips.filter(s => s.status === 'pending').length;
  const pendingNonRenewalsCount = allReqs.filter(r => r.status === 'pending').length;

  // Build Tab 3: Unconfirmed Renewals for activeMonthKey -> nextMeta.monthKey
  const currentMonthContracts = allMonthly.filter(
    m => getBookingMonthKey(m.booking_month) === activeMonthKey &&
      m.renewal_status !== 'ไม่ต่อสัญญา' &&
      !m.move_out_date
  );
  const nextMonthContracts = nextMeta
    ? allMonthly.filter(m => getBookingMonthKey(m.booking_month) === nextMeta.monthKey)
    : [];

  const unconfirmedRenewals = [];
  currentMonthContracts.forEach(cur => {
    const curPhone = String(cur.phone || '').replace(/[^0-9]/g, '');
    const curStallKey = cleanStallName(cur.stalls || '').toLowerCase();
    const curName = String(cur.booker_name || '').trim().toLowerCase();

    const matchedNext = nextMonthContracts.find(n => {
      const nPhone = String(n.phone || '').replace(/[^0-9]/g, '');
      const nStallKey = cleanStallName(n.stalls || '').toLowerCase();
      const nName = String(n.booker_name || '').trim().toLowerCase();
      const sameOwner = (curPhone.length >= 8 && nPhone === curPhone) || (curName && nName === curName);
      return sameOwner && nStallKey === curStallKey;
    }) || nextMonthContracts.find(n => {
      const nPhone = String(n.phone || '').replace(/[^0-9]/g, '');
      return curPhone.length >= 8 && nPhone === curPhone;
    });

    const curTotal = parseNumber(cur.total_price);
    const curPaid = parseNumber(cur.paid_amount);
    const curRemaining = Math.max(0, curTotal - curPaid);

    const nextTotal = matchedNext ? parseNumber(matchedNext.total_price) : curTotal;
    const nextPaid = matchedNext ? parseNumber(matchedNext.paid_amount) : 0;
    const minAdvance25 = Math.round(nextTotal * 0.25);
    const isConfirmedByPayment = minAdvance25 > 0 && nextPaid >= minAdvance25;

    if (isConfirmedByPayment || cur.renewal_status === 'ต่อสัญญาแล้ว') return;

    const hasPendingRenewalSlip = allSlips.some(
      s => s.status === 'pending' &&
        s.submission_purpose === 'renewal_advance' &&
        (s.source_contract_id === cur.id || (matchedNext && s.target_id === matchedNext.id))
    );

    unconfirmedRenewals.push({
      contractId: cur.id,
      bookerName: cur.booker_name || 'ไม่ระบุชื่อ',
      phone: cur.phone || '',
      stalls: cleanStallName(cur.stalls || '-'),
      product: cur.product || '-',
      currentMonthLabel: formatBookingMonth(cur.booking_month),
      currentTotal: curTotal,
      currentPaid: curPaid,
      currentRemaining: curRemaining,
      isCurrentPaidFull: curRemaining <= 0,
      nextMonthLabel: nextMeta?.thaiLabel || '-',
      nextContractId: matchedNext?.id || null,
      nextTotal,
      nextPaid,
      minAdvance25,
      hasPendingRenewalSlip,
      canSafeRelease: !matchedNext || nextPaid <= 0
    });
  });

  unconfirmedRenewals.sort((a, b) => a.stalls.localeCompare(b.stalls, undefined, { numeric: true }));

  const counts = {
    pendingSlips: pendingSlipsCount,
    pendingNonRenewals: pendingNonRenewalsCount,
    unconfirmedRenewals: unconfirmedRenewals.length,
    totalActionable: pendingSlipsCount + pendingNonRenewalsCount
  };

  if (countsOnly) {
    return { counts, activeMonthKey, nextMonthLabel: nextMeta?.thaiLabel || '' };
  }

  // Fetch exact monthly contracts referenced by requests/slips + LINE display names
  const refContractIds = Array.from(new Set([
    ...allReqs.map(r => r.contract_id).filter(Boolean),
    ...allSlips.filter(s => s.target_type === 'monthly').flatMap(s => [s.target_id, s.source_contract_id]).filter(Boolean)
  ]));
  const lineUserIds = Array.from(new Set([
    ...allSlips.map(s => s.line_user_id).filter(Boolean),
    ...allReqs.map(r => r.line_user_id).filter(Boolean)
  ]));

  const [refContractsRes, lineUsersRes] = await Promise.all([
    refContractIds.length > 0
      ? supabaseAdmin
          .from('monthly_bookings')
          .select('id, booker_name, phone, stalls, product, booking_month, total_price, paid_amount, status, customer_type, renewal_status, move_out_date')
          .in('id', refContractIds)
      : Promise.resolve({ data: [] }),
    lineUserIds.length > 0
      ? supabaseAdmin
          .from('line_users')
          .select('line_user_id, display_name')
          .in('line_user_id', lineUserIds)
      : Promise.resolve({ data: [] })
  ]);

  const monthlyMap = new Map(allMonthly.map(m => [m.id, m]));
  (refContractsRes.data || []).forEach(m => {
    if (m?.id) monthlyMap.set(m.id, m);
  });
  const lineNameMap = new Map((lineUsersRes.data || []).map(u => [u.line_user_id, u.display_name || '']));
  const liffBase = `https://liff.line.me/${getLineLiffId()}`;

  const fmtBahtSmart = (v) => {
    const n = Math.round(Number(v || 0) * 100) / 100;
    const hasFrac = Math.abs(n % 1) > 0.0001;
    return n.toLocaleString('th-TH', { minimumFractionDigits: hasFrac ? 2 : 0, maximumFractionDigits: hasFrac ? 2 : 0 });
  };

  // Generate 15-minute signed URLs + reconstruct persistent copyReplyText for every approved/rejected slip
  const slipsWithUrls = await Promise.all(
    allSlips.slice(0, 50).map(async (s) => {
      let signedUrl = '';
      if (s.slip_path) {
        const { data: urlData } = await supabaseAdmin.storage
          .from('payment-slips')
          .createSignedUrl(s.slip_path, 900);
        signedUrl = urlData?.signedUrl || '';
      }

      const tabParam = s.target_type === 'room' ? 'room' : (s.target_type === 'storage' ? 'storage' : 'monthly');
      const receiptUrl = `${liffBase}?tab=${tabParam}`;
      let copyReplyText = '';

      if (s.status === 'approved') {
        const c = s.target_type === 'monthly' ? (monthlyMap.get(s.target_id) || monthlyMap.get(s.source_contract_id)) : null;
        const amtStr = fmtBahtSmart(s.declared_amount);
        if (c) {
          const total = parseNumber(c.total_price);
          const paid = parseNumber(c.paid_amount);
          const rem = Math.max(0, total - paid);
          copyReplyText =
            `✅ อนุมัติการรับชำระเงินเรียบร้อยแล้ว\n` +
            `รายการ: ${s.target_label}\n` +
            `ยอดรับชำระ: ${amtStr} บาท (โอนเงิน)\n` +
            `ชำระสะสม: ${fmtBahtSmart(paid)} / ${fmtBahtSmart(total)} บาท\n` +
            `คงเหลือ: ${rem > 0 ? `${fmtBahtSmart(rem)} บาท` : 'ชำระครบแล้ว'}\n` +
            `ดูใบเสร็จ/ประวัติการชำระ: ${receiptUrl}`;
        } else {
          copyReplyText =
            `✅ อนุมัติการรับชำระเงินเรียบร้อยแล้ว\n` +
            `รายการ: ${s.target_label}\n` +
            `ยอดรับชำระ: ${amtStr} บาท (โอนเงิน)\n` +
            `ดูใบเสร็จ/ประวัติการชำระ: ${receiptUrl}`;
        }
      } else if (s.status === 'rejected') {
        const reasonTxt = s.reject_reason || 'สลิปไม่ชัดเจนหรือยอดเงินไม่ตรง กรุณาส่งใหม่อีกครั้ง';
        copyReplyText =
          `⚠️ แจ้งผลการตรวจสอบสลิป (${s.target_label})\n` +
          `ยังไม่สามารถอนุมัติได้ เนื่องจาก: ${reasonTxt}\n` +
          `กรุณาส่งสลิปใหม่อีกครั้งผ่านศูนย์บริการ: ${liffBase}?tab=overview`;
      }

      return {
        ...s,
        signedUrl,
        lineDisplayName: lineNameMap.get(s.line_user_id) || '',
        copyReplyText
      };
    })
  );

  // Enrich non-renewal requests with live contract debt + persistent copyReplyText
  const nonRenewals = allReqs.slice(0, 50).map(r => {
    const c = monthlyMap.get(r.contract_id);
    const total = c ? parseNumber(c.total_price) : 0;
    const paid = c ? parseNumber(c.paid_amount) : 0;
    let copyReplyText = '';
    if (r.status === 'confirmed') {
      copyReplyText = `📋 เจ้าหน้าที่ได้รับทราบและบันทึกการ "ไม่ต่อล็อคเดือนถัดไป" ล็อค ${r.stalls} (${r.booking_month}) เรียบร้อยแล้วค่ะ ขอบคุณที่ร่วมค้าขายกับตลาดนัดลาดสวายวินเทจ`;
    } else if (r.status === 'cancelled') {
      copyReplyText = `ℹ️ ยกเลิกคำร้องแจ้งไม่ต่อล็อค ล็อค ${r.stalls} เรียบร้อยแล้ว สามารถชำระเงินต่อล็อคได้ตามปกติค่ะ`;
    }
    return {
      ...r,
      contractTotal: total,
      contractPaid: paid,
      contractRemaining: Math.max(0, total - paid),
      contractFound: Boolean(c),
      currentRenewalStatus: c?.renewal_status || '',
      lineDisplayName: lineNameMap.get(r.line_user_id) || '',
      copyReplyText
    };
  });

  return {
    counts,
    activeMonthKey,
    nextMonthLabel: nextMeta?.thaiLabel || '',
    slips: slipsWithUrls,
    nonRenewals,
    unconfirmedRenewals
  };
}

/**
 * Approves a LINE slip submission -> writes real transactions / monthly_bookings / room_invoices
 * identically to staff manual entry, and notifies customer (strictly obeying LINE_TEST_MODE).
 */
export async function approveLineSlipSubmission(supabaseAdmin, { submissionId, approvedAmount, admin }) {
  const { data: sub, error: fetchErr } = await supabaseAdmin
    .from('payment_slip_submissions')
    .select('*')
    .eq('id', submissionId)
    .maybeSingle();

  if (fetchErr || !sub) throw new Error('ไม่พบรายการสลิปที่ระบุ');
  if (sub.status !== 'pending') throw new Error('รายการนี้ถูกดำเนินการไปแล้ว');

  const finalAmt = parseNumber(approvedAmount ?? sub.declared_amount);
  if (finalAmt <= 0) throw new Error('ยอดเงินที่อนุมัติต้องมากกว่า 0 บาท');

  const nowIso = new Date().toISOString();
  const todayStr = getTodayBangkokStr();
  const officerName = admin?.name || admin?.email || 'Admin';
  let confirmLineText = '';

  if (sub.target_type === 'monthly') {
    let targetContract = null;

    if (sub.submission_purpose === 'renewal_advance') {
      // Try target_id first if it's already a distinct next-month contract
      if (sub.target_id && sub.target_id !== sub.source_contract_id) {
        const { data: c } = await supabaseAdmin.from('monthly_bookings').select('*').eq('id', sub.target_id).maybeSingle();
        targetContract = c || null;
      }
      if (!targetContract && sub.source_contract_id) {
        const { data: src } = await supabaseAdmin.from('monthly_bookings').select('*').eq('id', sub.source_contract_id).maybeSingle();
        if (!src) throw new Error('ไม่พบรายการเช่าล็อคต้นทางสำหรับต่อล็อค');
        targetContract = await ensureNextMonthContractServer(supabaseAdmin, src);
      }
    } else {
      const { data: c } = await supabaseAdmin.from('monthly_bookings').select('*').eq('id', sub.target_id).maybeSingle();
      targetContract = c || null;
    }

    if (!targetContract) throw new Error('ไม่พบรายการเช่าล็อครายเดือนปลายทาง');

    const total = parseNumber(targetContract.total_price);
    const prevPaid = parseNumber(targetContract.paid_amount);
    const newPaid = prevPaid + finalAmt;
    const newRemaining = Math.max(0, total - newPaid);
    const newStatus = newPaid >= total && total > 0 ? 'ชำระแล้ว' : 'ชำระบางส่วน';
    const cleanStalls = cleanStallName(targetContract.stalls || '-');
    const monthLabel = formatBookingMonth(targetContract.booking_month);

    const { error: txnErr } = await supabaseAdmin.from('transactions').insert([{
      id: `TRN-${Date.now()}`,
      booking_ref: targetContract.id,
      date: todayStr,
      timestamp: nowIso,
      created_at: nowIso,
      category: 'รายเดือน',
      description: `รับชำระรายเดือนผ่าน LINE ล็อค ${cleanStalls} (${monthLabel})`,
      note: `อนุมัติสลิปจาก LINE (${sub.submission_purpose === 'renewal_advance' ? 'ต่อล็อคล่วงหน้า' : 'ชำระค่าล็อค'})`,
      total_amount: finalAmt,
      stall_amt: finalAmt,
      elec_amt: 0,
      storage_amt: 0,
      method: 'โอนเงิน',
      officer: officerName,
      bill_type: 'รายรับ',
      slip_url: sub.slip_path,
      slip_hash: sub.slip_hash || null
    }]);
    if (txnErr) throw txnErr;

    const { error: mbErr } = await supabaseAdmin
      .from('monthly_bookings')
      .update({
        paid_amount: newPaid,
        status: newStatus,
        payment_method: 'โอนเงิน',
        updated_at: nowIso
      })
      .eq('id', targetContract.id);
    if (mbErr) throw mbErr;

    if (newStatus === 'ชำระแล้ว') {
      await supabaseAdmin
        .from('bookings')
        .update({ status: 'ชำระแล้ว' })
        .eq('master_id', targetContract.id)
        .neq('status', 'ลา');
    }

    // Confirm renewal on source contract once 25% advance threshold is reached
    const min25 = Math.round(total * 0.25);
    if (sub.submission_purpose === 'renewal_advance' && sub.source_contract_id && newPaid >= min25) {
      await supabaseAdmin
        .from('monthly_bookings')
        .update({ renewal_status: 'ต่อสัญญาแล้ว', updated_at: nowIso })
        .eq('id', sub.source_contract_id);
    }

    const fmtBahtSmart = (v) => {
      const n = Math.round(Number(v || 0) * 100) / 100;
      const hasFrac = Math.abs(n % 1) > 0.0001;
      return n.toLocaleString('th-TH', { minimumFractionDigits: hasFrac ? 2 : 0, maximumFractionDigits: hasFrac ? 2 : 0 });
    };

    confirmLineText =
      `✅ อนุมัติการรับชำระเงินเรียบร้อยแล้ว\n` +
      `รายการ: ล็อค ${cleanStalls} (${monthLabel})\n` +
      `ยอดรับชำระ: ${fmtBahtSmart(finalAmt)} บาท (โอนเงิน)\n` +
      `ชำระสะสม: ${fmtBahtSmart(newPaid)} / ${fmtBahtSmart(total)} บาท\n` +
      `คงเหลือ: ${newRemaining > 0 ? `${fmtBahtSmart(newRemaining)} บาท` : 'ชำระครบแล้ว'}` +
      (sub.submission_purpose === 'renewal_advance' && newPaid >= min25
        ? `\n🎉 ยืนยันสิทธิ์ต่อล็อครอบ ${monthLabel} เรียบร้อยแล้วค่ะ`
        : '');
  } else if (sub.target_type === 'room') {
    const { data: inv } = await supabaseAdmin.from('room_invoices').select('*').eq('id', sub.target_id).maybeSingle();
    if (!inv) throw new Error('ไม่พบใบแจ้งหนี้ห้องเช่านี้');

    const total = parseNumber(inv.total_amount);
    const newPaid = parseNumber(inv.paid_amount) + finalAmt;
    const newStatus = newPaid >= total && total > 0 ? 'paid' : 'partial';

    const { error: rpErr } = await supabaseAdmin.from('room_payments').insert([{
      invoice_id: inv.id,
      room_id: inv.room_id,
      contract_id: inv.contract_id,
      amount: finalAmt,
      payment_method: 'โอนเงิน',
      payment_date: nowIso,
      slip_url: sub.slip_path,
      note: `อนุมัติสลิปจาก LINE โดย ${officerName}`,
      recorded_by: officerName
    }]);
    if (rpErr) throw rpErr;

    const { error: invErr } = await supabaseAdmin
      .from('room_invoices')
      .update({
        paid_amount: newPaid,
        payment_status: newStatus,
        payment_method: 'โอนเงิน',
        payment_date: nowIso,
        updated_at: nowIso
      })
      .eq('id', inv.id);
    if (invErr) throw invErr;

    confirmLineText =
      `✅ อนุมัติการรับชำระค่าเช่าห้องเรียบร้อยแล้ว\n` +
      `รายการ: ${sub.target_label}\n` +
      `ยอดรับชำระ: ${finalAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท (โอนเงิน)\n` +
      `คงเหลือ: ${Math.max(0, total - newPaid).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท`;
  } else if (sub.target_type === 'storage') {
    const { error: txnErr } = await supabaseAdmin.from('transactions').insert([{
      id: `TRN-STG-${Date.now()}`,
      booking_ref: sub.target_id,
      date: todayStr,
      timestamp: nowIso,
      created_at: nowIso,
      category: 'ค่าฝากของ',
      description: `รับชำระค่าฝากของผ่าน LINE (${sub.target_label})`,
      note: `อนุมัติสลิปจาก LINE โดย ${officerName}`,
      total_amount: finalAmt,
      stall_amt: 0,
      elec_amt: 0,
      storage_amt: finalAmt,
      method: 'โอนเงิน',
      officer: officerName,
      bill_type: 'รายรับ',
      slip_url: sub.slip_path,
      slip_hash: sub.slip_hash || null
    }]);
    if (txnErr) throw txnErr;

    confirmLineText =
      `✅ อนุมัติการรับชำระค่าฝากของเรียบร้อยแล้ว\n` +
      `รายการ: ${sub.target_label}\n` +
      `ยอดรับชำระ: ${finalAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท (โอนเงิน)`;
  }

  await supabaseAdmin
    .from('payment_slip_submissions')
    .update({
      status: 'approved',
      declared_amount: finalAmt,
      reviewed_by: officerName,
      reviewed_at: nowIso,
      updated_at: nowIso
    })
    .eq('id', submissionId);

  await supabaseAdmin.from('activity_logs').insert([{
    id: `ACT-LINE-APP-${Date.now()}`,
    timestamp: nowIso,
    officer_name: officerName,
    officer_role: admin?.role || 'Staff',
    action_type: 'LINE_SLIP_APPROVED',
    details: `อนุมัติสลิป LINE ${sub.customer_name} (${sub.target_label}) ยอด ${finalAmt.toLocaleString('th-TH')} บาท`
  }]);

  // 0-Quota Strategy: do NOT auto-push via Messaging API; return ready-to-paste text + LIFF receipt link for 1:1 LINE OA chat
  let lineDisplayName = '';
  if (sub.line_user_id) {
    const { data: lu } = await supabaseAdmin
      .from('line_users')
      .select('display_name')
      .eq('line_user_id', sub.line_user_id)
      .maybeSingle();
    lineDisplayName = lu?.display_name || '';
  }

  const tabParam = sub.target_type === 'room' ? 'room' : (sub.target_type === 'storage' ? 'storage' : 'monthly');
  const receiptLiffUrl = `https://liff.line.me/${getLineLiffId()}?tab=${tabParam}`;
  const copyReplyText = confirmLineText
    ? `${confirmLineText}\nดูใบเสร็จ/ประวัติการชำระ: ${receiptLiffUrl}`
    : '';

  return {
    success: true,
    approvedAmount: finalAmt,
    copyReplyText,
    lineDisplayName,
    customerName: sub.customer_name || ''
  };
}
