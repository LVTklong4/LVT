import { BANK_ACCOUNTS } from '@/config/bankConfig';
import { DEFAULT_ROOM_WATER_RATE, DEFAULT_ROOM_ELEC_RATE } from '@/config/roomRatesConfig';
import { formatThaiDate } from './roomContractExpiryService.js';

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtMoney(n) {
  return Number(n || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function formatShortThaiMonth(billingMonth) {
  if (!billingMonth || !String(billingMonth).includes('-')) return billingMonth || '-';
  const [yStr, mStr] = String(billingMonth).split('-');
  const shortMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const mIdx = parseInt(mStr, 10) - 1;
  const thaiYr = (parseInt(yStr, 10) + 543) % 100;
  return `${shortMonths[mIdx] || mStr} ${String(thaiYr).padStart(2, '0')}`;
}

function formatFullThaiMonth(billingMonth) {
  if (!billingMonth || !String(billingMonth).includes('-')) return billingMonth || '-';
  const [yStr, mStr] = String(billingMonth).split('-');
  const fullMonths = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ];
  const mIdx = parseInt(mStr, 10) - 1;
  const thaiYr = parseInt(yStr, 10) + 543;
  return `${fullMonths[mIdx] || mStr} ${thaiYr}`;
}

function getOrigin() {
  return typeof window !== 'undefined' ? window.location.origin : '';
}

/**
 * Shared high-density pure-black (#000000) 80mm thermal receipt wrapper.
 * Waits for BOTH Google Font (Sarabun ExtraBold) and all images before triggering print.
 */
function buildThermalDocument({ title, badgeText, bodyHtml }) {
  const logoUrl = `${getOrigin()}/logo.png`;
  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${esc(title)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@700;800&display=swap');
    @page {
      size: 80mm auto;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      color: #000000 !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff !important;
    }
    body {
      font-family: 'Sarabun', 'Tahoma', sans-serif;
      width: 72mm;
      margin: 0 auto;
      padding: 3.5mm 2mm;
      font-size: 10.5pt;
      line-height: 1.42;
      font-weight: 800 !important;
      -webkit-font-smoothing: none;
      text-shadow: 0.25px 0 0 #000, -0.25px 0 0 #000;
    }
    body, body * {
      font-weight: 800 !important;
      color: #000000 !important;
    }
    .center { text-align: center; }
    .right { text-align: right; white-space: nowrap; }
    .logo {
      width: 17mm;
      height: 17mm;
      object-fit: contain;
      display: block;
      margin: 0 auto 1.5mm auto;
      filter: grayscale(100%) contrast(1.8) brightness(0.9);
    }
    .shop-name { font-size: 13pt; margin: 0; }
    .shop-sub { font-size: 8.8pt; line-height: 1.35; }
    .badge {
      display: inline-block;
      margin: 2mm 0 0.5mm 0;
      padding: 1mm 3.5mm;
      border: 2px solid #000000;
      border-radius: 3px;
      font-size: 10.5pt;
    }
    .divider { border-top: 1.6px dashed #000000; margin: 2.5mm 0; }
    .solid-divider { border-top: 2px solid #000000; margin: 2.5mm 0; }
    table { width: 100%; border-collapse: collapse; }
    td, th { padding: 1.8px 0; vertical-align: top; font-size: 9.8pt; }
    .total-row td { font-size: 12pt; padding-top: 2px; }
    .sub-note { font-size: 8.8pt; }
    .qr-img {
      width: 54mm;
      max-width: 100%;
      height: auto;
      display: block;
      margin: 2.5mm auto 1.5mm auto;
      filter: contrast(1.35);
    }
    .promptpay-tag {
      display: inline-block;
      border: 1.8px solid #000000;
      padding: 0.5mm 3mm;
      border-radius: 3px;
      font-size: 9.5pt;
      margin-bottom: 1.5mm;
    }
  </style>
</head>
<body>
  <div class="center">
    <img src="${esc(logoUrl)}" alt="โลโก้" class="logo" />
    <div class="shop-name">ตลาดนัดลาดสวายวินเทจ</div>
    <div class="shop-sub">52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
    <div class="shop-sub">โทร. 092-869-7774</div>
    <div class="badge">${esc(badgeText)}</div>
  </div>
  ${bodyHtml}
  <script>
    (function () {
      var printed = false;
      function triggerPrint() {
        if (printed) return;
        printed = true;
        window.focus();
        window.print();
      }
      var imgs = Array.prototype.slice.call(document.images || []);
      var imgPromises = imgs.map(function (img) {
        if (img.complete) return Promise.resolve();
        return new Promise(function (resolve) {
          img.onload = resolve;
          img.onerror = resolve;
        });
      });
      var fontPromise = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
      Promise.all([fontPromise].concat(imgPromises)).then(function () {
        setTimeout(triggerPrint, 250);
      });
      setTimeout(triggerPrint, 2500);
    })();
  </script>
</body>
</html>`;
}

function openAndPrintThermal(html) {
  if (typeof window === 'undefined') return false;
  const w = window.open('', '_blank', 'width=420,height=720');
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  return true;
}

/**
 * 1. Monthly Rent & Utilities Receipt (80mm) — used by RoomBillingManagerModal
 */
export function printRoomMonthlyReceipt80mm({ invoice, room, contract, txns = [], reading = null }) {
  const total = Number(invoice?.total_amount || 0);
  const paid = Number(invoice?.paid_amount || 0);
  const remaining = Math.max(0, total - paid);
  const pct = total > 0 ? Math.round((paid / total) * 100) : 0;
  const wRate = Number(reading?.water_rate ?? contract?.water_rate ?? room?.water_rate ?? DEFAULT_ROOM_WATER_RATE);
  const eRate = Number(reading?.elec_rate ?? contract?.elec_rate ?? room?.elec_rate ?? DEFAULT_ROOM_ELEC_RATE);
  const wAmt = Number(invoice?.water_amount || 0);
  const eAmt = Number(invoice?.elec_amount || 0);
  const wUnits = reading?.used_water != null ? Number(reading.used_water) : (wRate > 0 ? Math.round((wAmt / wRate) * 10) / 10 : 0);
  const eUnits = reading?.used_elec != null ? Number(reading.used_elec) : (eRate > 0 ? Math.round((eAmt / eRate) * 10) / 10 : 0);

  const txnRowsHtml = txns.length > 0
    ? `<div class="divider"></div>
       <table>
         <tr>
           <td>วันชำระ</td>
           <td class="center">ช่องทาง</td>
           <td class="right">จำนวนเงิน</td>
         </tr>
         ${txns.map((t) => `
           <tr>
             <td>${esc(String(t.created_at || t.payment_date || '').slice(0, 10))}</td>
             <td class="center">${t.payment_method === 'cash' ? 'เงินสด' : 'โอน SCB'}</td>
             <td class="right">${fmtMoney(t.amount)}</td>
           </tr>
         `).join('')}
       </table>`
    : '';

  const bodyHtml = `
    <div class="divider"></div>
    <table>
      <tr><td>เลขที่:</td><td class="right">${esc(invoice?.invoice_no || '-')}</td></tr>
      <tr><td>ประจำเดือน:</td><td class="right">${esc(formatShortThaiMonth(invoice?.billing_month))}</td></tr>
      <tr><td>ห้องเช่า:</td><td class="right">${esc(room?.room_no || '-')}</td></tr>
      <tr><td>ผู้เช่า:</td><td class="right">${esc(contract?.tenant_name || '-')}</td></tr>
    </table>
    <div class="divider"></div>
    <table>
      <tr><td>ค่าเช่าห้องรายเดือน</td><td class="right">${fmtMoney(invoice?.rent_amount)}</td></tr>
      <tr><td>ค่าน้ำ (${wUnits} หน่วย × ${wRate} บ.)</td><td class="right">${fmtMoney(wAmt)}</td></tr>
      <tr><td>ค่าไฟ (${eUnits} หน่วย × ${eRate} บ.)</td><td class="right">${fmtMoney(eAmt)}</td></tr>
      ${Number(invoice?.common_fee || 0) > 0 ? `<tr><td>ค่าส่วนกลาง/บริการ</td><td class="right">${fmtMoney(invoice.common_fee)}</td></tr>` : ''}
      ${Number(invoice?.other_fees || 0) > 0 ? `<tr><td>ค่าใช้จ่ายอื่นๆ</td><td class="right">${fmtMoney(invoice.other_fees)}</td></tr>` : ''}
      ${Number(invoice?.discount || 0) > 0 ? `<tr><td>ส่วนลดพิเศษ</td><td class="right">-${fmtMoney(invoice.discount)}</td></tr>` : ''}
    </table>
    ${txnRowsHtml}
    <div class="solid-divider"></div>
    <table>
      <tr class="total-row"><td>ยอดรวมทั้งสิ้น</td><td class="right">${fmtMoney(total)} บ.</td></tr>
      <tr><td>ชำระแล้วรวม (${pct}%)</td><td class="right">${fmtMoney(paid)} บ.</td></tr>
      <tr><td>คงเหลือ/ค้างชำระ</td><td class="right">${fmtMoney(remaining)} บ.</td></tr>
    </table>
    <div class="divider"></div>
    <div class="center sub-note">ขอบคุณที่ใช้บริการ ตลาดนัดลาดสวายวินเทจ</div>
  `;

  return openAndPrintThermal(
    buildThermalDocument({
      title: `ใบเสร็จรับเงินค่าเช่าห้อง ${room?.room_no || ''}`,
      badgeText: remaining <= 0 && total > 0 ? 'ใบเสร็จรับเงิน (ชำระครบแล้ว)' : 'ตั๋ว/ใบเสร็จรับเงิน (ห้องเช่า)',
      bodyHtml
    })
  );
}

/**
 * 2. Monthly Invoice / Paid Receipt with SCB QR (80mm) — used by RoomInvoiceModal
 */
export function printRoomInvoice80mm({ invoice, room, contract, reading = null, isPaid = false }) {
  const monthDisplay = formatFullThaiMonth(invoice?.billing_month);
  const qrUrl = `${getOrigin()}/scb-qr.jpg`;
  const wRate = Number(reading?.water_rate ?? contract?.water_rate ?? room?.water_rate ?? DEFAULT_ROOM_WATER_RATE);
  const eRate = Number(reading?.elec_rate ?? contract?.elec_rate ?? room?.elec_rate ?? DEFAULT_ROOM_ELEC_RATE);
  const wUnits = reading?.used_water != null ? Number(reading.used_water) : (wRate > 0 ? Math.round((Number(invoice?.water_amount || 0) / wRate) * 10) / 10 : 0);
  const eUnits = reading?.used_elec != null ? Number(reading.used_elec) : (eRate > 0 ? Math.round((Number(invoice?.elec_amount || 0) / eRate) * 10) / 10 : 0);

  const paymentBlock = !isPaid
    ? `<div class="center">
         <div>ชำระเงินผ่านบัญชี SCB (เฉพาะห้องเช่า)</div>
         <div class="sub-note">${esc(BANK_ACCOUNTS.ROOM.accountName)}</div>
         <div style="font-size:12pt;">${esc(BANK_ACCOUNTS.ROOM.accountNumber || '429-233518-4')}</div>
         <img src="${esc(qrUrl)}" alt="SCB QR" class="qr-img" />
         <div class="promptpay-tag">PromptPay พร้อมเพย์</div>
         <div class="sub-note">* กรุณาส่งสลิปหลังชำระเงินทุกครั้ง</div>
         <div class="sub-note" style="margin-top:1.5mm; font-weight:700;">ขอบคุณที่ใช้บริการ ตลาดนัดลาดสวายวินเทจ</div>
       </div>`
    : `<div class="center">
         <div>ชำระเงินเรียบร้อยแล้ว</div>
         <div class="sub-note">ขอบคุณที่ใช้บริการ ตลาดนัดลาดสวายวินเทจ</div>
       </div>`;

  const bodyHtml = `
    <div class="divider"></div>
    <table>
      <tr><td>เลขที่:</td><td class="right">${esc(invoice?.invoice_no || '-')}</td></tr>
      <tr><td>ประจำเดือน:</td><td class="right">${esc(monthDisplay)}</td></tr>
      <tr><td>ห้องเช่า:</td><td class="right">${esc(room?.room_no || '-')}</td></tr>
      <tr><td>ผู้เช่า:</td><td class="right">${esc(contract?.tenant_name || '-')}</td></tr>
      ${invoice?.due_date ? `<tr><td>กำหนดชำระ:</td><td class="right">${esc(formatThaiDate(invoice.due_date))}</td></tr>` : ''}
    </table>
    <div class="divider"></div>
    <table>
      <tr><td>ค่าเช่าห้องรายเดือน</td><td class="right">${fmtMoney(invoice?.rent_amount)}</td></tr>
      <tr>
        <td>ค่าน้ำประปา (${wUnits} หน่วย)${reading ? `<div class="sub-note">(${reading.prev_water} → ${reading.curr_water})</div>` : ''}</td>
        <td class="right">${fmtMoney(invoice?.water_amount)}</td>
      </tr>
      <tr>
        <td>ค่าไฟฟ้า (${eUnits} หน่วย)${reading ? `<div class="sub-note">(${reading.prev_elec} → ${reading.curr_elec})</div>` : ''}</td>
        <td class="right">${fmtMoney(invoice?.elec_amount)}</td>
      </tr>
      ${Number(invoice?.common_fee || 0) > 0 ? `<tr><td>ค่าส่วนกลาง/บริการ</td><td class="right">${fmtMoney(invoice.common_fee)}</td></tr>` : ''}
      ${Number(invoice?.other_fees || 0) > 0 ? `<tr><td>ค่าใช้จ่ายอื่นๆ</td><td class="right">${fmtMoney(invoice.other_fees)}</td></tr>` : ''}
      ${Number(invoice?.discount || 0) > 0 ? `<tr><td>ส่วนลดพิเศษ</td><td class="right">-${fmtMoney(invoice.discount)}</td></tr>` : ''}
    </table>
    <div class="solid-divider"></div>
    <table>
      <tr class="total-row">
        <td>ยอดรวมสุทธิ</td>
        <td class="right">${fmtMoney(invoice?.total_amount)} บ.</td>
      </tr>
    </table>
    ${invoice?.note ? `<div class="sub-note" style="margin-top:2mm;">หมายเหตุ: ${esc(invoice.note)}</div>` : ''}
    <div class="divider"></div>
    ${paymentBlock}
  `;

  return openAndPrintThermal(
    buildThermalDocument({
      title: `${isPaid ? 'ใบเสร็จรับเงิน' : 'ใบแจ้งหนี้'} - ห้อง ${room?.room_no || ''}`,
      badgeText: isPaid ? 'ใบเสร็จรับเงิน (ชำระแล้ว)' : 'ใบแจ้งหนี้ค่าเช่าห้อง',
      bodyHtml
    })
  );
}

/**
 * 3. Move-In Security Deposit Receipt (80mm) — used by RoomMoveInReceiptModal
 */
export function printRoomDepositReceipt80mm({
  room,
  contract,
  savedPayment,
  contractDeposit,
  damageDeposit,
  bookingDeduction = 0,
  netAmount,
  dateStr,
  methodStr
}) {
  const bodyHtml = `
    <div class="divider"></div>
    <table>
      <tr><td>เลขที่สัญญา:</td><td class="right">${esc(contract?.contract_no || '-')}</td></tr>
      <tr><td>วันที่รับเงิน:</td><td class="right">${esc(dateStr)}</td></tr>
      <tr><td>ห้องเช่า:</td><td class="right">${esc(room?.room_no || '-')}</td></tr>
      <tr><td>ผู้เช่า:</td><td class="right">${esc(contract?.tenant_name || '-')}</td></tr>
    </table>
    <div class="divider"></div>
    <table>
      <tr><td>1. เงินประกันสัญญา</td><td class="right">${fmtMoney(contractDeposit)}</td></tr>
      <tr><td>2. เงินประกันความเสียหาย</td><td class="right">${fmtMoney(damageDeposit)}</td></tr>
      ${Number(bookingDeduction || 0) > 0 ? `<tr><td>หัก เงินมัดจำจองห้องเดิม</td><td class="right">-${fmtMoney(bookingDeduction)}</td></tr>` : ''}
    </table>
    <div class="solid-divider"></div>
    <table>
      <tr class="total-row">
        <td>ยอดรับชำระสุทธิ</td>
        <td class="right">${fmtMoney(netAmount)} บ.</td>
      </tr>
    </table>
    <div class="divider"></div>
    <table>
      <tr><td>ช่องทางรับชำระ:</td><td class="right">${esc(methodStr)}</td></tr>
      ${savedPayment?.recorded_by ? `<tr><td>ผู้รับเงิน:</td><td class="right">${esc(savedPayment.recorded_by)}</td></tr>` : ''}
    </table>
    ${savedPayment?.note ? `<div class="sub-note" style="margin-top:2mm;">หมายเหตุ: ${esc(savedPayment.note)}</div>` : ''}
    <div class="divider"></div>
    <div class="center sub-note">
      <div>* เฉพาะเงินประกันตามสัญญา (ไม่รวมค่าเช่ารายเดือน)</div>
      <div>กรุณาเก็บใบเสร็จไว้เป็นหลักฐานวันคืนเงินประกัน</div>
      <div style="margin-top:1.5mm; font-weight:700;">ขอบคุณที่ใช้บริการ ตลาดนัดลาดสวายวินเทจ</div>
    </div>
  `;

  return openAndPrintThermal(
    buildThermalDocument({
      title: `ใบเสร็จรับเงินประกัน - ห้อง ${room?.room_no || ''}`,
      badgeText: 'ใบเสร็จรับเงินประกันห้องเช่า',
      bodyHtml
    })
  );
}

/**
 * 4. Pre-Contract Room Reservation Deposit Receipt (80mm) — used by RoomReservationModal
 */
export function printRoomReservationReceipt80mm({ reservation }) {
  if (!reservation) return false;
  const methodLabel = reservation.payment_method === 'cash' ? 'เงินสด' : 'โอนจ่าย SCB';
  const bodyHtml = `
    <div class="divider"></div>
    <table>
      <tr><td>วันที่จอง:</td><td class="right">${esc(formatThaiDate(reservation.booking_date))}</td></tr>
      <tr><td>ห้องเช่า:</td><td class="right">${esc(reservation.room_no)}</td></tr>
      <tr><td>ผู้จอง:</td><td class="right">${esc(reservation.customer_name)}</td></tr>
      <tr><td>เบอร์โทร:</td><td class="right">${esc(reservation.phone)}</td></tr>
      ${reservation.expected_move_in_date ? `<tr><td>กำหนดเข้าอยู่:</td><td class="right">${esc(formatThaiDate(reservation.expected_move_in_date))}</td></tr>` : ''}
    </table>
    <div class="solid-divider"></div>
    <table>
      <tr class="total-row">
        <td>เงินมัดจำจองห้อง</td>
        <td class="right">${fmtMoney(reservation.deposit_amount)} บ.</td>
      </tr>
    </table>
    <div class="divider"></div>
    <table>
      <tr><td>ช่องทางรับชำระ:</td><td class="right">${esc(methodLabel)}</td></tr>
    </table>
    ${reservation.note ? `<div class="sub-note" style="margin-top:2mm;">หมายเหตุ: ${esc(reservation.note)}</div>` : ''}
    <div class="divider"></div>
    <div class="center sub-note">
      <div>กรุณานำใบรับเงินมาแสดงในวันทำสัญญาเช่า</div>
      <div style="margin-top:1.5mm; font-weight:700;">ขอบคุณที่ใช้บริการ ตลาดนัดลาดสวายวินเทจ</div>
    </div>
  `;

  return openAndPrintThermal(
    buildThermalDocument({
      title: `ใบรับเงินมัดจำจองห้อง ${reservation.room_no || ''}`,
      badgeText: 'ใบรับเงินมัดจำจองห้องเช่า',
      bodyHtml
    })
  );
}
