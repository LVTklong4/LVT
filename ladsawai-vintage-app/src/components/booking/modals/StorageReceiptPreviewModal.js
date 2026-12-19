'use client';

import React, { useRef, useState, useEffect } from 'react';
import { useStorage } from '@/context/StorageContext';
import { useBooking } from '@/context/BookingContext';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { cleanStallName, formatPrice } from '@/utils/numberHelper';
import { dayNamesShort, monthNamesFull } from '@/utils/thaiDateHelper';
import { copyReceiptImage, shareReceiptImage, normalizePaymentMethodThai } from '@/utils/receiptImageHelper';
import { Printer, Copy, Check, Share2, X, Loader2 } from 'lucide-react';

function formatDateWithDay(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);
  const dayName = dayNamesShort[d.getDay()] || '';
  return `${dayName} ${d.getDate()} ${monthNamesFull[d.getMonth()]} ${d.getFullYear() + 543}`;
}

export default function StorageReceiptPreviewModal() {
  const {
    storageReceiptPreviewData,
    setStorageReceiptPreviewData,
    handlePrintStorageReceipt
  } = useStorage();
  const { showAlert } = useBooking();
  const { adminUser } = useAuthAdmin();

  const receiptRef = useRef(null);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [selectedInstIdx, setSelectedInstIdx] = useState(0);

  useEffect(() => {
    setSelectedInstIdx(0);
  }, [storageReceiptPreviewData]);

  if (!storageReceiptPreviewData) return null;

  const installments = storageReceiptPreviewData.installments || [];
  const activeInst = installments.length > 0 && installments[selectedInstIdx] ? installments[selectedInstIdx] : null;

  const { item, ownerName, stallName, note } = storageReceiptPreviewData;
  const startDate = activeInst ? activeInst.startDate : storageReceiptPreviewData.startDate;
  const endDate = activeInst ? activeInst.endDate : storageReceiptPreviewData.endDate;
  const fee = activeInst ? activeInst.fee : storageReceiptPreviewData.fee;
  const payment = activeInst ? activeInst.payment : storageReceiptPreviewData.payment;
  const txnId = activeInst ? activeInst.txnId : storageReceiptPreviewData.txnId;
  const txnTimestamp = activeInst ? activeInst.txnTimestamp : storageReceiptPreviewData.txnTimestamp;

  const displayStall = cleanStallName(stallName || item?.stall_name || '-');
  const displayOwner = ownerName || item?.owner_name || '-';
  const displayNote = note !== undefined ? note : (item?.note || '');
  const paymentText = normalizePaymentMethodThai(payment || 'เงินสด');
  const empCode = adminUser?.employee_id || adminUser?.name || 'Admin';

  const txnDateObj = txnTimestamp ? new Date(txnTimestamp) : new Date();
  const formattedTxn = `${txnDateObj.getDate()}/${txnDateObj.getMonth() + 1}/${txnDateObj.getFullYear() + 543} ${String(txnDateObj.getHours()).padStart(2, '0')}:${String(txnDateObj.getMinutes()).padStart(2, '0')}`;
  const weeksCount = fee > 0 ? Math.max(1, Math.round(fee / 160)) : 0;
  const filename = `storage-receipt-${displayStall}-${Date.now()}.png`;

  const handleCopy = async () => {
    if (!receiptRef.current) return;
    setCopying(true);
    try {
      const summaryText = `ตั๋ว/ใบเสร็จฝากของ ตลาดนัดลาดสวายวินเทจ ล็อค ${displayStall} ผู้ฝาก ${displayOwner} ค่าฝาก ${formatPrice(fee)} บาท`;
      const res = await copyReceiptImage(receiptRef.current, {
        summaryText,
        category: 'storage'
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
        title: `ตั๋วฝากของ ล็อค ${displayStall}`,
        text: `ตั๋ว/ใบเสร็จฝากของ ตลาดนัดลาดสวายวินเทจ ล็อค ${displayStall}`
      });
      if (res?.type !== 'cancelled') showAlert?.(res.message, 'สำเร็จ');
    } catch (err) {
      showAlert?.(err.message, 'ข้อผิดพลาด', true);
    } finally {
      setSharing(false);
    }
  };

  const handlePrint = () => {
    handlePrintStorageReceipt(item, { startDate, endDate, fee, payment });
  };

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 overflow-y-auto">
      <div className="bg-[#FFFDF9] rounded-2xl shadow-2xl w-full max-w-[380px] border-2 border-[#8B4513] overflow-hidden flex flex-col animate-pop-in my-auto">
        {/* Header Bar */}
        <div className="bg-[#FAEBD7] border-b-2 border-[#8B4513] px-3 py-2 flex justify-between items-center shrink-0">
          <span className="font-extrabold text-[#5D4037] text-xs truncate">ตั๋ว/ใบเสร็จ (ฝากของ)</span>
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
              onClick={() => {
                setSelectedInstIdx(0);
                setStorageReceiptPreviewData(null);
              }}
              className="p-1 text-gray-500 hover:text-gray-800 cursor-pointer"
              title="ปิด"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Installment Selector (only shown when item has multiple renewal periods) */}
        {installments.length > 1 && (
          <div className="px-3 py-2 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-amber-900 shrink-0">เลือกงวด:</span>
            <select
              value={selectedInstIdx}
              onChange={(e) => setSelectedInstIdx(Number(e.target.value))}
              className="flex-1 px-2 py-1 rounded border border-amber-300 bg-white text-xs font-bold text-gray-800"
            >
              {installments.map((inst, idx) => (
                <option key={inst.txnId || idx} value={idx}>
                  {idx === 0 ? 'งวดล่าสุด' : `งวดก่อนหน้า #${installments.length - idx}`} ({inst.startDate} → {inst.endDate}) • {formatPrice(inst.fee)} บ.
                </option>
              ))}
            </select>
          </div>
        )}

        {/* 80mm Receipt Paper Preview */}
        <div className="p-3 bg-stone-100/70 max-h-[80dvh] overflow-y-auto">
          <div ref={receiptRef} className="bg-white rounded-xl p-4 shadow-sm border border-stone-200 text-gray-900 space-y-2.5 text-xs">
            <div className="text-center space-y-0.5">
              <img src="/logo.png" alt="Logo" className="w-12 h-12 mx-auto object-contain" />
              <div className="font-extrabold text-sm text-gray-900">ตลาดนัดลาดสวายวินเทจ</div>
              <div className="text-[10px] text-gray-500">เลขที่ 52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
              <div className="text-[10px] text-gray-500">โทร. 092-869-7774, 092-869-7775</div>
              <div className="font-black text-xs text-amber-900 pt-1">ตั๋ว/ใบเสร็จรับฝากของ</div>
            </div>

            <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-[11px]">
              {txnId && (
                <div className="flex justify-between"><span className="text-gray-500">เลขที่ :</span><span className="font-mono font-bold">{txnId}</span></div>
              )}
              <div className="flex justify-between"><span className="text-gray-500">วันที่ทำรายการ :</span><span className="font-bold">{formattedTxn}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">รหัสพนักงาน :</span><span className="font-mono font-bold">{empCode}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">ชื่อผู้ฝาก :</span><span className="font-extrabold text-amber-900">{displayOwner}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">วางของไว้ล็อค :</span><span className="font-black text-purple-800 text-sm">{displayStall}</span></div>
            </div>

            <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-[11px]">
              <div className="flex justify-between"><span className="text-gray-500">วันเริ่มงวดฝาก :</span><span className="font-bold text-emerald-700">{formatDateWithDay(startDate)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">วันสิ้นสุดงวด :</span><span className="font-bold text-rose-700">{formatDateWithDay(endDate)}</span></div>
              {displayNote && (
                <div className="pt-1 text-[11px] bg-amber-50/70 rounded p-2 border border-amber-100">
                  <span className="text-gray-500 font-bold">รายการที่ฝาก : </span>
                  <span className="text-gray-800 font-semibold">{displayNote}</span>
                </div>
              )}
            </div>

            <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-xs">
              <div className="flex justify-between font-extrabold text-amber-900">
                <span>ค่าบริการฝากของ{weeksCount > 0 ? ` (${weeksCount} สัปดาห์)` : ''}</span>
                <span>{formatPrice(fee)}.00 บ.</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-gray-500">ช่องทางชำระ :</span>
                <span className="font-bold text-blue-700">{paymentText}</span>
              </div>
            </div>

            <div className="border-t border-dashed border-gray-300 pt-2 text-center text-[10px] text-gray-500 space-y-0.5">
              <div className="font-bold text-gray-700">กรุณาแสดงตั๋วนี้เมื่อมารับของหรือต่ออายุ</div>
              <div>สอบถามเช่าล็อค ส่งสลิปได้ที่ @ladsawaivintage</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
