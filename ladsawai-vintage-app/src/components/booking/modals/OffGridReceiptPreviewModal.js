'use client';

import React, { useRef, useState } from 'react';
import { useBooking } from '@/context/BookingContext';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { cleanStallName, parseNumber, formatPrice } from '@/utils/numberHelper';
import { dayNamesShort, monthNamesFull } from '@/utils/thaiDateHelper';
import { copyReceiptImage, shareReceiptImage, normalizePaymentMethodThai } from '@/utils/receiptImageHelper';
import { printOffGridReceipt } from '@/utils/offGridReceiptPrinter';
import { Printer, Copy, Check, Share2, X, Loader2 } from 'lucide-react';

export default function OffGridReceiptPreviewModal({ bookingObj, onClose }) {
  const { showAlert } = useBooking();
  const { adminUser } = useAuthAdmin();

  const receiptRef = useRef(null);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  if (!bookingObj) return null;

  const stallPriceVal = parseNumber(bookingObj.stall_price);
  const elecPriceVal = parseNumber(bookingObj.elec_price);
  const storageFeeVal = parseNumber(bookingObj.storage_fee || bookingObj.storage_fee_price);
  const totalAmountVal = stallPriceVal + elecPriceVal + storageFeeVal;

  const txnDate = bookingObj.created_at ? new Date(bookingObj.created_at) : new Date();
  const formattedTxn = `${txnDate.getDate()}/${txnDate.getMonth() + 1}/${txnDate.getFullYear() + 543} ${String(txnDate.getHours()).padStart(2, '0')}:${String(txnDate.getMinutes()).padStart(2, '0')}`;

  const tradingDateObj = new Date(bookingObj.date);
  const dayName = dayNamesShort[tradingDateObj.getDay()] || '';
  const tradingDateFormatted = isNaN(tradingDateObj.getTime())
    ? String(bookingObj.date || '-')
    : `${dayName} ที่ ${tradingDateObj.getDate()} ${monthNamesFull[tradingDateObj.getMonth()]} ${tradingDateObj.getFullYear() + 543}`;

  const empCode = adminUser?.employee_id || adminUser?.name || 'Admin';
  const formattedStallName = cleanStallName(bookingObj.stall_name || 'นอกผัง');

  const rawPayments = bookingObj.payment_method || '';
  const paymentLines = [];
  if (rawPayments.includes('+') || rawPayments.includes(':')) {
    rawPayments.split('+').forEach((p) => {
      const parts = p.trim().split(':');
      if (parts.length >= 2) {
        paymentLines.push({ method: normalizePaymentMethodThai(parts[0].trim()), amount: parseNumber(parts[1]) });
      } else {
        paymentLines.push({ method: normalizePaymentMethodThai(p.trim()), amount: totalAmountVal });
      }
    });
  } else {
    paymentLines.push({ method: normalizePaymentMethodThai(rawPayments || 'เงินสด'), amount: totalAmountVal });
  }

  const totalPaidVal = paymentLines.reduce((sum, p) => sum + p.amount, 0);
  const changeVal = totalPaidVal > totalAmountVal ? totalPaidVal - totalAmountVal : 0;
  const filename = `offgrid-receipt-${formattedStallName}-${bookingObj.date || Date.now()}.png`;

  const handleCopy = async () => {
    if (!receiptRef.current) return;
    setCopying(true);
    try {
      const summaryText = `ตั๋ว/ใบเสร็จนอกผัง ตลาดนัดลาดสวายวินเทจ ล็อค ${formattedStallName} (${tradingDateFormatted}) ยอดรวม ${formatPrice(totalAmountVal)} บาท`;
      const res = await copyReceiptImage(receiptRef.current, {
        summaryText,
        category: 'offgrid',
        tradingDate: bookingObj.date
      });
      setCopied(true);
      showAlert?.(res.message, 'สำเร็จ');
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      showAlert?.(err.message, 'แจ้งเตือน', true);
    } finally {
      setCopying(false);
    }
  };

  const handleShare = async () => {
    if (!receiptRef.current) return;
    setSharing(true);
    try {
      const res = await shareReceiptImage(receiptRef.current, filename, {
        title: `ตั๋วจองนอกผัง ${formattedStallName}`,
        text: `ตั๋ว/ใบเสร็จจองนอกผัง ตลาดนัดลาดสวายวินเทจ ล็อค ${formattedStallName}`
      });
      if (res?.type !== 'cancelled') showAlert?.(res.message, 'สำเร็จ');
    } catch (err) {
      showAlert?.(err.message, 'ข้อผิดพลาด', true);
    } finally {
      setSharing(false);
    }
  };

  const handlePrint = () => {
    printOffGridReceipt(bookingObj, adminUser, showAlert);
  };

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 overflow-y-auto">
      <div className="bg-[#FFFDF9] rounded-2xl shadow-2xl w-full max-w-[380px] border-2 border-[#8B4513] overflow-hidden flex flex-col animate-pop-in my-auto">
        {/* Header Bar */}
        <div className="bg-[#FAEBD7] border-b-2 border-[#8B4513] px-3 py-2 flex justify-between items-center shrink-0">
          <span className="font-extrabold text-[#5D4037] text-xs truncate">ตั๋ว/ใบเสร็จ (นอกผัง)</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={copying}
              onClick={handleCopy}
              className={`px-2 py-1 rounded text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shadow-xs active:scale-95 ${
                copied ? 'bg-emerald-600 text-white' : 'bg-green-600 hover:bg-green-700 text-white'
              }`}
              title="คัดลอกใบเสร็จ"
            >
              {copying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
            </button>
            <button
              type="button"
              disabled={sharing}
              onClick={handleShare}
              className="px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shadow-xs active:scale-95"
              title="แชร์รูปภาพ"
            >
              {sharing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>แชร์</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-2 py-1 bg-[#8B4513] hover:bg-[#5D4037] text-white rounded text-xs font-bold flex items-center gap-1 transition-all cursor-pointer shadow-xs active:scale-95"
              title="พิมพ์ตั๋ว 80mm"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-gray-500 hover:text-gray-800 cursor-pointer"
              title="ปิด"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 80mm Receipt Paper Preview */}
        <div className="p-3 bg-stone-100/70 max-h-[80dvh] overflow-y-auto">
          <div ref={receiptRef} className="bg-white rounded-xl p-4 shadow-sm border border-stone-200 text-gray-900 space-y-2.5 text-xs">
            <div className="text-center space-y-0.5">
              <img src="/logo.png" alt="Logo" className="w-12 h-12 mx-auto object-contain" />
              <div className="font-extrabold text-sm text-gray-900">ตลาดนัดลาดสวายวินเทจ</div>
              <div className="text-[10px] text-gray-500">เลขที่ 52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
              <div className="text-[10px] text-gray-500">โทร. 092-869-7774, 092-869-7775</div>
              <div className="font-black text-xs text-amber-900 pt-1">ตั๋ว/ใบเสร็จ (จองนอกผังรายวัน)</div>
            </div>

            <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-[11px]">
              <div className="flex justify-between"><span className="text-gray-500">วันที่ทำรายการ :</span><span className="font-bold">{formattedTxn}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">รหัสพนักงาน :</span><span className="font-mono font-bold">{empCode}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">วันที่ทำการค้า :</span><span className="font-extrabold text-emerald-700">{tradingDateFormatted}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">จุด/ล็อคนอกผัง :</span><span className="font-black text-purple-800 text-sm">{formattedStallName}</span></div>
              {bookingObj.booker_name && (
                <div className="flex justify-between"><span className="text-gray-500">ชื่อผู้จอง :</span><span className="font-bold text-amber-900">{bookingObj.booker_name}</span></div>
              )}
              {bookingObj.product && (
                <div className="flex justify-between"><span className="text-gray-500">สินค้า :</span><span className="font-bold">{bookingObj.product}</span></div>
              )}
            </div>

            <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-[11px]">
              <div className="flex justify-between font-bold text-rose-700">
                <span>ค่าเช่าแผงนอกผัง</span>
                <span>{formatPrice(stallPriceVal)}.00</span>
              </div>
              {elecPriceVal > 0 && (
                <div className="flex justify-between font-bold text-amber-700">
                  <span>ค่าไฟฟ้า {bookingObj.elec_unit ? `(${bookingObj.elec_unit} หน่วย)` : ''}</span>
                  <span>{formatPrice(elecPriceVal)}.00</span>
                </div>
              )}
              {storageFeeVal > 0 && (
                <div className="flex justify-between font-bold text-blue-700">
                  <span>ค่าฝากของ</span>
                  <span>{formatPrice(storageFeeVal)}.00</span>
                </div>
              )}
            </div>

            <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-xs">
              <div className="flex justify-between font-black text-gray-900">
                <span>รวมเป็นเงินทั้งสิ้น :</span>
                <span>{formatPrice(totalAmountVal)}.00 บ.</span>
              </div>
              {paymentLines.map((p, idx) => (
                <div key={idx} className="flex justify-between text-[11px] text-emerald-700 font-bold">
                  <span>รับชำระ ({p.method}) :</span>
                  <span>{formatPrice(p.amount)}.00 บ.</span>
                </div>
              ))}
              {changeVal > 0 && (
                <div className="flex justify-between text-[11px] text-gray-600 font-bold">
                  <span>เงินทอน :</span>
                  <span>{formatPrice(changeVal)}.00 บ.</span>
                </div>
              )}
              {bookingObj.note && (
                <div className="text-[10px] text-gray-500 pt-1">หมายเหตุ: {bookingObj.note}</div>
              )}
            </div>

            <div className="border-t border-dashed border-gray-300 pt-2 text-center text-[10px] text-gray-500">
              สอบถามเช่าล็อค ส่งสลิปได้ที่ @ladsawaivintage
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
