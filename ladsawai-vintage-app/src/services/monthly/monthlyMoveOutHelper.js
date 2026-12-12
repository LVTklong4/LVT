import { parseNumber, cleanStallName } from '@/utils/numberHelper';
import { monthNamesFull, monthNamesShort } from '@/utils/thaiDateHelper';

/**
 * Resolve { year, monthIndex (0-11), firstDayStr, lastDayStr } from a monthly_bookings item.
 */
export function getMonthRangeForMonthlyItem(item) {
  if (!item) return null;
  let y, m;

  if (item.start_date && String(item.start_date).includes('-')) {
    const parts = String(item.start_date).split('T')[0].split('-');
    if (parts.length === 3) {
      y = parseInt(parts[0], 10);
      m = parseInt(parts[1], 10) - 1;
    }
  }

  if ((y === undefined || isNaN(y)) && item.booking_month) {
    const bm = String(item.booking_month).trim();
    if (/^\d{4}-\d{2}/.test(bm)) {
      const [yy, mm] = bm.split('-');
      y = parseInt(yy, 10);
      m = parseInt(mm, 10) - 1;
    } else {
      const foundMonthIdx = monthNamesFull.findIndex(name => bm.includes(name));
      const foundShortIdx = monthNamesShort.findIndex(name => bm.includes(name));
      const idx = foundMonthIdx >= 0 ? foundMonthIdx : foundShortIdx;
      const yearMatch = bm.match(/(25\d{2}|20\d{2})/);
      if (idx >= 0 && yearMatch) {
        let yr = parseInt(yearMatch[1], 10);
        if (yr > 2400) yr -= 543;
        y = yr;
        m = idx;
      }
    }
  }

  if (y === undefined || isNaN(y) || m === undefined || isNaN(m)) {
    const now = new Date();
    y = now.getFullYear();
    m = now.getMonth();
  }

  const lastDay = new Date(y, m + 1, 0).getDate();
  const pad = (n) => String(n).padStart(2, '0');
  return {
    year: y,
    monthIndex: m,
    firstDayStr: `${y}-${pad(m + 1)}-01`,
    lastDayStr: `${y}-${pad(m + 1)}-${pad(lastDay)}`
  };
}

export function formatThaiDateShort(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(`${String(dateStr).split('T')[0]}T00:00:00+07:00`);
  if (isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    year: '2-digit'
  });
}

function getStallPriceForDay(stallObj, dow, isThreeDayBundle = false) {
  if (!stallObj) return 0;
  if (dow === 3) return parseNumber(stallObj.price_wed ?? stallObj.price_sat ?? 300);
  if (dow === 5) return parseNumber(stallObj.price_fri ?? 0);
  if (dow === 6) {
    const p = parseNumber(stallObj.price_sat ?? 300);
    return (isThreeDayBundle && p === 300) ? 250 : p;
  }
  if (dow === 0) {
    const p = parseNumber(stallObj.price_sun ?? 300);
    return (isThreeDayBundle && p === 300) ? 250 : p;
  }
  return 0;
}

/**
 * Calculate Pro-rata settlement from start of contract/month through moveOutDateStr (inclusive).
 */
export function calculateMoveOutProrata(item, stalls = [], moveOutDateStr) {
  const range = getMonthRangeForMonthlyItem(item);
  if (!range || !moveOutDateStr) return null;

  const contractStartStr = (item.start_date && String(item.start_date).split('T')[0] > range.firstDayStr)
    ? String(item.start_date).split('T')[0]
    : range.firstDayStr;

  const parsedDetails = (() => {
    try {
      const d = typeof item.stall_details === 'string' ? JSON.parse(item.stall_details) : item.stall_details;
      return Array.isArray(d) ? d : null;
    } catch {
      return null;
    }
  })();

  const selDaysStr = String(item.selected_days || '').toLowerCase();
  const defaultDays = [];
  if (selDaysStr.includes('wed') || selDaysStr.includes('พุธ')) defaultDays.push(3);
  if (selDaysStr.includes('fri') || selDaysStr.includes('ศุกร์')) defaultDays.push(5);
  if (selDaysStr.includes('sat') || selDaysStr.includes('เสาร์')) defaultDays.push(6);
  if (selDaysStr.includes('sun') || selDaysStr.includes('อาทิตย์')) defaultDays.push(0);

  const stallEntries = parsedDetails && parsedDetails.length > 0
    ? parsedDetails.map(d => ({
        name: cleanStallName(d.name),
        days: Array.isArray(d.days) && d.days.length > 0 ? d.days : defaultDays
      }))
    : String(item.stalls || '').split(',').map(s => cleanStallName(s)).filter(Boolean).map(name => ({
        name,
        days: defaultDays
      }));

  const allDaysSet = new Set(defaultDays);
  stallEntries.forEach(e => (e.days || []).forEach(d => allDaysSet.add(d)));
  const isThreeDayBundle = allDaysSet.has(3) && allDaysSet.has(6) && allDaysSet.has(0);

  let activeDaysCount = 0;
  let totalMonthDaysCount = 0;
  let proRataRent = 0;

  const dayMeta = {
    3: { key: 'wed', label: 'พุธ', count: 0, amount: 0, stalls: new Set() },
    5: { key: 'fri', label: 'ศุกร์', count: 0, amount: 0, stalls: new Set() },
    6: { key: 'sat', label: 'เสาร์', count: 0, amount: 0, stalls: new Set() },
    0: { key: 'sun', label: 'อาทิตย์', count: 0, amount: 0, stalls: new Set() }
  };

  const startDt = new Date(`${contractStartStr}T00:00:00`);
  const endMonthDt = new Date(`${range.lastDayStr}T00:00:00`);
  const exitDt = new Date(`${moveOutDateStr}T00:00:00`);

  for (let cur = new Date(startDt); cur <= endMonthDt; cur.setDate(cur.getDate() + 1)) {
    const dow = cur.getDay();
    if (![0, 3, 5, 6].includes(dow)) continue;

    let dayRent = 0;
    let hasStallOnDay = false;
    stallEntries.forEach(entry => {
      if (entry.days.includes(dow)) {
        hasStallOnDay = true;
        const stallObj = stalls.find(s => cleanStallName(s.name) === entry.name);
        dayRent += getStallPriceForDay(stallObj, dow, isThreeDayBundle);
        if (cur <= exitDt && dayMeta[dow]) {
          dayMeta[dow].stalls.add(entry.name);
        }
      }
    });

    if (hasStallOnDay) {
      totalMonthDaysCount++;
      if (cur <= exitDt) {
        activeDaysCount++;
        proRataRent += dayRent;
        if (dayMeta[dow]) {
          dayMeta[dow].count += 1;
          dayMeta[dow].amount += dayRent;
        }
      }
    }
  }

  const dayCards = [3, 5, 6, 0]
    .map(dow => {
      const m = dayMeta[dow];
      if (!m || m.count === 0) return null;
      return {
        key: m.key,
        dow,
        label: m.label,
        stallsText: Array.from(m.stalls).join(', '),
        count: m.count,
        pricePerDay: m.count > 0 ? Math.round(m.amount / m.count) : 0,
        amount: m.amount
      };
    })
    .filter(Boolean);

  // Fallback for VIP/Room or custom-priced contracts where stall catalog prices don't match total_price
  const origTotal = parseNumber(item.total_price || 0);
  const origElecPrice = parseNumber(item.elec_price || 0);
  const elecUnit = parseNumber(item.elec_unit || 0);
  const storageFee = parseNumber(item.storage_fee || 0);
  const discount = parseNumber(item.discount || 0);
  const paidAmount = parseNumber(item.paid_amount || 0);

  if (proRataRent === 0 && totalMonthDaysCount > 0 && origTotal > 0) {
    const baseRent = Math.max(0, origTotal - origElecPrice - storageFee + discount);
    proRataRent = Math.round((baseRent * activeDaysCount) / totalMonthDaysCount);
  }

  // Pro-rata electricity: activeDaysCount * elecUnit * 10 (or proportional if elecUnit missing)
  let proRataElec = 0;
  if (elecUnit > 0) {
    proRataElec = activeDaysCount * elecUnit * 10;
  } else if (origElecPrice > 0 && totalMonthDaysCount > 0) {
    proRataElec = Math.round((origElecPrice * activeDaysCount) / totalMonthDaysCount);
  }

  const netShouldPay = Math.max(0, proRataRent + proRataElec + storageFee - discount);
  const balanceDiff = netShouldPay - paidAmount;

  return {
    activeDaysCount,
    totalMonthDaysCount,
    dayCards,
    proRataRent,
    elecUnit,
    elecPrice: proRataElec,
    origElecPrice,
    storageFee,
    discount,
    paidAmount,
    netShouldPay,
    balanceDiff,
    contractStartStr,
    lastDayStr: range.lastDayStr
  };
}
