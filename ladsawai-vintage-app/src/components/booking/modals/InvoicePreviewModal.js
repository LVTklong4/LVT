'use client';

import React, { useState, useRef, useMemo } from 'react';
import { useMonthlyBooking } from '@/context/MonthlyBookingContext';
import { X, Info, Printer, Copy, Check, Share2, Loader2 } from 'lucide-react';
import { copyReceiptImage, shareReceiptImage } from '@/utils/receiptImageHelper';
import { calculateStallDayPrice, checkIsFullPackage } from '@/services/monthly/monthlyPricingService';
import { calculateInvoiceMinimumDue } from '@/services/monthly/invoiceMinimumDueService';

export default function InvoicePreviewModal() {
  const {
    cleanStallName,
    formatBookingMonth,
    getDayOccurrences,
    invoicePreviewItem,
    monthlyList,
    parseNumber,
    product,
    setInvoicePreviewItem,
    stalls,
    showAlert
  } = useMonthlyBooking();

  const invoiceRef = useRef(null);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  const minDueInfo = useMemo(() => {
    if (!invoicePreviewItem) return null;
    return calculateInvoiceMinimumDue({
      item: invoicePreviewItem,
      monthlyList,
      stalls,
      referenceDate: new Date()
    });
  }, [invoicePreviewItem, monthlyList, stalls]);

  if (!invoicePreviewItem) return null;

  const getMoveOutDateStr = (item) => {
    if (!item) return '';
    if (item.move_out_date) return String(item.move_out_date).split('T')[0];
    const m = String(item.note || '').match(/\[MOVE_OUT:(\d{4}-\d{2}-\d{2})\]/);
    return m ? m[1] : '';
  };

  const formatInvoicePeriodRange = (item) => {
    if (!item?.start_date) return formatBookingMonth(item?.booking_month);
    const parts = String(item.start_date).split('T')[0].split('-');
    if (parts.length !== 3) return formatBookingMonth(item?.booking_month);
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const sd = parseInt(parts[2], 10);
    if (isNaN(y) || isNaN(m) || isNaN(sd)) return formatBookingMonth(item?.booking_month);
    let ld = new Date(y, m + 1, 0).getDate();
    const moveOutStr = getMoveOutDateStr(item);
    if (moveOutStr) {
      const mp = moveOutStr.split('-');
      if (mp.length === 3 && parseInt(mp[0], 10) === y && parseInt(mp[1], 10) - 1 === m) {
        ld = Math.min(ld, parseInt(mp[2], 10));
      }
    }
    const thaiMonths = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    const shortYear = String((y + 543) % 100).padStart(2, '0');
    return `${sd} - ${ld} ${thaiMonths[m]} ${shortYear}`;
  };

  const countDayOccurrencesWithMoveOut = (startDateStr, dNum, item) => {
    const moveOutStr = getMoveOutDateStr(item);
    if (!moveOutStr || !startDateStr) {
      return getDayOccurrences(startDateStr, dNum, [dNum]);
    }
    const startDt = new Date(`${String(startDateStr).split('T')[0]}T00:00:00`);
    const endDt = new Date(`${moveOutStr}T00:00:00`);
    if (isNaN(startDt.getTime()) || isNaN(endDt.getTime())) {
      return getDayOccurrences(startDateStr, dNum, [dNum]);
    }
    let cnt = 0;
    for (let cur = new Date(startDt); cur <= endDt; cur.setDate(cur.getDate() + 1)) {
      if (cur.getDay() === dNum) cnt++;
    }
    return cnt;
  };

  const handlePrintInvoice = () => {
    let details = [];
    try {
      details = JSON.parse(invoicePreviewItem.stall_details || '[]');
    } catch (e) {}

    const isFullPackage = checkIsFullPackage(invoicePreviewItem);
    const dayNames = { 3: 'วันพุธ', 5: 'วันศุกร์', 6: 'วันเสาร์', 0: 'วันอาทิตย์' };

    const dayGroups = { 3: [], 5: [], 6: [], 0: [] };

    details.forEach((stallDetail) => {
      const stallName = stallDetail.name;
      const sMaster = stalls.find(s => s.name === stallName || cleanStallName(s.name) === cleanStallName(stallName));
      if (!sMaster) return;

      const stallDays = Array.isArray(stallDetail.days) ? stallDetail.days : [];
      [3, 5, 6, 0].forEach((dNum) => {
        if (stallDays.includes(dNum)) {
          const price = calculateStallDayPrice(sMaster, dNum, invoicePreviewItem.customer_type, isFullPackage);
          dayGroups[dNum].push({
            name: stallName,
            price: price
          });
        }
      });
    });

    let itemsHtml = '';
    let totalNadsCount = 0;

    [3, 5, 6, 0].forEach((dNum) => {
      const group = dayGroups[dNum];
      if (group.length > 0) {
        const count = countDayOccurrencesWithMoveOut(invoicePreviewItem.start_date, dNum, invoicePreviewItem);
        if (count > 0) {
          totalNadsCount += count;
          const totalStallPrice = group.reduce((sum, item) => sum + item.price, 0);
          const subTotal = totalStallPrice * count;
          const stallNamesStr = group.map(item => cleanStallName(item.name)).join(', ');
          const isFriFree = dNum === 5 && totalStallPrice === 0;

          itemsHtml += `
            <tr>
              <td class="bold">${dayNames[dNum]} ล็อค : ${stallNamesStr}</td>
              <td class="val">${subTotal.toLocaleString(undefined, {minimumFractionDigits: 2})} บ.</td>
            </tr>
            <tr class="calc-row">
              <td>${count} วัน x ${totalStallPrice.toLocaleString()}.-${isFriFree ? ' (ฟรีค่าล็อค)' : ''}</td>
              <td></td>
            </tr>
          `;
        }
      }
    });

    // Electricity fee row (separate)
    const elecUnits = parseNumber(invoicePreviewItem.elec_unit || 0);
    if (elecUnits > 0 && totalNadsCount > 0) {
      const totalElecPrice = totalNadsCount * elecUnits * 10;
      itemsHtml += `
        <tr>
          <td class="bold">⚡ ค่าไฟ: ${totalNadsCount} วัน x (${elecUnits} หน่วย x 10บ.)</td>
          <td class="val">${totalElecPrice.toLocaleString(undefined, {minimumFractionDigits: 2})} บ.</td>
        </tr>
      `;
    }

    if (parseNumber(invoicePreviewItem.storage_fee) > 0) {
      itemsHtml += `
        <tr>
          <td class="bold">📦 ค่าฝากของ</td>
          <td class="val">${parseNumber(invoicePreviewItem.storage_fee).toLocaleString(undefined, {minimumFractionDigits: 2})} บ.</td>
        </tr>
      `;
    }

    if (!itemsHtml) {
      const rawStalls = cleanStallName(invoicePreviewItem.stalls || '-');
      itemsHtml += `
        <tr>
          <td class="bold">ค่าบริการเช่าพื้นที่ / ล็อค : ${rawStalls}</td>
          <td class="val">${parseNumber(invoicePreviewItem.total_price).toLocaleString(undefined, {minimumFractionDigits: 2})} บ.</td>
        </tr>
      `;
    }

    const grandTotal = parseNumber(invoicePreviewItem.total_price);
    const paidAmount = parseNumber(invoicePreviewItem.paid_amount || 0);
    const remaining = Math.max(0, grandTotal - paidAmount);
    const now = new Date();
    const printMinDue = calculateInvoiceMinimumDue({
      item: invoicePreviewItem,
      monthlyList,
      stalls,
      referenceDate: now
    });
    const minDueHtml = printMinDue ? `
      <div class="min-due-box">
        <div class="min-due-header">
          <span>ยอดขั้นต่ำ ณ ${printMinDue.dateLabel}</span>
        </div>
        <div class="min-due-badge">${printMinDue.badge}</div>
        ${printMinDue.allFulfilled ? `
          <div class="min-due-ok">✓ ชำระครบตามเงื่อนไขวันนี้แล้ว</div>
        ` : `
          <table class="min-due-table">
            ${printMinDue.lines.map(line => `
              <tr>
                <td class="md-label">
                  <div>${line.label}</div>
                  ${line.subtext ? `<div class="md-sub">${line.subtext}</div>` : ''}
                </td>
                <td class="md-val">${line.isFulfilled ? 'ครบแล้ว' : `${line.amountDue.toLocaleString(undefined, { minimumFractionDigits: 2 })} บ.`}</td>
              </tr>
            `).join('')}
            <tr class="md-total-row">
              <td>รวมขั้นต่ำต้องชำระวันนี้:</td>
              <td class="md-val">${printMinDue.totalMinDueToday.toLocaleString(undefined, { minimumFractionDigits: 2 })} บ.</td>
            </tr>
          </table>
        `}
        ${printMinDue.footerNote ? `<div class="min-due-note">* ${printMinDue.footerNote}</div>` : ''}
      </div>
    ` : '';
    const formattedTransaction = now.toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }) + ' ' + now.toLocaleTimeString('th-TH', { hour12: false });

    const invoiceMonth = formatBookingMonth(invoicePreviewItem.booking_month);

    const printWindow = window.open('', '_blank', 'width=600,height=800');
    if (!printWindow) {
      alert('กรุณาอนุญาตให้ป๊อปอัปทำงานเพื่อสั่งพิมพ์ใบแจ้งหนี้');
      return;
    }

    const htmlContent = `
      <html>
        <head>
          <title>พิมพ์ใบแจ้งหนี้ (รายเดือน)</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@400;700;800&display=swap');
            @page {
              size: 80mm auto;
              margin: 0;
            }
            body {
              font-family: 'Sarabun', sans-serif;
              width: 72mm;
              margin: 0 auto;
              padding: 4mm 2mm;
              background: #fff;
              color: #000;
              font-size: 11pt;
              line-height: 1.4;
            }
            .center {
              text-align: center;
            }
            .bold {
              font-weight: bold;
            }
            .logo {
              width: 25mm;
              height: auto;
              margin: 0 auto 2mm auto;
              display: block;
            }
            .divider {
              border-top: 1.5px dashed #000;
              margin: 3mm 0;
            }
            .title {
              font-size: 13pt;
              font-weight: 800;
              margin: 2mm 0 1mm 0;
            }
            .subtitle {
              font-size: 10pt;
              font-weight: bold;
              color: #000;
            }
            .info-table {
              width: 100%;
              border-collapse: collapse;
              margin: 2mm 0;
            }
            .info-table td {
              padding: 1.2mm 0;
              vertical-align: top;
              font-size: 10.5pt;
            }
            .info-table td.label {
              width: 32%;
              white-space: nowrap;
            }
            .info-table td.val {
              text-align: right;
              font-weight: bold;
            }
            .price-table {
              width: 100%;
              border-collapse: collapse;
              margin: 2mm 0;
            }
            .price-table td {
              padding: 1.2mm 0;
              font-size: 10.5pt;
            }
            .price-table td.val {
              text-align: right;
              font-weight: bold;
            }
            .calc-row td {
              font-size: 9.5pt;
              color: #333;
              padding-top: 0 !important;
              padding-bottom: 2mm !important;
            }
            .total-row td {
              font-size: 11.5pt;
              font-weight: bold;
              padding-top: 2mm;
            }
            .total-row td.val {
              font-size: 12.5pt;
              font-weight: 800;
            }
            .min-due-box {
              border: 1.5px dashed #000;
              padding: 2.5mm;
              border-radius: 1.5mm;
              margin-top: 3mm;
              font-size: 9.5pt;
              line-height: 1.35;
            }
            .min-due-header {
              font-size: 10pt;
              font-weight: 800;
              color: #000;
            }
            .min-due-badge {
              font-size: 8.5pt;
              font-weight: 700;
              color: #000;
              margin-bottom: 1.5mm;
            }
            .min-due-table {
              width: 100%;
              border-collapse: collapse;
            }
            .min-due-table td {
              padding: 1mm 0;
              vertical-align: top;
              font-size: 9.5pt;
            }
            .min-due-table td.md-val {
              text-align: right;
              font-weight: 800;
              white-space: nowrap;
              padding-left: 2mm;
            }
            .md-sub {
              font-size: 8pt;
              color: #222;
            }
            .md-total-row td {
              border-top: 1px dashed #000;
              padding-top: 1.5mm;
              font-size: 10.5pt;
              font-weight: 800;
            }
            .min-due-ok {
              font-size: 10pt;
              font-weight: 800;
              padding: 1mm 0;
            }
            .min-due-note {
              font-size: 8pt;
              margin-top: 1.5mm;
              color: #222;
            }
            .bank-box {
              background: #f0fdf4;
              border: 1px dashed #166534;
              padding: 2.5mm;
              border-radius: 1.5mm;
              margin-top: 4mm;
              font-size: 10pt;
              line-height: 1.5;
            }
            .bank-title {
              font-size: 9.5pt;
              color: #166534;
              font-weight: bold;
              margin-bottom: 1mm;
            }
            .bank-detail {
              font-size: 11pt;
              font-weight: 800;
              color: #052e16;
            }
            .footer-msg {
              font-size: 9pt;
              text-align: center;
              margin-top: 6mm;
              font-weight: bold;
            }
          </style>
        </head>
        <body>
          <div class="center">
            <img src="/logo.png" class="logo" />
            <div class="title">ตลาดนัดลาดสวายวินเทจ</div>
            <div class="subtitle">ใบแจ้งยอดชำระเงิน (Invoice)</div>
          </div>
          
          <div class="divider"></div>
          
          <table class="info-table">
            <tr>
              <td class="label">ระหว่างวันที่:</td>
              <td class="val">${formatInvoicePeriodRange(invoicePreviewItem)}</td>
            </tr>
            <tr>
              <td class="label">ผู้เช่า/สินค้า:</td>
              <td class="val">${invoicePreviewItem.booker_name} / ${invoicePreviewItem.product || 'ทั่วไป'}</td>
            </tr>
            <tr>
              <td class="label">เบอร์โทรศัพท์:</td>
              <td class="val">${invoicePreviewItem.phone || '-'}</td>
            </tr>
          </table>
          
          <div class="divider"></div>
          
          <table class="price-table">
            <tr class="calc-row">
              <td class="bold">จำนวนทั้งหมด ${totalNadsCount} นัด</td>
              <td></td>
            </tr>
            ${itemsHtml}
          </table>
          
          <div class="divider"></div>
          
          <table class="price-table">
            <tr class="total-row">
              <td>ยอดรวมทั้งสิ้น:</td>
              <td class="val">${grandTotal.toLocaleString(undefined, {minimumFractionDigits: 2})} บ.</td>
            </tr>
            <tr>
              <td>ชำระแล้ว:</td>
              <td class="val" style="color: #15803d;">${paidAmount.toLocaleString(undefined, {minimumFractionDigits: 2})} บ.</td>
            </tr>
            <tr class="total-row" style="border-top: 1px dashed #000;">
              <td>ยอดค้างชำระสุทธิ:</td>
              <td class="val" style="color: #b91c1c;">${remaining.toLocaleString(undefined, {minimumFractionDigits: 2})} บ.</td>
            </tr>
          </table>
          
          ${minDueHtml}
          
          <div class="bank-box">
            <div class="bank-title">ช่องทางการชำระเงิน</div>
            <div class="bank-detail">ธนาคารกสิกรไทย (KBANK)</div>
            <div class="bank-detail">เลขบัญชี : 204-1-25235-1</div>
            <div class="bold" style="margin-top: 1mm; font-size: 9.5pt;">บจก.เดอะเบสพัฒนาและธุรกิจ</div>
          </div>
          
          <div class="footer-msg">
            พิมพ์เมื่อ: ${formattedTransaction}
          </div>
        </body>
        <script>
          window.onload = function() {
            window.print();
            window.onafterprint = function() {
              window.close();
            };
          };
        <\/script>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  const filename = `invoice-${cleanStallName(invoicePreviewItem?.stalls || 'stall')}-${invoicePreviewItem?.booker_name || ''}-${formatBookingMonth(invoicePreviewItem?.booking_month)}.png`;

  const handleCopy = async () => {
    if (!invoiceRef.current) return;
    setCopying(true);
    try {
      const minDueSuffix = minDueInfo && minDueInfo.totalMinDueToday > 0
        ? ` | ขั้นต่ำวันนี้ ${minDueInfo.totalMinDueToday.toLocaleString(undefined, { minimumFractionDigits: 2 })} บาท`
        : '';
      const summaryText = `ใบแจ้งยอดชำระเงินรายเดือน ล็อค ${cleanStallName(invoicePreviewItem?.stalls || '-')} (${formatBookingMonth(invoicePreviewItem?.booking_month)}) ผู้เช่า ${invoicePreviewItem?.booker_name || '-'}${minDueSuffix}`;
      const res = await copyReceiptImage(invoiceRef.current, {
        backgroundColor: '#FFFDF9',
        summaryText,
        category: 'monthly',
        successMessage: 'คัดลอกรูปใบแจ้งหนี้แล้ว สามารถกดวางส่งใน LINE ได้ทันที',
        mobileSuccessMessage: 'คัดลอกลิงก์ใบแจ้งหนี้แล้ว สามารถกดวางใน LINE OA ได้ทันที'
      });
      setCopied(true);
      if (typeof showAlert === 'function') {
        showAlert(res.message, "สำเร็จ");
      }
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.error('Invoice copy error:', err);
      if (typeof showAlert === 'function') {
        showAlert(err.message, "แจ้งเตือน", true);
      }
    } finally {
      setCopying(false);
    }
  };

  const handleShare = async () => {
    if (!invoiceRef.current) return;
    setSharing(true);
    try {
      const res = await shareReceiptImage(invoiceRef.current, filename, {
        backgroundColor: '#FFFDF9',
        title: `ใบแจ้งยอดชำระเงิน - ${invoicePreviewItem?.booker_name || ''}`,
        text: `ใบแจ้งยอดชำระเงิน ตลาดลาดสวายวินเทจ ประจำเดือน ${formatBookingMonth(invoicePreviewItem?.booking_month)}`
      });
      if (typeof showAlert === 'function' && res.type !== 'cancelled') {
        showAlert(res.message, "สำเร็จ");
      }
    } catch (err) {
      console.error('Invoice share error:', err);
      if (typeof showAlert === 'function') {
        showAlert(err.message, "ข้อผิดพลาด", true);
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
            <div className="bg-[#FFFDF9] rounded-xl shadow-2xl w-full max-w-sm max-h-[92dvh] border border-[#8B4513]/30 overflow-hidden flex flex-col animate-pop-in text-gray-800 font-sans text-xs">
              {/* Modal Actions Header */}
              <div className="bg-[#5D4037] text-white px-3.5 py-2 flex justify-between items-center shrink-0 border-b border-[#8B4513] text-xs">
                <span className="font-extrabold text-xs truncate mr-2">พรีวิวใบแจ้งยอดชำระเงิน</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Copy Image Button */}
                  <button
                    type="button"
                    disabled={copying}
                    onClick={handleCopy}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer shadow-xs active:scale-95 ${
                      copied 
                        ? 'bg-emerald-600 text-white' 
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                    title="คัดลอกรูปภาพส่งใน Line"
                  >
                    {copying ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : copied ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                  </button>

                  {/* Share Button */}
                  <button
                    type="button"
                    disabled={sharing}
                    onClick={handleShare}
                    className="px-2 py-0.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer shadow-xs active:scale-95"
                    title="แชร์รูปภาพ"
                  >
                    {sharing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Share2 className="w-3 h-3" />}
                    <span>แชร์</span>
                  </button>

                  {/* Print Button */}
                  <button
                    type="button"
                    onClick={handlePrintInvoice}
                    className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer shadow-xs active:scale-95"
                    title="พิมพ์ใบแจ้งหนี้"
                  >
                    <Printer className="w-3 h-3" />
                    <span>พิมพ์</span>
                  </button>

                  {/* Close Button */}
                  <button 
                    type="button"
                    onClick={() => setInvoicePreviewItem(null)} 
                    className="p-1 rounded-full hover:bg-white/10 text-white cursor-pointer ml-0.5"
                    title="ปิด"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Wrapper for Preview (keeps full unclipped ref for PNG capture) */}
              <div className="flex-1 overflow-y-auto">
              {/* Printable Area */}
              <div ref={invoiceRef} id="lvt-invoice-print-area" className="p-6 bg-[#FFFDF9] text-left flex flex-col gap-4">
                {/* Header Info */}
                <div className="flex flex-col items-center text-center gap-1">
                  <img src="/logo.png" alt="Logo" className="h-16 w-16 object-contain drop-shadow-sm" />
                  <h2 className="font-extrabold text-base text-gray-900 mt-1">ตลาดนัดลาดสวายวินเทจ</h2>
                  <div className="text-[10px] font-bold text-purple-700 bg-purple-50 px-3 py-0.5 rounded-full border border-purple-200">
                    ใบแจ้งยอดชำระเงิน (Invoice)
                  </div>
                </div>

                {/* Customer Box */}
                <div className="bg-purple-50/40 border border-purple-100 rounded-lg p-3 text-xs flex flex-col gap-1.5 font-bold">
                  <div className="flex justify-between">
                    <span className="text-gray-500">ระหว่างวันที่</span>
                    <span className="text-purple-700">{formatInvoicePeriodRange(invoicePreviewItem)}</span>
                  </div>
                  <div className="flex flex-col border-t border-purple-100/50 pt-1.5 mt-0.5">
                    <span className="text-gray-500 mb-0.5">ผู้จอง/สินค้า</span>
                    <span className="text-gray-800">{invoicePreviewItem.booker_name} / {invoicePreviewItem.product || 'ทั่วไป'}</span>
                  </div>
                </div>

                {/* Billing Table */}
                <div className="flex flex-col text-xs">
                  <div className="flex justify-between border-b pb-1.5 text-gray-500 font-bold text-[10px]">
                    <span>รายการ (รายละเอียด)</span>
                    <span className="w-20 text-right">จำนวนเงิน</span>
                  </div>

                  <div className="divide-y divide-gray-100">
                    {(() => {
                      let details = [];
                      try {
                        details = JSON.parse(invoicePreviewItem.stall_details || '[]');
                      } catch (e) {}

                      const isFullPackage = checkIsFullPackage(invoicePreviewItem);
                      let itemsElements = [];
                      let totalNadsCount = 0;
                      const dayNames = { 3: 'วันพุธ', 5: 'วันศุกร์', 6: 'วันเสาร์', 0: 'วันอาทิตย์' };

                      // Group by day of week
                      const dayGroups = { 3: [], 5: [], 6: [], 0: [] };

                      details.forEach((stallDetail) => {
                        const stallName = stallDetail.name;
                        const sMaster = stalls.find(s => s.name === stallName || cleanStallName(s.name) === cleanStallName(stallName));
                        if (!sMaster) return;

                        const stallDays = Array.isArray(stallDetail.days) ? stallDetail.days : [];
                        [3, 5, 6, 0].forEach((dNum) => {
                          if (stallDays.includes(dNum)) {
                            const price = calculateStallDayPrice(sMaster, dNum, invoicePreviewItem.customer_type, isFullPackage);
                            dayGroups[dNum].push({
                              name: stallName,
                              price: price
                            });
                          }
                        });
                      });

                      // Process each day group
                      [3, 5, 6, 0].forEach((dNum) => {
                        const group = dayGroups[dNum];
                        if (group.length > 0) {
                          const count = countDayOccurrencesWithMoveOut(invoicePreviewItem.start_date, dNum, invoicePreviewItem);
                          if (count > 0) {
                            totalNadsCount += count;
                            const totalStallPrice = group.reduce((sum, item) => sum + item.price, 0);
                            const subTotal = totalStallPrice * count;
                            const stallNamesStr = group.map(item => cleanStallName(item.name)).join(', ');
                            const isFriFree = dNum === 5 && totalStallPrice === 0;

                            itemsElements.push(
                              <div key={dNum} className="py-2 flex flex-col gap-0.5">
                                <div className="flex justify-between items-baseline gap-2">
                                  <span className="font-extrabold text-gray-800">
                                    {dayNames[dNum]} ล็อค : {stallNamesStr}
                                  </span>
                                  <span className="font-extrabold text-gray-800 text-xs shrink-0">
                                    {subTotal.toLocaleString(undefined, {minimumFractionDigits: 2})}
                                  </span>
                                </div>
                                <div className="text-[10px] text-gray-400 font-bold">
                                  <span>{count} วัน x {totalStallPrice.toLocaleString()}.-{isFriFree ? ' (ฟรีค่าล็อค)' : ''}</span>
                                </div>
                              </div>
                            );
                          }
                        }
                      });

                      // Electricity fee row (separate)
                      const elecUnits = parseNumber(invoicePreviewItem.elec_unit || 0);
                      if (elecUnits > 0 && totalNadsCount > 0) {
                        const totalElecPrice = totalNadsCount * elecUnits * 10;
                        itemsElements.push(
                          <div key="elec" className="py-2 flex justify-between items-center font-bold text-amber-900 bg-amber-50/70 -mx-1.5 px-2 rounded-md border border-amber-200/80 my-1">
                            <span className="flex items-center gap-1 text-[11px]">
                              <span>⚡</span>
                              <span>ค่าไฟ: {totalNadsCount} วัน x ({elecUnits} หน่วย x 10บ.)</span>
                            </span>
                            <span className="font-extrabold text-amber-950 text-xs shrink-0">
                              {totalElecPrice.toLocaleString(undefined, {minimumFractionDigits: 2})}
                            </span>
                          </div>
                        );
                      }

                      // Storage fee row (separate)
                      if (parseNumber(invoicePreviewItem.storage_fee) > 0) {
                        itemsElements.push(
                          <div key="storage" className="py-2 flex justify-between items-center font-bold text-gray-800">
                            <span className="flex items-center gap-1 text-[11px]">
                              <span>📦</span>
                              <span>ค่าฝากของ</span>
                            </span>
                            <span className="font-extrabold text-gray-800 text-xs shrink-0">
                              {parseNumber(invoicePreviewItem.storage_fee).toLocaleString(undefined, {minimumFractionDigits: 2})}
                            </span>
                          </div>
                        );
                      }

                      if (itemsElements.length === 0) {
                        itemsElements.push(
                          <div key="fallback" className="py-2 flex justify-between items-baseline font-bold">
                            <span className="text-gray-800">ค่าบริการเช่าพื้นที่ / ล็อค : {cleanStallName(invoicePreviewItem.stalls || '-')}</span>
                            <span className="font-extrabold text-gray-800 text-xs shrink-0">
                              {parseNumber(invoicePreviewItem.total_price).toLocaleString(undefined, {minimumFractionDigits: 2})}
                            </span>
                          </div>
                        );
                      }

                      return (
                        <>
                          <div className="text-[10px] text-gray-400 font-bold mt-1.5 mb-1">จำนวนทั้งหมด {totalNadsCount} นัด</div>
                          {itemsElements}
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* Totals Section */}
                <div className="border-t border-dashed border-gray-300 pt-2 flex flex-col gap-1.5 font-bold text-xs mt-1">
                  <div className="flex justify-between">
                    <span className="text-gray-500">ยอดรวมทั้งสิ้น</span>
                    <span className="text-purple-700 text-sm font-extrabold">
                      {parseNumber(invoicePreviewItem.total_price).toLocaleString(undefined, {minimumFractionDigits: 2})}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">ชำระแล้ว</span>
                    <span className="text-green-700">
                      {parseNumber(invoicePreviewItem.paid_amount || 0).toLocaleString(undefined, {minimumFractionDigits: 2})}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-dashed pt-1.5 mt-0.5">
                    <span className="text-gray-500">ยอดค้างชำระสุทธิ</span>
                    <span className="text-red-600 text-sm font-extrabold">
                      {Math.max(0, parseNumber(invoicePreviewItem.total_price) - parseNumber(invoicePreviewItem.paid_amount || 0)).toLocaleString(undefined, {minimumFractionDigits: 2})}
                    </span>
                  </div>
                </div>

                {/* Milestone Minimum Due Section (calculated as of today) */}
                {minDueInfo && (
                  <div
                    className={`rounded-lg p-3 flex flex-col gap-1.5 text-xs border ${
                      minDueInfo.allFulfilled
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                        : 'bg-amber-50/80 border-amber-300/90 text-amber-950'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                      <span className="text-[11px] font-extrabold">
                        ยอดขั้นต่ำที่ต้องชำระ ณ {minDueInfo.dateLabel}
                      </span>
                      <span
                        className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full border ${
                          minDueInfo.allFulfilled
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-amber-100 text-amber-900 border-amber-300'
                        }`}
                      >
                        {minDueInfo.badge}
                      </span>
                    </div>

                    {minDueInfo.allFulfilled ? (
                      <div className="text-[11px] font-bold text-emerald-700 pt-0.5">
                        ✓ ชำระครบตามเงื่อนไข ณ วันที่ {minDueInfo.dateLabel} แล้ว
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1.5 pt-1 border-t border-amber-200/80">
                        {minDueInfo.lines.map((line) => (
                          <div key={line.key} className="flex flex-col gap-0.5">
                            <div className="flex justify-between items-baseline gap-2 font-bold">
                              <span className="text-[11px] text-amber-950">{line.label}</span>
                              <span
                                className={`text-xs font-extrabold shrink-0 ${
                                  line.isFulfilled ? 'text-emerald-700' : 'text-amber-950'
                                }`}
                              >
                                {line.isFulfilled
                                  ? '✓ ครบแล้ว'
                                  : line.amountDue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                            {line.subtext && (
                              <div className="text-[9.5px] text-amber-800/80 font-medium leading-tight">
                                {line.subtext}
                              </div>
                            )}
                          </div>
                        ))}

                        <div className="flex justify-between items-baseline border-t border-dashed border-amber-400/80 pt-1.5 mt-0.5 font-extrabold">
                          <span className="text-[11px] text-amber-950">รวมขั้นต่ำที่ต้องชำระวันนี้</span>
                          <span className="text-sm text-red-700">
                            {minDueInfo.totalMinDueToday.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    )}

                    {minDueInfo.footerNote && (
                      <div className="text-[9.5px] text-amber-800 font-semibold leading-snug pt-0.5">
                        * {minDueInfo.footerNote}
                      </div>
                    )}
                  </div>
                )}

                {/* Bank Account Footer Info */}
                <div className="bg-[#E8F5E9] border border-green-200 rounded-lg p-3 flex flex-col gap-1 mt-1 text-xs font-bold text-green-800">
                  <span className="text-[10px] text-green-700 block mb-0.5 font-bold">ช่องทางการชำระเงิน</span>
                  <div className="flex items-center gap-2">
                    <div className="bg-emerald-600 text-white rounded-full w-5 h-5 flex items-center justify-center text-[10px] font-black shrink-0">K</div>
                    <span className="text-sm font-black text-green-950">204-1-25235-1</span>
                    <span className="text-[10px] font-bold text-green-600">ธนาคารกสิกรไทย</span>
                  </div>
                  <div className="text-[10px] text-green-905 border-t border-green-200/50 pt-1 mt-0.5 font-bold">
                    ชื่อบัญชี : บจก.เดอะเบสพัฒนาและธุรกิจ
                  </div>
                </div>
              </div>
              </div>
            </div>
          </div>
  );
}
