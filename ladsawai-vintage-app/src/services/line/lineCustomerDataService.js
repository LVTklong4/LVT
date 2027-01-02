import { parseNumber, cleanStallName } from '@/utils/numberHelper';
import { formatBookingMonth, monthNamesFull } from '@/utils/thaiDateHelper';
import {
  normalizeThaiPhoneNumber,
  getBookingMonthKey,
  getBangkokCurrentMonthKey
} from './lineService';
import { calculateInvoiceMinimumDue, parseContractYearMonth } from '@/services/monthly/invoiceMinimumDueService';
import { calculateStallDayPrice, checkIsFullPackage } from '@/services/monthly/monthlyPricingService';
import { getDayOccurrences } from '@/services/monthly/monthlyPrintService';

const FULL_DAY_NAMES = { 3: 'วันพุธ', 5: 'วันศุกร์', 6: 'วันเสาร์', 0: 'วันอาทิตย์' };

/**
 * Computes detailed invoice line items (date range, per-day stall rows, electricity, storage)
 * matching InvoicePreviewModal.js for customer verification on the 30-min invite page.
 */
function buildMonthlyInvoiceDetail(contract, stallsMaster) {
  if (!contract) return null;
  const ym = parseContractYearMonth(contract);

  let dateRangeLabel = formatBookingMonth(contract.booking_month);
  if (ym) {
    const { year: y, month: m } = ym;
    let sd = 1;
    if (contract.start_date) {
      const sp = String(contract.start_date).split('T')[0].split('-');
      if (sp.length === 3 && parseInt(sp[0], 10) === y && parseInt(sp[1], 10) - 1 === m) {
        sd = parseInt(sp[2], 10);
      }
    }
    let ld = new Date(y, m + 1, 0).getDate();
    if (contract.move_out_date) {
      const mp = String(contract.move_out_date).split('T')[0].split('-');
      if (mp.length === 3 && parseInt(mp[0], 10) === y && parseInt(mp[1], 10) - 1 === m) {
        ld = Math.min(ld, parseInt(mp[2], 10));
      }
    }
    const shortYear = String((y + 543) % 100).padStart(2, '0');
    dateRangeLabel = `${sd} - ${ld} ${monthNamesFull[m]} ${shortYear}`;
  }

  let details = [];
  try {
    details = typeof contract.stall_details === 'string'
      ? JSON.parse(contract.stall_details || '[]')
      : (Array.isArray(contract.stall_details) ? contract.stall_details : []);
  } catch (_) {}

  const isFullPackage = checkIsFullPackage(contract);
  const dayGroups = { 3: [], 5: [], 6: [], 0: [] };
  (Array.isArray(details) ? details : []).forEach(st => {
    const sName = st?.name || st?.stall_name || '';
    const sMaster = (stallsMaster || []).find(
      s => s.name === sName || cleanStallName(s.name) === cleanStallName(sName)
    );
    if (!sMaster) return;
    const stallDays = Array.isArray(st?.days) ? st.days : [];
    [3, 5, 6, 0].forEach(dNum => {
      if (stallDays.includes(dNum)) {
        const price = calculateStallDayPrice(sMaster, dNum, contract.customer_type, isFullPackage);
        dayGroups[dNum].push({ name: cleanStallName(sName), price });
      }
    });
  });

  const countOccurrences = (dNum) => {
    const startStr = contract.start_date ? String(contract.start_date).split('T')[0] : (ym ? `${ym.year}-${String(ym.month + 1).padStart(2, '0')}-01` : '');
    if (!startStr) return 0;
    if (contract.move_out_date) {
      const startDt = new Date(`${startStr}T00:00:00`);
      const endDt = new Date(`${String(contract.move_out_date).split('T')[0]}T00:00:00`);
      if (!isNaN(startDt.getTime()) && !isNaN(endDt.getTime())) {
        let cnt = 0;
        for (let cur = new Date(startDt); cur <= endDt; cur.setDate(cur.getDate() + 1)) {
          if (cur.getDay() === dNum) cnt++;
        }
        return cnt;
      }
    }
    return getDayOccurrences(startStr, dNum, [dNum]);
  };

  const dayLines = [];
  let totalNadsCount = 0;
  [3, 5, 6, 0].forEach(dNum => {
    const grp = dayGroups[dNum];
    if (grp.length === 0) return;
    const count = countOccurrences(dNum);
    if (count <= 0) return;
    totalNadsCount += count;
    const unitPrice = grp.reduce((sum, x) => sum + x.price, 0);
    const amount = unitPrice * count;
    const stallsStr = grp.map(x => x.name).join(', ');
    const isFriFree = dNum === 5 && unitPrice === 0;
    dayLines.push({
      dayNum: dNum,
      dayLabel: `${FULL_DAY_NAMES[dNum]} ล็อค : ${stallsStr}`,
      calcLabel: `${count} วัน x ${unitPrice.toLocaleString('th-TH')}.-${isFriFree ? ' (ฟรีค่าล็อค)' : ''}`,
      count,
      unitPrice,
      amount
    });
  });

  const elecUnits = parseNumber(contract.elec_unit || 0);
  const elecLine = elecUnits > 0 && totalNadsCount > 0
    ? {
        totalNads: totalNadsCount,
        elecUnits,
        amount: totalNadsCount * elecUnits * 10,
        label: `ค่าไฟ: ${totalNadsCount} วัน x (${elecUnits} หน่วย x 10บ.)`
      }
    : null;

  return {
    dateRangeLabel,
    totalNadsCount,
    dayLines,
    elecLine,
    storageFee: parseNumber(contract.storage_fee || 0)
  };
}

/**
 * Returns current Date adjusted to Asia/Bangkok wall-clock components.
 */
export function getBangkokNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(now);

  const get = (type) => Number(parts.find(p => p.type === type)?.value || 0);
  return new Date(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
}

function buildPhoneSuffixPattern(cleanPhone) {
  const digits = String(cleanPhone || '').replace(/[^0-9]/g, '');
  if (digits.length < 8) return '';
  // Last 8 digits match both 0812345678, 081-234-5678, and +66812345678
  const tail4 = digits.slice(-4);
  const mid4 = digits.slice(-8, -4);
  return `%${mid4}%${tail4}%`;
}

function phonesMatch(rawPhone, cleanTarget) {
  if (!rawPhone || !cleanTarget) return false;
  return normalizeThaiPhoneNumber(rawPhone) === cleanTarget;
}

const DAY_ORDER = [
  { num: 3, shortLabel: 'พ.' },
  { num: 5, shortLabel: 'ศ.' },
  { num: 6, shortLabel: 'ส.' },
  { num: 0, shortLabel: 'อา.' }
];

function extractMonthlyDayStalls(contract) {
  const byDay = { 3: [], 5: [], 6: [], 0: [] };
  const add = (dNum, name) => {
    const clean = cleanStallName(name);
    if (!clean || !byDay[dNum]) return;
    if (!byDay[dNum].includes(clean)) byDay[dNum].push(clean);
  };

  let parsed = null;
  if (contract?.stall_details) {
    try {
      parsed = typeof contract.stall_details === 'string'
        ? JSON.parse(contract.stall_details)
        : contract.stall_details;
    } catch (e) {}
  }

  if (Array.isArray(parsed) && parsed.length > 0) {
    parsed.forEach(s => {
      const sName = s?.name || s?.stall_name || '';
      const days = Array.isArray(s?.days) ? s.days : [];
      days.forEach(d => {
        const n = Number(d);
        if (byDay[n]) add(n, sName);
      });
    });
  }

  const hasAny = DAY_ORDER.some(d => byDay[d.num].length > 0);
  if (!hasAny) {
    const fallbackStalls = cleanStallName(contract?.stalls || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const sel = String(contract?.selected_days || '').toLowerCase();
    if (sel.includes('wed') || sel.includes('พุธ')) fallbackStalls.forEach(s => add(3, s));
    if (sel.includes('fri') || sel.includes('ศุกร์')) fallbackStalls.forEach(s => add(5, s));
    if (sel.includes('sat') || sel.includes('เสาร์')) fallbackStalls.forEach(s => add(6, s));
    if (sel.includes('sun') || sel.includes('อาทิตย์')) fallbackStalls.forEach(s => add(0, s));
  }

  return DAY_ORDER
    .filter(d => byDay[d.num].length > 0)
    .map(d => ({
      dayNum: d.num,
      shortLabel: d.shortLabel,
      stallsText: byDay[d.num].join(', ')
    }));
}

function estimateFullNextMonthTotal(contract, stallsMaster, nextYear, nextMonth) {
  if (!contract) return 0;
  if (contract.customer_type === 'VIP' || contract.customer_type === 'Room') {
    return parseNumber(contract.total_price);
  }
  let details = [];
  try {
    details = typeof contract.stall_details === 'string'
      ? JSON.parse(contract.stall_details || '[]')
      : (Array.isArray(contract.stall_details) ? contract.stall_details : []);
  } catch (e) {}
  if (!Array.isArray(details) || details.length === 0 || !Array.isArray(stallsMaster) || stallsMaster.length === 0) {
    return parseNumber(contract.total_price);
  }
  const isFullPackage = checkIsFullPackage(contract);
  const lastDay = new Date(nextYear, nextMonth + 1, 0).getDate();
  const activeDates = new Set();
  let rentTotal = 0;
  for (let d = 1; d <= lastDay; d++) {
    const dow = new Date(nextYear, nextMonth, d).getDay();
    details.forEach(st => {
      const days = Array.isArray(st?.days) ? st.days : [];
      if (!days.includes(dow)) return;
      const sMaster = stallsMaster.find(
        s => s.name === st.name || cleanStallName(s.name) === cleanStallName(st.name)
      );
      if (!sMaster) return;
      rentTotal += calculateStallDayPrice(sMaster, dow, contract.customer_type, isFullPackage);
      activeDates.add(d);
    });
  }
  if (activeDates.size === 0) return parseNumber(contract.total_price);
  return rentTotal + (activeDates.size * parseNumber(contract.elec_unit || 0) * 10) + parseNumber(contract.storage_fee || 0);
}

/**
 * Finds customer identity across all 3 business modules (Monthly, Rooms, Storage)
 * using indexed phone suffix filtering on Supabase instead of full-table scans.
 */
export async function findCustomerAcrossModules(supabaseAdmin, rawPhone) {
  const cleanPhone = normalizeThaiPhoneNumber(rawPhone);
  const pattern = buildPhoneSuffixPattern(cleanPhone);
  if (!pattern) {
    return { found: false, customerName: '', categories: [] };
  }

  const [monthlyRes, roomRes, storageRes] = await Promise.all([
    supabaseAdmin
      .from('monthly_bookings')
      .select('id, booker_name, phone, status, booking_month')
      .ilike('phone', pattern)
      .neq('status', 'ยกเลิก')
      .order('booking_month', { ascending: false })
      .limit(20),
    supabaseAdmin
      .from('room_contracts')
      .select('id, tenant_name, phone, room_no, status')
      .ilike('phone', pattern)
      .order('created_at', { ascending: false })
      .limit(10),
    supabaseAdmin
      .from('storage')
      .select('id, owner_name, phone, stall_name, status')
      .ilike('phone', pattern)
      .order('created_at', { ascending: false })
      .limit(10)
  ]);

  const monthlyMatches = (monthlyRes.data || []).filter(r => phonesMatch(r.phone, cleanPhone));
  const roomMatches = (roomRes.data || []).filter(r => phonesMatch(r.phone, cleanPhone));
  const storageMatches = (storageRes.data || []).filter(r => phonesMatch(r.phone, cleanPhone));

  const categories = [];
  if (monthlyMatches.length > 0) categories.push('monthly');
  if (roomMatches.length > 0) categories.push('room');
  if (storageMatches.length > 0) categories.push('storage');

  const customerName =
    monthlyMatches[0]?.booker_name ||
    roomMatches[0]?.tenant_name ||
    storageMatches[0]?.owner_name ||
    '';

  return {
    found: categories.length > 0,
    customerName,
    categories,
    counts: {
      monthly: monthlyMatches.length,
      room: roomMatches.length,
      storage: storageMatches.length
    }
  };
}

/**
 * Fetches full unified customer portfolio across Monthly Stalls, Room Rentals, and Storage
 * for both LINE Webhook ("เช็คยอด") and LIFF Hub.
 */
export async function fetchUnifiedCustomerPortfolio(supabaseAdmin, rawPhone, now = new Date()) {
  const cleanPhone = normalizeThaiPhoneNumber(rawPhone);
  const pattern = buildPhoneSuffixPattern(cleanPhone);
  if (!pattern) {
    return { customerName: '', phone: cleanPhone, monthly: [], rooms: [], storage: [] };
  }

  const bangkokNow = getBangkokNow(now);
  const currentMonthKey = getBangkokCurrentMonthKey(now);

  const [monthlyRes, stallsRes, roomContractsRes, storageRes] = await Promise.all([
    supabaseAdmin
      .from('monthly_bookings')
      .select('id, booker_name, phone, stalls, booking_month, total_price, paid_amount, status, customer_type, start_date, product, stall_details, selected_days, elec_unit, storage_fee, renewal_status, move_out_date, note')
      .ilike('phone', pattern)
      .neq('status', 'ยกเลิก')
      .limit(60),
    supabaseAdmin
      .from('stalls')
      .select('name, type, price_wed, price_fri, price_sat, price_sun, price_month'),
    supabaseAdmin
      .from('room_contracts')
      .select('id, contract_no, room_id, room_no, tenant_name, phone, start_date, end_date, rent_amount, water_rate, elec_rate, status')
      .ilike('phone', pattern)
      .order('created_at', { ascending: false })
      .limit(10),
    supabaseAdmin
      .from('storage')
      .select('id, stall_name, owner_name, phone, start_date, end_date, status, note')
      .ilike('phone', pattern)
      .order('end_date', { ascending: false })
      .limit(15)
  ]);

  const allMatchedMonthly = (monthlyRes.data || []).filter(
    b => phonesMatch(b.phone, cleanPhone) && b.customer_type !== 'Regular'
  );
  const stallsMaster = stallsRes.data || [];

  const filteredMonthlyRaw = allMatchedMonthly
    .filter(c => {
      const rem = Math.max(0, parseNumber(c.total_price) - parseNumber(c.paid_amount));
      const mk = getBookingMonthKey(c.booking_month);
      return rem > 0 || (mk && mk >= currentMonthKey);
    })
    .sort((a, b) => getBookingMonthKey(b.booking_month).localeCompare(getBookingMonthKey(a.booking_month)));

  // Fetch payment history for each visible monthly contract (resolve Storage slip paths to 15-min signed URLs; never leak raw base64 blobs)
  const monthlyPaymentsMap = new Map();
  const monthlyIds = filteredMonthlyRaw.map(c => c.id).filter(Boolean);
  if (monthlyIds.length > 0) {
    const { data: mTxns } = await supabaseAdmin
      .from('transactions')
      .select('id, booking_ref, date, timestamp, created_at, total_amount, method, category, bill_type, slip_url')
      .in('booking_ref', monthlyIds)
      .order('timestamp', { ascending: false });

    const validTxns = (mTxns || []).filter(t => t.bill_type !== 'รายจ่าย' && t.bill_type !== 'expenses' && parseNumber(t.total_amount) > 0);
    const signedSlipMap = new Map();
    await Promise.all(
      validTxns.map(async (t) => {
        const rawPath = String(t.slip_url || '').trim();
        if (!rawPath || rawPath.startsWith('data:')) return;
        if (rawPath.startsWith('http://') || rawPath.startsWith('https://')) {
          signedSlipMap.set(t.id, rawPath);
          return;
        }
        const { data: signed } = await supabaseAdmin.storage
          .from('payment-slips')
          .createSignedUrl(rawPath, 900);
        if (signed?.signedUrl) signedSlipMap.set(t.id, signed.signedUrl);
      })
    );

    validTxns.forEach(t => {
      const amt = parseNumber(t.total_amount);
      const list = monthlyPaymentsMap.get(t.booking_ref) || [];
      list.push({
        id: t.id,
        paidAt: t.timestamp || t.created_at || t.date || '',
        date: t.date || '',
        amount: amt,
        method: t.method || 'โอนเงิน',
        slipSignedUrl: signedSlipMap.get(t.id) || ''
      });
      monthlyPaymentsMap.set(t.booking_ref, list);
    });
  }

  // Fetch pending & rejected LINE slip submissions + pending non-renewal requests strictly for this exact normalized phone
  const [recentSlipsRes, pendingReqRes] = await Promise.all([
    supabaseAdmin
      .from('payment_slip_submissions')
      .select('id, phone, target_type, target_id, source_contract_id, submission_purpose, target_month, declared_amount, status, reject_reason, reviewed_at, created_at')
      .eq('phone', cleanPhone)
      .in('status', ['pending', 'rejected'])
      .order('created_at', { ascending: false })
      .limit(30),
    supabaseAdmin
      .from('line_service_requests')
      .select('id, phone, contract_id, request_type, status, reason, created_at')
      .eq('phone', cleanPhone)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(20)
  ]);

  const recentSlips = (recentSlipsRes.data || []).filter(s => phonesMatch(s.phone, cleanPhone));
  const pendingSlips = recentSlips.filter(s => s.status === 'pending');
  const pendingRequests = (pendingReqRes.data || []).filter(r => phonesMatch(r.phone, cleanPhone));

  const relevantMonthly = filteredMonthlyRaw.map(c => {
      const total = parseNumber(c.total_price);
      const paid = parseNumber(c.paid_amount);
      const remaining = Math.max(0, total - paid);
      const minDue = calculateInvoiceMinimumDue({
        item: c,
        monthlyList: allMatchedMonthly,
        stalls: stallsMaster,
        referenceDate: bangkokNow
      });

      // Compute next-month renewal eligibility (ONLY allowed once current month remaining === 0)
      const ym = parseContractYearMonth(c);
      let renewalInfo = null;
      if (ym) {
        const nextDt = new Date(ym.year, ym.month + 1, 1);
        const nextY = nextDt.getFullYear();
        const nextM = nextDt.getMonth();
        const nextMonthKey = `${nextY}-${String(nextM + 1).padStart(2, '0')}`;
        const nextMonthLabel = `${monthNamesFull[nextM]} ${nextY + 543}`;

        // Look for an existing next-month contract belonging to this customer
        const myStallKey = cleanStallName(c.stalls || '').toLowerCase();
        const nextCandidates = allMatchedMonthly.filter(x => getBookingMonthKey(x.booking_month) === nextMonthKey);
        const nextContract =
          nextCandidates.find(x => cleanStallName(x.stalls || '').toLowerCase() === myStallKey) ||
          nextCandidates[0] ||
          null;

        const nextTotal = nextContract
          ? parseNumber(nextContract.total_price)
          : estimateFullNextMonthTotal(c, stallsMaster, nextY, nextM);
        const nextPaid = nextContract ? parseNumber(nextContract.paid_amount) : 0;
        const minAdvance25 = Math.round(nextTotal * 0.25);
        const advanceShortfall = Math.max(0, minAdvance25 - nextPaid);
        const isAdvanceMet = minAdvance25 > 0 && nextPaid >= minAdvance25;

        const contractPendingRenewalSlip = pendingSlips.find(
          s =>
            s.submission_purpose === 'renewal_advance' &&
            (s.source_contract_id === c.id || (nextContract && s.target_id === nextContract.id))
        );
        const contractPendingNonRenewal = pendingRequests.find(
          r => r.contract_id === c.id && r.request_type === 'non_renewal'
        );

        const isNonRenewing = c.renewal_status === 'ไม่ต่อสัญญา' || Boolean(c.move_out_date);
        const isCurrentMonthOrEarlier = getBookingMonthKey(c.booking_month) <= currentMonthKey;

        renewalInfo = {
          nextMonthKey,
          nextMonthLabel,
          nextContractId: nextContract?.id || null,
          nextTotal,
          nextPaid,
          minAdvance25,
          advanceShortfall,
          isAdvanceMet,
          isConfirmed: isAdvanceMet || c.renewal_status === 'ต่อสัญญาแล้ว',
          isNonRenewing,
          hasPendingRenewalSlip: Boolean(contractPendingRenewalSlip),
          pendingRenewalAmount: contractPendingRenewalSlip ? parseNumber(contractPendingRenewalSlip.declared_amount) : 0,
          hasPendingNonRenewal: Boolean(contractPendingNonRenewal),
          pendingNonRenewalReason: contractPendingNonRenewal?.reason || '',
          // Show renew button ONLY when current month is 100% paid, not yet confirmed, not non-renewing, and on current month
          canShowRenewButton:
            isCurrentMonthOrEarlier &&
            remaining <= 0 &&
            !isNonRenewing &&
            !isAdvanceMet &&
            c.renewal_status !== 'ต่อสัญญาแล้ว' &&
            !contractPendingRenewalSlip &&
            !contractPendingNonRenewal
        };
      }

      const myPendingSlips = pendingSlips.filter(
        s => s.target_type === 'monthly' && (s.target_id === c.id || s.source_contract_id === c.id)
      );
      const mySlipHistory = recentSlips
        .filter(s => s.target_type === 'monthly' && (s.target_id === c.id || s.source_contract_id === c.id))
        .map(s => ({
          id: s.id,
          status: s.status,
          amount: parseNumber(s.declared_amount),
          createdAt: s.created_at,
          reviewedAt: s.reviewed_at || '',
          rejectReason: s.reject_reason || '',
          submissionPurpose: s.submission_purpose || 'payment',
          targetMonth: s.target_month || ''
        }));

      return {
        id: c.id,
        bookerName: c.booker_name || '',
        stalls: cleanStallName(c.stalls || '-'),
        dayStalls: extractMonthlyDayStalls(c),
        product: c.product || '-',
        bookingMonth: formatBookingMonth(c.booking_month),
        monthKey: getBookingMonthKey(c.booking_month),
        startDate: c.start_date,
        selectedDays: c.selected_days || '',
        totalPrice: total,
        paidAmount: paid,
        remaining,
        paidPercent: total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 100,
        renewalStatus: c.renewal_status || '',
        moveOutDate: c.move_out_date || null,
        invoiceDetail: buildMonthlyInvoiceDetail(c, stallsMaster),
        minDue,
        renewalInfo,
        pendingSlips: myPendingSlips,
        slipHistory: mySlipHistory,
        payments: monthlyPaymentsMap.get(c.id) || []
      };
    });

  // Room contracts & invoices
  const matchedContracts = (roomContractsRes.data || []).filter(
    rc => phonesMatch(rc.phone, cleanPhone) && !['terminated', 'cancelled', 'ended'].includes(String(rc.status || '').toLowerCase())
  );

  let rooms = [];
  if (matchedContracts.length > 0) {
    const contractIds = matchedContracts.map(c => c.id);
    const { data: invoices } = await supabaseAdmin
      .from('room_invoices')
      .select('id, invoice_no, room_id, contract_id, billing_month, issue_date, due_date, rent_amount, water_amount, elec_amount, common_fee, other_fees, discount, total_amount, paid_amount, payment_status')
      .in('contract_id', contractIds)
      .order('billing_month', { ascending: false })
      .limit(24);

    const visibleInvoiceIds = (invoices || []).map(i => i.id).filter(Boolean);
    const roomPaymentsMap = new Map();
    if (visibleInvoiceIds.length > 0) {
      const { data: rPays } = await supabaseAdmin
        .from('room_payments')
        .select('id, invoice_id, amount, payment_method, payment_date, created_at')
        .in('invoice_id', visibleInvoiceIds)
        .order('payment_date', { ascending: false });

      (rPays || []).forEach(p => {
        const amt = parseNumber(p.amount);
        if (amt <= 0) return;
        const list = roomPaymentsMap.get(p.invoice_id) || [];
        list.push({
          id: p.id,
          paidAt: p.payment_date || p.created_at || '',
          amount: amt,
          method: p.payment_method || 'โอนเงิน'
        });
        roomPaymentsMap.set(p.invoice_id, list);
      });
    }

    rooms = matchedContracts.map(rc => {
      const myInvoices = (invoices || [])
        .filter(inv => inv.contract_id === rc.id)
        .filter(inv => {
          const rem = Math.max(0, parseNumber(inv.total_amount) - parseNumber(inv.paid_amount));
          return rem > 0 || (inv.billing_month && inv.billing_month >= currentMonthKey);
        })
        .slice(0, 3)
        .map(inv => {
          const total = parseNumber(inv.total_amount);
          const paid = parseNumber(inv.paid_amount);
          return {
            id: inv.id,
            invoiceNo: inv.invoice_no || '',
            billingMonth: formatBookingMonth(inv.billing_month),
            rawMonth: inv.billing_month,
            dueDate: inv.due_date || '',
            rentAmount: parseNumber(inv.rent_amount),
            waterAmount: parseNumber(inv.water_amount),
            elecAmount: parseNumber(inv.elec_amount),
            totalAmount: total,
            paidAmount: paid,
            remaining: Math.max(0, total - paid),
            paymentStatus: inv.payment_status || 'unpaid',
            payments: roomPaymentsMap.get(inv.id) || []
          };
        });

      return {
        contractId: rc.id,
        contractNo: rc.contract_no || '',
        roomId: rc.room_id,
        roomNo: rc.room_no || '-',
        tenantName: rc.tenant_name || '',
        startDate: rc.start_date,
        endDate: rc.end_date,
        rentAmount: parseNumber(rc.rent_amount),
        status: rc.status,
        invoices: myInvoices
      };
    });
  }

  // Storage items (active / non-cancelled)
  const todayStr = `${bangkokNow.getFullYear()}-${String(bangkokNow.getMonth() + 1).padStart(2, '0')}-${String(bangkokNow.getDate()).padStart(2, '0')}`;
  const storage = (storageRes.data || [])
    .filter(st => phonesMatch(st.phone, cleanPhone) && !['ยกเลิก', 'รับคืนแล้ว', 'คืนของแล้ว'].includes(String(st.status || '').trim()))
    .map(st => {
      const endStr = st.end_date ? String(st.end_date).split('T')[0] : '';
      let daysLeft = null;
      if (endStr) {
        const diffMs = new Date(`${endStr}T00:00:00`).getTime() - new Date(`${todayStr}T00:00:00`).getTime();
        daysLeft = Math.round(diffMs / 86400000);
      }
      return {
        id: st.id,
        stallName: cleanStallName(st.stall_name || '-'),
        ownerName: st.owner_name || '',
        startDate: st.start_date ? String(st.start_date).split('T')[0] : '',
        endDate: endStr,
        status: st.status || 'ฝากอยู่',
        note: st.note || '',
        daysLeft
      };
    });

  const customerName =
    relevantMonthly[0]?.bookerName ||
    allMatchedMonthly[0]?.booker_name ||
    rooms[0]?.tenantName ||
    storage[0]?.ownerName ||
    '';

  return {
    customerName,
    phone: cleanPhone,
    monthly: relevantMonthly,
    rooms,
    storage
  };
}
