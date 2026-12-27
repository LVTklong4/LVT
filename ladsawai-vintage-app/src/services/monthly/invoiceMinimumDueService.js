import { parseNumber, cleanStallName } from '@/utils/numberHelper';
import { monthNamesFull, monthNamesShort, formatBookingMonth } from '@/utils/thaiDateHelper';
import { calculateStallDayPrice, checkIsFullPackage } from './monthlyPricingService';

const THAI_MONTH_INDEX = monthNamesFull.reduce((acc, name, idx) => {
  acc[name] = idx;
  return acc;
}, {});

const GENERIC_NAMES = new Set(['', '-', 'ไม่ระบุชื่อ', 'ร้านค้าประจำ']);

function getMoveOutDateStr(item) {
  if (!item) return '';
  if (item.move_out_date) return String(item.move_out_date).split('T')[0];
  const m = String(item.note || '').match(/\[MOVE_OUT:(\d{4}-\d{2}-\d{2})\]/);
  return m ? m[1] : '';
}

export function parseContractYearMonth(item) {
  if (!item) return null;
  const formatted = formatBookingMonth(item.booking_month);
  if (formatted && formatted !== '-') {
    const parts = formatted.trim().split(/\s+/);
    if (parts.length >= 2 && THAI_MONTH_INDEX[parts[0]] !== undefined) {
      let yr = parseInt(parts[1], 10);
      if (!isNaN(yr)) {
        if (yr > 2400) yr -= 543;
        return { year: yr, month: THAI_MONTH_INDEX[parts[0]] };
      }
    }
  }
  const raw = String(item.booking_month || item.start_date || '').split('T')[0];
  const m = raw.match(/^(\d{4})-(\d{1,2})/);
  if (m) {
    let yr = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10) - 1;
    if (yr > 2400) yr -= 543;
    if (mo >= 0 && mo <= 11) return { year: yr, month: mo };
  }
  return null;
}

export function formatShortThaiMonth(year, monthIdx) {
  const shortYear = String((year + 543) % 100).padStart(2, '0');
  return `${monthNamesShort[monthIdx] || ''} ${shortYear}`;
}

export function formatShortThaiDate(date = new Date()) {
  const d = date.getDate();
  const m = monthNamesShort[date.getMonth()] || '';
  const y = String((date.getFullYear() + 543) % 100).padStart(2, '0');
  return `${d} ${m} ${y}`;
}

function addMonths(year, monthIdx, delta) {
  const dt = new Date(year, monthIdx + delta, 1);
  return { year: dt.getFullYear(), month: dt.getMonth() };
}

function extractStallSet(item) {
  const set = new Set();
  if (item?.stall_details) {
    try {
      const parsed = typeof item.stall_details === 'string'
        ? JSON.parse(item.stall_details)
        : item.stall_details;
      if (Array.isArray(parsed)) {
        parsed.forEach(s => {
          const n = cleanStallName(s?.name || s?.stall_name || '');
          if (n) set.add(n.toLowerCase());
        });
      }
    } catch (e) {}
  }
  if (set.size === 0 && item?.stalls) {
    cleanStallName(item.stalls)
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean)
      .forEach(s => set.add(s));
  }
  return set;
}

function findAdjacentContract(item, monthlyList, targetYear, targetMonth) {
  if (!item || !Array.isArray(monthlyList) || monthlyList.length === 0) return null;

  const targetPhone = String(item.phone || '').replace(/[^0-9]/g, '');
  const targetName = String(item.booker_name || '').trim().toLowerCase();
  const targetStalls = extractStallSet(item);
  const hasValidPhone = targetPhone.length >= 8;
  const hasValidName = !GENERIC_NAMES.has(targetName);

  let best = null;
  let bestScore = 0;

  for (const cand of monthlyList) {
    if (!cand || cand.id === item.id || cand.status === 'ยกเลิก') continue;
    const ym = parseContractYearMonth(cand);
    if (!ym || ym.year !== targetYear || ym.month !== targetMonth) continue;

    const candPhone = String(cand.phone || '').replace(/[^0-9]/g, '');
    const candName = String(cand.booker_name || '').trim().toLowerCase();
    const samePhone = hasValidPhone && candPhone.length >= 8 && candPhone === targetPhone;
    const sameName = hasValidName && candName === targetName;
    if (!samePhone && !sameName) continue;

    const candStalls = extractStallSet(cand);
    let overlap = 0;
    targetStalls.forEach(s => { if (candStalls.has(s)) overlap++; });

    const score = (samePhone ? 10 : 0) + (sameName ? 5 : 0) + (overlap > 0 ? 20 + overlap : 0);
    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }
  return best;
}

function estimateFullMonthTotal(item, stallsMaster, targetYear, targetMonth) {
  if (!item) return 0;
  if (item.customer_type === 'Regular') return 0;
  if (item.customer_type === 'VIP' || item.customer_type === 'Room') {
    return parseNumber(item.total_price);
  }

  let details = [];
  try {
    details = typeof item.stall_details === 'string'
      ? JSON.parse(item.stall_details || '[]')
      : (Array.isArray(item.stall_details) ? item.stall_details : []);
  } catch (e) {}

  if (!Array.isArray(details) || details.length === 0 || !Array.isArray(stallsMaster) || stallsMaster.length === 0) {
    return parseNumber(item.total_price);
  }

  const isFullPackage = checkIsFullPackage(item);
  const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const activeDates = new Set();
  let rentTotal = 0;

  for (let d = 1; d <= lastDay; d++) {
    const dow = new Date(targetYear, targetMonth, d).getDay();
    details.forEach(st => {
      const days = Array.isArray(st?.days) ? st.days : [];
      if (!days.includes(dow)) return;
      const sMaster = stallsMaster.find(
        s => s.name === st.name || cleanStallName(s.name) === cleanStallName(st.name)
      );
      if (!sMaster) return;
      rentTotal += calculateStallDayPrice(sMaster, dow, item.customer_type, isFullPackage);
      activeDates.add(d);
    });
  }

  if (activeDates.size === 0) return parseNumber(item.total_price);
  const elecTotal = activeDates.size * parseNumber(item.elec_unit || 0) * 10;
  const storageFee = parseNumber(item.storage_fee || 0);
  return rentTotal + elecTotal + storageFee;
}

function getWeekMilestoneRule(dayOfMonth) {
  if (dayOfMonth <= 7) return { id: 'W1', badge: 'สัปดาห์ที่ 1 (50%)', percent: 50, includeRenewal: false };
  if (dayOfMonth <= 14) return { id: 'W2', badge: 'สัปดาห์ที่ 2 (75%)', percent: 75, includeRenewal: false };
  if (dayOfMonth <= 21) return { id: 'W3', badge: 'สัปดาห์ที่ 3 (100%)', percent: 100, includeRenewal: false };
  return { id: 'W4', badge: 'สัปดาห์ที่ 4 (100% + ชำระล่วงหน้า 25%)', percent: 100, includeRenewal: true };
}

/**
 * Calculates today's minimum payment breakdown for a monthly invoice based on
 * the 4-week milestone rules (W1: 50%, W2: 75%, W3: 100%, W4: 100% + 25% next-month renewal deposit).
 */
export function calculateInvoiceMinimumDue({
  item,
  monthlyList = [],
  stalls = [],
  referenceDate = new Date()
}) {
  if (!item || item.customer_type === 'Regular') return null;

  const invYM = parseContractYearMonth(item);
  if (!invYM) return null;

  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth();
  const refDay = referenceDate.getDate();
  const dateLabel = formatShortThaiDate(referenceDate);
  const invMonthLabel = formatShortThaiMonth(invYM.year, invYM.month);

  const total = parseNumber(item.total_price);
  const paid = parseNumber(item.paid_amount || 0);
  const remaining = Math.max(0, total - paid);
  if (total <= 0) return null;

  const monthDiff = (invYM.year - refYear) * 12 + (invYM.month - refMonth);
  const rule = getWeekMilestoneRule(refDay);
  const isNonRenewing = item.renewal_status === 'ไม่ต่อสัญญา' || Boolean(getMoveOutDateStr(item));

  const lines = [];
  let badge = rule.badge;
  let footerNote = '';

  if (monthDiff < 0) {
    // Past month invoice -> full 100% due
    badge = 'เลยกำหนดรอบเดือน (100%)';
    lines.push({
      key: 'past',
      label: `รอบเดือน ${invMonthLabel} (ครบ 100%)`,
      amountDue: remaining,
      isFulfilled: remaining <= 0,
      subtext: remaining > 0 ? `ยอดค้างชำระเต็มรอบเดือน ${invMonthLabel}` : 'ชำระครบทั้งเดือนแล้ว'
    });
  } else if (monthDiff === 0) {
    // Current month invoice -> apply today's weekly milestone
    const targetAmt = rule.percent >= 100 ? total : Math.round((total * rule.percent) / 100);
    const dueCurrent = Math.max(0, targetAmt - paid);

    lines.push({
      key: 'current',
      label: `รอบเดือน ${invMonthLabel} (ขั้นต่ำ ${rule.percent}%)`,
      amountDue: dueCurrent,
      isFulfilled: dueCurrent <= 0,
      subtext: dueCurrent > 0
        ? (paid > 0
          ? `เกณฑ์ ${rule.percent}% = ${targetAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })} | ชำระแล้ว ${paid.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
          : (rule.percent >= 100 ? `ต้องชำระครบ 100% ของเดือน ${invMonthLabel}` : `${rule.percent}% ของยอดรวม ${total.toLocaleString(undefined, { minimumFractionDigits: 2 })}`))
        : `ชำระครบตามเกณฑ์ ${rule.percent}% แล้ว`
    });

    if (rule.includeRenewal) {
      const nextYM = addMonths(invYM.year, invYM.month, 1);
      const nextMonthLabel = formatShortThaiMonth(nextYM.year, nextYM.month);

      if (isNonRenewing) {
        footerNote = `แจ้งไม่ต่อสัญญา/ย้ายออกแล้ว — ไม่คิดยอดชำระล่วงหน้าเดือน ${nextMonthLabel}`;
      } else {
        const nextContract = findAdjacentContract(item, monthlyList, nextYM.year, nextYM.month);
        if (nextContract) {
          const nextTotal = parseNumber(nextContract.total_price);
          const nextPaid = parseNumber(nextContract.paid_amount || 0);
          const nextDepositTarget = Math.round(nextTotal * 0.25);
          const dueNext = Math.max(0, nextDepositTarget - nextPaid);
          lines.push({
            key: 'next_renewal',
            label: `ชำระล่วงหน้าต่อล็อค ${nextMonthLabel} (ขั้นต่ำ 25%)`,
            amountDue: dueNext,
            isFulfilled: dueNext <= 0,
            subtext: dueNext > 0
              ? `25% ของยอดเดือน ${nextMonthLabel} (${nextTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })})${nextPaid > 0 ? ` | ชำระแล้ว ${nextPaid.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : ''}`
              : `ชำระล่วงหน้าต่อล็อคเดือน ${nextMonthLabel} ครบ 25% แล้ว`
          });
        } else {
          const estTotal = estimateFullMonthTotal(item, stalls, nextYM.year, nextYM.month);
          const nextDepositTarget = Math.round(estTotal * 0.25);
          lines.push({
            key: 'next_renewal_est',
            label: `ชำระล่วงหน้าต่อล็อค ${nextMonthLabel} (ขั้นต่ำ 25%)`,
            amountDue: nextDepositTarget,
            isFulfilled: nextDepositTarget <= 0,
            subtext: `ประมาณการ 25% จากยอดเต็มเดือน ${nextMonthLabel} (${estTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })})`
          });
        }
        footerNote = `เพื่อปิดยอดเดือน ${invMonthLabel} และยืนยันความประสงค์ต่อล็อคเดือน ${nextMonthLabel}`;
      }
    }
  } else if (monthDiff === 1) {
    // Next month invoice opened during current month (e.g., Jan invoice opened on Dec 27)
    badge = 'ชำระล่วงหน้าต่อล็อค (25%)';
    const prevContract = findAdjacentContract(item, monthlyList, refYear, refMonth);
    const prevMonthLabel = formatShortThaiMonth(refYear, refMonth);

    if (prevContract) {
      const prevTotal = parseNumber(prevContract.total_price);
      const prevPaid = parseNumber(prevContract.paid_amount || 0);
      const prevTarget = rule.percent >= 100 ? prevTotal : Math.round((prevTotal * rule.percent) / 100);
      const prevDue = Math.max(0, prevTarget - prevPaid);
      if (prevDue > 0) {
        lines.push({
          key: 'prev_due',
          label: `รอบเดือน ${prevMonthLabel} (ขั้นต่ำ ${rule.percent}%)`,
          amountDue: prevDue,
          isFulfilled: false,
          subtext: `ยอดที่ต้องชำระเดือน ${prevMonthLabel} ณ วันที่ ${dateLabel}`
        });
      }
    }

    const depositTarget = Math.round(total * 0.25);
    const dueNext = Math.max(0, depositTarget - paid);
    lines.push({
      key: 'next_deposit',
      label: `ชำระล่วงหน้าต่อล็อค ${invMonthLabel} (ขั้นต่ำ 25%)`,
      amountDue: dueNext,
      isFulfilled: dueNext <= 0,
      subtext: dueNext > 0
        ? `25% ของยอดรวม ${total.toLocaleString(undefined, { minimumFractionDigits: 2 })}${paid > 0 ? ` | ชำระแล้ว ${paid.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : ''}`
        : `ชำระล่วงหน้า 25% ยืนยันต่อล็อคแล้ว`
    });
    footerNote = `เพื่อยืนยันความประสงค์ต่อล็อคประจำเดือน ${invMonthLabel}`;
  } else {
    // Future month > 1 month ahead
    badge = 'ชำระล่วงหน้าจองล็อค (25%)';
    const depositTarget = Math.round(total * 0.25);
    const dueFuture = Math.max(0, depositTarget - paid);
    lines.push({
      key: 'future_deposit',
      label: `ชำระล่วงหน้าจองล็อค ${invMonthLabel} (ขั้นต่ำ 25%)`,
      amountDue: dueFuture,
      isFulfilled: dueFuture <= 0,
      subtext: dueFuture > 0
        ? `25% ของยอดรวม ${total.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
        : 'ชำระล่วงหน้าจองล็อคครบ 25% แล้ว'
    });
  }

  const totalMinDueToday = lines.reduce((sum, l) => sum + (l.amountDue || 0), 0);

  return {
    dateLabel,
    badge,
    lines,
    totalMinDueToday,
    allFulfilled: totalMinDueToday <= 0,
    footerNote
  };
}
