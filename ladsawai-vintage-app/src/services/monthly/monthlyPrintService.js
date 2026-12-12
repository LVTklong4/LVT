import { formatPrice, formatPriceInt, parseNumber } from '@/utils/numberHelper';
import { monthNamesFull, formatBookingMonth } from '@/utils/thaiDateHelper';
import { calculateStallDayPrice, checkIsFullPackage } from './monthlyPricingService';
import { normalizePaymentMethodThai } from '@/utils/receiptImageHelper';

/**
 * Counts occurrences of a specific day of week within the contract's month range.
 */
export function getDayOccurrences(startDateStr, dayOfWeek, daysActive) {
  if (!daysActive || !daysActive.includes(dayOfWeek)) return 0;
  let year, monthVal, startDay;
  if (typeof startDateStr === 'string' && startDateStr.includes('-')) {
    const parts = startDateStr.split('T')[0].split('-');
    if (parts.length === 3 && !isNaN(parseInt(parts[0], 10))) {
      year = parseInt(parts[0], 10);
      monthVal = parseInt(parts[1], 10) - 1;
      startDay = parseInt(parts[2], 10);
    }
  }
  if (year === undefined || isNaN(year)) {
    const startD = new Date(startDateStr);
    year = startD.getFullYear();
    monthVal = startD.getMonth();
    startDay = startD.getDate();
  }
  const lastDay = new Date(year, monthVal + 1, 0).getDate();
  let count = 0;
  for (let d = (startDay || 1); d <= lastDay; d++) {
    const currentD = new Date(year, monthVal, d);
    if (currentD.getDay() === dayOfWeek) count++;
  }
  return count;
}

/**
 * Builds HTML document for 80mm thermal receipt printing.
 */
export function generateMonthlyReceiptHTML({
  item,
  stalls = [],
  adminUser = null,
  activeMonthlyTransactions = [],
  customCounts = null // { satCount, sunCount, wedCount, month, product, txnNo, payments }
}) {
  if (!item) return '';

  let details = [];
  try {
    details = JSON.parse(item.stall_details || '[]');
  } catch (e) {}

  const isFullPackage = checkIsFullPackage(item);

  const elecRate = item.elec_unit !== undefined && item.elec_unit !== null
    ? parseNumber(item.elec_unit) * 10
    : 20;

  const dayGroups = { 3: [], 5: [], 6: [], 0: [] };

  details.forEach((stallDetail) => {
    const stallName = stallDetail.name;
    const sMaster = stalls.find(s => s.name === stallName);
    if (!sMaster) return;

    const stallDays = Array.isArray(stallDetail.days) ? stallDetail.days : [];
    [3, 5, 6, 0].forEach((dNum) => {
      if (stallDays.includes(dNum)) {
        const price = calculateStallDayPrice(sMaster, dNum, item.customer_type, isFullPackage);
        dayGroups[dNum].push({ name: stallName, price });
      }
    });
  });

  const now = new Date();
  const formattedTransaction = now.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }) + ' ' + now.toLocaleTimeString('th-TH', { hour12: false });

  const empCode = adminUser?.employee_id || adminUser?.name || 'lvt-admin';

  let invoiceMonth = customCounts?.month || formatBookingMonth(item.booking_month);
  if (invoiceMonth === '-') {
    const thaiMonth = monthNamesFull[now.getMonth()];
    const thaiYear = now.getFullYear() + 543;
    invoiceMonth = `${thaiMonth} ${thaiYear}`;
  }

  const cleanStall = (name) => (name || '').replace(/[\[\]]/g, '').trim();
  const rawStallNames = (item.stalls || '').replace(/[\[\]]/g, '').split(',').map(x => x.trim()).filter(Boolean);

  const hasStallDetails = Array.isArray(details) && details.length > 0;
  const activeDays = [];

  // 1. Primary Source of Truth: Derive active days directly from stall_details
  if (hasStallDetails) {
    details.forEach(s => {
      (s.days || []).forEach(d => {
        if (!activeDays.includes(d)) activeDays.push(d);
      });
    });
  }

  // 2. Fallback to selected_days string ONLY if stall_details has no days specified
  if (activeDays.length === 0) {
    if (item.selected_days?.toLowerCase().includes('wed') || item.selected_days?.includes('พุธ') || (item.stalls_wed && item.stalls_wed.length > 0)) activeDays.push(3);
    if (item.selected_days?.toLowerCase().includes('fri') || item.selected_days?.includes('ศุกร์') || (item.stalls_fri && item.stalls_fri.length > 0)) activeDays.push(5);
    if (item.selected_days?.toLowerCase().includes('sat') || item.selected_days?.includes('เสาร์') || (item.stalls_sat && item.stalls_sat.length > 0)) activeDays.push(6);
    if (item.selected_days?.toLowerCase().includes('sun') || item.selected_days?.includes('อาทิตย์') || (item.stalls_sun && item.stalls_sun.length > 0)) activeDays.push(0);
  }

  if (activeDays.length === 0) {
    rawStallNames.forEach(name => {
      if (name.startsWith('ส') && !activeDays.includes(6)) activeDays.push(6);
      if (name.startsWith('อ') && !activeDays.includes(0)) activeDays.push(0);
      if (name.startsWith('พ') && !activeDays.includes(3)) activeDays.push(3);
      if (name.startsWith('ศ') && !activeDays.includes(5)) activeDays.push(5);
    });
  }
  if (activeDays.length === 0) activeDays.push(6);

  if (dayGroups[6].length === 0 && dayGroups[0].length === 0 && dayGroups[3].length === 0 && dayGroups[5].length === 0) {
    rawStallNames.forEach(stallName => {
      const sMaster = stalls.find(m => m.name === stallName);
      const daysForStall = [];
      if (stallName.startsWith('ส') || (activeDays.includes(6) && !stallName.startsWith('อ') && !stallName.startsWith('พ') && !stallName.startsWith('ศ'))) daysForStall.push(6);
      if (stallName.startsWith('อ') || (activeDays.includes(0) && !stallName.startsWith('ส') && !stallName.startsWith('พ') && !stallName.startsWith('ศ'))) daysForStall.push(0);
      if (stallName.startsWith('พ') || (activeDays.includes(3) && !stallName.startsWith('ส') && !stallName.startsWith('อ') && !stallName.startsWith('ศ'))) daysForStall.push(3);
      if (stallName.startsWith('ศ') || (activeDays.includes(5) && !stallName.startsWith('ส') && !stallName.startsWith('อ') && !stallName.startsWith('พ'))) daysForStall.push(5);
      if (daysForStall.length === 0) daysForStall.push(6);

      daysForStall.forEach(d => {
        const p = sMaster ? calculateStallDayPrice(sMaster, d, item.customer_type, isFullPackage) : 0;
        dayGroups[d].push({ name: stallName, price: p });
      });
    });
  }

  const satCount = customCounts ? customCounts.satCount : getDayOccurrences(item.start_date, 6, activeDays);
  const sunCount = customCounts ? customCounts.sunCount : getDayOccurrences(item.start_date, 0, activeDays);
  const wedCount = customCounts ? customCounts.wedCount : getDayOccurrences(item.start_date, 3, activeDays);
  const friCount = customCounts ? (customCounts.friCount || 0) : getDayOccurrences(item.start_date, 5, activeDays);

  const totalTradingDays = (satCount > 0 && (dayGroups[6].length > 0 || (!hasStallDetails && activeDays.includes(6))) ? satCount : 0) +
                           (sunCount > 0 && (dayGroups[0].length > 0 || (!hasStallDetails && activeDays.includes(0))) ? sunCount : 0) +
                           (wedCount > 0 && (dayGroups[3].length > 0 || (!hasStallDetails && activeDays.includes(3))) ? wedCount : 0) +
                           (friCount > 0 && (dayGroups[5].length > 0 || (!hasStallDetails && activeDays.includes(5))) ? friCount : 0);

  let calculatedStallTotal = 0;
  [6, 0, 3, 5].forEach(d => {
    const count = d === 6 ? satCount : d === 0 ? sunCount : d === 3 ? wedCount : friCount;
    if (count > 0 && dayGroups[d].length > 0) {
      calculatedStallTotal += dayGroups[d].reduce((sum, s) => sum + s.price, 0) * count;
    }
  });

  let fallbackPricePerDay = 0;
  if (calculatedStallTotal === 0 && totalTradingDays > 0) {
    const baseStall = parseNumber(item.stall_price) || (parseNumber(item.total_price) - (elecRate * totalTradingDays) - parseNumber(item.storage_fee || 0));
    fallbackPricePerDay = Math.round(baseStall / totalTradingDays);
  }

  let dayDetailsHtml = '';
  const isRoom = item.customer_type === 'Room';
  const txns = customCounts?.payments || (activeMonthlyTransactions?.length > 0 ? activeMonthlyTransactions : []);
  const totalElecFromPayments = isRoom ? txns.reduce((s, p) => s + parseNumber(p.elec_amt || 0), 0) : 0;
  const totalWaterFromPayments = isRoom ? txns.reduce((s, p) => s + parseNumber(p.water_amt || 0), 0) : 0;

  if (isRoom) {
    dayDetailsHtml += `
      <tr>
        <td class="bold">ค่าเช่าห้องพักรายเดือน</td>
        <td class="val" style="text-align: right;">${formatPrice(item.total_price)}</td>
      </tr>
      <tr class="calc-row">
        <td colspan="2" style="font-size: 9pt; color: #555;">ห้อง : ${cleanStall(item.stalls) || 'ห้องเช่า'} (อัตราเหมาจ่ายค่าเช่าห้อง)</td>
      </tr>
    `;
    if (totalElecFromPayments > 0) {
      dayDetailsHtml += `
        <tr>
          <td class="bold">ค่าไฟฟ้า</td>
          <td class="val" style="text-align: right;">${formatPrice(totalElecFromPayments)}</td>
        </tr>
      `;
    }
    if (totalWaterFromPayments > 0) {
      dayDetailsHtml += `
        <tr>
          <td class="bold">ค่าน้ำประปา</td>
          <td class="val" style="text-align: right;">${formatPrice(totalWaterFromPayments)}</td>
        </tr>
      `;
    }
  } else {
    if (satCount > 0 && (dayGroups[6].length > 0 || (!hasStallDetails && activeDays.includes(6)))) {
      const satStalls = dayGroups[6].length > 0 ? dayGroups[6].map(x => cleanStall(x.name)).join(', ') : cleanStall(item.stalls);
      const satStallPrice = dayGroups[6].reduce((sum, x) => sum + x.price, 0) || fallbackPricePerDay;
      const satTotal = satStallPrice * satCount;
      dayDetailsHtml += `
        <tr>
          <td class="bold">วันเสาร์ ล็อค : ${satStalls}</td>
          <td class="val" style="text-align: right;">${formatPrice(satTotal)}</td>
        </tr>
        <tr class="calc-row">
          <td>${formatPriceInt(satStallPrice)} x ${satCount} วัน</td>
          <td></td>
        </tr>
      `;
    }
    if (sunCount > 0 && (dayGroups[0].length > 0 || (!hasStallDetails && activeDays.includes(0)))) {
      const sunStalls = dayGroups[0].length > 0 ? dayGroups[0].map(x => cleanStall(x.name)).join(', ') : cleanStall(item.stalls);
      const sunStallPrice = dayGroups[0].reduce((sum, x) => sum + x.price, 0) || fallbackPricePerDay;
      const sunTotal = sunStallPrice * sunCount;
      dayDetailsHtml += `
        <tr>
          <td class="bold">วันอาทิตย์ ล็อค : ${sunStalls}</td>
          <td class="val" style="text-align: right;">${formatPrice(sunTotal)}</td>
        </tr>
        <tr class="calc-row">
          <td>${formatPriceInt(sunStallPrice)} x ${sunCount} วัน</td>
          <td></td>
        </tr>
      `;
    }
    if (wedCount > 0 && (dayGroups[3].length > 0 || (!hasStallDetails && activeDays.includes(3)))) {
      const wedStalls = dayGroups[3].length > 0 ? dayGroups[3].map(x => cleanStall(x.name)).join(', ') : cleanStall(item.stalls);
      const wedStallPrice = dayGroups[3].reduce((sum, x) => sum + x.price, 0) || fallbackPricePerDay;
      const wedTotal = wedStallPrice * wedCount;
      dayDetailsHtml += `
        <tr>
          <td class="bold">วันพุธ ล็อค : ${wedStalls}</td>
          <td class="val" style="text-align: right;">${formatPrice(wedTotal)}</td>
        </tr>
        <tr class="calc-row">
          <td>${formatPriceInt(wedStallPrice)} x ${wedCount} วัน</td>
          <td></td>
        </tr>
      `;
    }
    if (friCount > 0 && (dayGroups[5].length > 0 || (!hasStallDetails && activeDays.includes(5)))) {
      const friStalls = dayGroups[5].length > 0 ? dayGroups[5].map(x => cleanStall(x.name)).join(', ') : cleanStall(item.stalls);
      const friStallPrice = dayGroups[5].reduce((sum, x) => sum + x.price, 0);
      const friTotal = friStallPrice * friCount;
      dayDetailsHtml += `
        <tr>
          <td class="bold">วันศุกร์ ล็อค : ${friStalls}</td>
          <td class="val" style="text-align: right;">${formatPrice(friTotal)}</td>
        </tr>
        <tr class="calc-row">
          <td>${formatPriceInt(friStallPrice)} x ${friCount} วัน</td>
          <td></td>
        </tr>
      `;
    }

    if (elecRate > 0) {
      const allDays = totalTradingDays || 1;
      const totalElec = elecRate * allDays;
      dayDetailsHtml += `
        <tr>
          <td class="bold">ค่าไฟฟ้า (${item.elec_unit || 0} หน่วย)</td>
          <td class="val" style="text-align: right;">${formatPrice(totalElec)}</td>
        </tr>
        <tr class="calc-row">
          <td>${formatPriceInt(elecRate)} x ${allDays} วัน</td>
          <td></td>
        </tr>
      `;
    }

    if (parseNumber(item.storage_fee) > 0) {
      dayDetailsHtml += `
        <tr>
          <td class="bold">ค่าฝากของรายเดือน</td>
          <td class="val" style="text-align: right;">${formatPrice(item.storage_fee)}</td>
        </tr>
      `;
    }
  }

  let paymentsHtml = '';
  let totalPaidFromPayments = 0;

  if (txns.length > 0) {
    txns.forEach(p => {
      const amt = parseNumber(p.total_amount || p.amount);
      totalPaidFromPayments += amt;
      let pDateStr = '';
      if (p.dateStr) {
        pDateStr = p.dateStr;
      } else if (p.date) {
        const d = new Date(p.date);
        pDateStr = !isNaN(d.getTime()) 
          ? d.toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: 'numeric' })
          : p.date;
      } else if (p.timestamp) {
        const d = new Date(p.timestamp);
        pDateStr = !isNaN(d.getTime()) 
          ? d.toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: 'numeric' })
          : '-';
      } else {
        pDateStr = now.toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: 'numeric' });
      }
      // Filter out boilerplate generic notes such as 'ชำระเงินรายเดือนเพิ่มเติม' or 'ชำระเงินห้องเช่า'
      const cleanNote = (p.note || '')
        .replace(/ชำระเงินรายเดือนเพิ่มเติม/g, '')
        .replace(/ชำระเงินห้องเช่า/g, '')
        .trim();

      paymentsHtml += `
        <tr>
          <td>${pDateStr}</td>
          <td style="text-align: center;">${normalizePaymentMethodThai(p.method)}</td>
          <td style="text-align: right;" class="bold">${formatPrice(amt)}</td>
        </tr>
        ${cleanNote ? `
        <tr>
          <td colspan="3" style="font-size: 8pt; color: #444; padding-top: 0; padding-bottom: 0.8mm;">${cleanNote}</td>
        </tr>` : ''}
      `;
    });
  } else if (item.paid_amount > 0) {
    let paidDateStr = '';
    const dateSource = item.start_date || item.timestamp || item.created_at;
    if (dateSource) {
      const d = new Date(dateSource);
      paidDateStr = !isNaN(d.getTime())
        ? d.toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: 'numeric' })
        : dateSource;
    } else {
      paidDateStr = now.toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    totalPaidFromPayments = parseNumber(item.paid_amount);
    paymentsHtml += `
      <tr>
        <td>${paidDateStr}</td>
        <td style="text-align: center;">${normalizePaymentMethodThai(item.payment_method)}</td>
        <td style="text-align: right;" class="bold">${formatPrice(totalPaidFromPayments)}</td>
      </tr>
    `;
  }

  const baseGrandTotal = parseNumber(item.total_price);
  const grandTotal = isRoom ? (baseGrandTotal + totalElecFromPayments + totalWaterFromPayments) : baseGrandTotal;
  const percentage = grandTotal > 0 ? Math.round((totalPaidFromPayments / grandTotal) * 100) : 0;
  const remaining = grandTotal - totalPaidFromPayments;
  const txnNo = customCounts?.txnNo || item.receipt_no || `TXN-${Math.floor(1000000000000 + Math.random() * 9000000000000)}`;
  const productName = customCounts?.product || item.product || 'ของชำทั่วไป';

  return `
    <html>
      <head>
        <title>${isRoom ? 'พิมพ์ตั๋ว/ใบเสร็จ (ห้องเช่า)' : 'พิมพ์ตั๋ว/ใบเสร็จ (รายเดือน)'}</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap');
          @page { size: 80mm auto; margin: 0; }
          * { box-sizing: border-box; }
          body {
            font-family: 'Sarabun', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            width: 72mm;
            margin: 0 auto;
            padding: 2.5mm 1.5mm;
            background: #fff;
            color: #000;
            font-size: 9.5pt;
            line-height: 1.25;
          }
          .center { text-align: center; }
          .bold { font-weight: bold; }
          .logo { width: 16mm; height: 16mm; margin: 0 auto 1mm auto; display: block; object-fit: contain; }
          .divider { border-top: 1px dashed #000; margin: 1.6mm 0; }
          .title { font-size: 11pt; font-weight: 800; margin: 0.8mm 0 0.3mm 0; line-height: 1.2; }
          .subtitle { font-size: 8pt; font-weight: bold; color: #000; line-height: 1.25; margin: 0.2mm 0; }
          .doc-title { font-size: 10pt; font-weight: 800; margin-bottom: 1mm; }
          .info-table { width: 100%; border-collapse: collapse; margin: 1mm 0; }
          .info-table td { padding: 0.5mm 0; vertical-align: top; font-size: 9pt; }
          .info-table td.label { width: 34%; white-space: nowrap; color: #333; }
          .info-table td.val { text-align: right; font-weight: bold; }
          .info-table td.large-val { text-align: right; font-size: 10pt; font-weight: 800; }
          .price-table { width: 100%; border-collapse: collapse; margin: 1mm 0; }
          .price-table td { padding: 0.5mm 0; font-size: 9pt; }
          .price-table td.val { text-align: right; font-weight: bold; }
          .calc-row td { font-size: 8pt; color: #333; padding-top: 0 !important; padding-bottom: 0.8mm !important; }
          .payment-table { width: 100%; border-collapse: collapse; margin: 1mm 0; }
          .payment-table th { border-bottom: 1px dashed #000; padding: 0.8mm 0; font-size: 8.5pt; font-weight: bold; }
          .payment-table td { padding: 0.7mm 0; font-size: 8.5pt; }
          .total-table { width: 100%; border-collapse: collapse; margin: 1mm 0; }
          .total-table td { padding: 0.6mm 0; }
          .total-table td.label { text-align: right; font-size: 9pt; font-weight: bold; padding-right: 2mm; }
          .total-table td.val { text-align: right; font-size: 9.5pt; font-weight: bold; }
          .grand-total-row td { padding-top: 0.8mm; }
          .grand-total-row td.label { font-size: 9.5pt; font-weight: 800; }
          .grand-total-row td.val { font-size: 10.5pt; font-weight: 800; }
          .remaining-row td { border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding-top: 1.2mm !important; padding-bottom: 1.2mm !important; }
          .remaining-row td.label { text-align: right; font-size: 9.5pt; font-weight: 800; padding-right: 2mm; }
          .remaining-row td.val { text-align: right; font-size: 10.5pt; font-weight: 800; }
          .footer { margin-top: 2.5mm; font-size: 8.5pt; text-align: center; line-height: 1.35; }
        </style>
      </head>
      <body>
        <div class="center">
          <img class="logo" src="/logo.png" alt="Logo" />
          <div class="title">ตลาดนัดลาดสวายวินเทจ</div>
          <div class="subtitle">เลขที่ 52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
          <div class="subtitle">โทร: 0-92-869-7774 , 0-92-869-7775</div>
        </div>
        <div class="divider"></div>
        <div class="center bold doc-title">${isRoom ? 'ตั๋ว/ใบเสร็จ (ห้องเช่า)' : 'ตั๋ว/ใบเสร็จ (รายเดือน)'}</div>
        <table class="info-table">
          <tr><td class="label">เลขที่ :</td><td style="text-align: right; font-family: monospace; font-size: 8.5pt;">${txnNo}</td></tr>
          <tr><td class="label">วันที่ทำรายการ :</td><td style="text-align: right;">${formattedTransaction}</td></tr>
          <tr><td class="label">รหัสพนักงาน :</td><td style="text-align: right; font-family: monospace; font-size: 8.5pt;">${empCode}</td></tr>
          <tr><td class="label">ประจำเดือน :</td><td class="large-val">${invoiceMonth}</td></tr>
          <tr><td class="label">ผู้จอง :</td><td class="large-val">${item.booker_name}</td></tr>
          <tr><td class="label">${isRoom ? 'ประเภท :' : 'สินค้า :'}</td><td class="large-val">${isRoom ? 'ห้องเช่า/ห้องพัก' : productName}</td></tr>
        </table>
        <div class="divider"></div>
        <table class="price-table">${dayDetailsHtml}</table>
        <div class="divider"></div>
        <table class="payment-table">
          <thead>
            <tr>
              <th style="text-align: left; width: 35%;">วันชำระ</th>
              <th style="text-align: center; width: 30%;">ช่องทางชำระ</th>
              <th style="text-align: right; width: 35%;">จำนวนเงิน</th>
            </tr>
          </thead>
          <tbody>${paymentsHtml}</tbody>
        </table>
        ${(item.move_out_note || item.move_out_date || (item.note || '').includes('[ย้ายออก:')) ? `
        <div style="font-size: 8.5pt; border: 1px dashed #333; padding: 1.5mm 2mm; margin: 1.5mm 0; border-radius: 2px; background: #fffbeb;">
          <span class="bold">แจ้งย้ายออก:</span> ${item.move_out_note || (item.note || '').match(/\[ย้ายออก:\s*(.*?)\]/)?.[1] || `ขายวันสุดท้าย ${item.move_out_date}`}
        </div>
        ` : ''}
        <div class="divider"></div>
        <table class="total-table">
          <tr class="grand-total-row"><td class="label">รวมเป็นเงินทั้งสิ้น :</td><td class="val">${formatPrice(grandTotal)}</td></tr>
          <tr><td class="label" style="border-top: 1px dashed #000; padding-top: 0.8mm;">ชำระแล้วรวมทั้งสิ้น :</td><td class="val" style="border-top: 1px dashed #000; padding-top: 0.8mm;">${formatPrice(totalPaidFromPayments)}</td></tr>
          <tr><td class="label">คิดเป็นเปอร์เซ็นต์ :</td><td class="val">${percentage}%</td></tr>
          <tr class="remaining-row"><td class="label">ค้างชำระ/คงเหลือ :</td><td class="val">${formatPrice(remaining)}</td></tr>
        </table>
        <div class="divider"></div>
        <div class="footer">
          <div class="bold">สอบถามค่าล็อค ส่งสลิป ได้ที่</div>
          <div class="bold" style="margin-top: 0.6mm; font-size: 9.5pt;">@ladsawaivintage</div>
          <div style="font-size: 7.5pt; color: #555; margin-top: 2mm;">Power by PJMJK</div>
        </div>
        <script>
          window.onload = function() {
            window.print();
            setTimeout(function() { window.close(); }, 500);
          };
        </script>
      </body>
    </html>
  `;
}

/**
 * Opens a print window and renders the thermal receipt HTML.
 */
export function printReceiptInWindow(htmlContent) {
  if (typeof window === 'undefined') return;
  const printWindow = window.open('', '_blank', 'width=600,height=800');
  if (!printWindow) {
    alert('กรุณาอนุญาตให้ป๊อปอัปทำงานเพื่อสั่งพิมพ์ใบเสร็จ');
    return;
  }
  printWindow.document.write(htmlContent);
  printWindow.document.close();
}
