'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  X, CalendarCheck, Banknote, CreditCard, Upload, Printer, Copy, Share2,
  AlertCircle, CheckCircle2, FileText, Trash2
} from 'lucide-react';
import { useRoom } from '@/context/RoomContext';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { validateThaiId, validateThaiMobile } from '@/utils/thaiValidation';
import { copyReceiptImage, shareReceiptImage } from '@/utils/receiptImageHelper';
import { scanRoomSlipFile, uploadRoomSlipPhoto } from '@/services/room/roomSlipService';
import { formatThaiDate, getBangkokTodayIso } from '@/services/room/roomContractExpiryService';

export default function RoomReservationModal({
  isOpen,
  onClose,
  room,
  existingReservation = null,
  onConvertToContract
}) {
  const { createReservation, cancelReservation, showToast, showConfirm } = useRoom();
  const { adminUser } = useAuthAdmin();
  const receiptRef = useRef(null);

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [citizenId, setCitizenId] = useState('');
  const [businessType, setBusinessType] = useState('ค้าขายทั่วไป');
  const [bookingDate, setBookingDate] = useState(getBangkokTodayIso);
  const [expectedMoveInDate, setExpectedMoveInDate] = useState('');
  const [depositAmount, setDepositAmount] = useState('1000');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [slipFile, setSlipFile] = useState(null);
  const [slipPreview, setSlipPreview] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedReservation, setSavedReservation] = useState(null);

  useEffect(() => {
    if (!isOpen || !room) return;
    setCustomerName(existingReservation?.customer_name || '');
    setPhone(existingReservation?.phone || '');
    setCitizenId(existingReservation?.citizen_id || '');
    setBusinessType(existingReservation?.business_type || 'ค้าขายทั่วไป');
    setBookingDate(existingReservation?.booking_date || getBangkokTodayIso());
    setExpectedMoveInDate(existingReservation?.expected_move_in_date || '');
    setDepositAmount(String(existingReservation?.deposit_amount ?? 1000));
    setPaymentMethod(existingReservation?.payment_method || '');
    setSlipFile(null);
    setSlipPreview('');
    setNote(existingReservation?.note || '');
    setError('');
    setSavedReservation(existingReservation || null);
  }, [isOpen, room, existingReservation]);

  if (!isOpen || !room) return null;

  const handleSlipSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSlipFile(file);
    setSlipPreview(URL.createObjectURL(file));
    try {
      const ocr = await scanRoomSlipFile(file);
      if (ocr?.amount && Number(ocr.amount) > 0) setDepositAmount(String(ocr.amount));
    } catch {
      // OCR optional
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!customerName.trim()) {
      setError('กรุณากรอกชื่อ-นามสกุล ผู้จอง');
      return;
    }
    if (!validateThaiMobile(phone)) {
      setError('กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลัก ขึ้นต้นด้วย 0 (เช่น 0812345678)');
      return;
    }
    if (citizenId.trim() && !validateThaiId(citizenId)) {
      setError('เลขบัตรประชาชนไม่ถูกต้อง กรุณาตรวจสอบ 13 หลักตามสูตรกรมการปกครอง');
      return;
    }
    const amt = parseFloat(depositAmount) || 0;
    if (amt > 0 && !paymentMethod) {
      setError('กรุณาเลือกช่องทางรับเงินมัดจำจอง (เงินสด หรือ โอนจ่าย SCB)');
      return;
    }
    if (amt > 0 && paymentMethod === 'transfer_scb' && !slipFile) {
      setError('กรุณาแนบรูปสลิปโอนเงินมัดจำจอง');
      return;
    }

    setSaving(true);
    setError('');
    try {
      let slipUrl = null;
      if (amt > 0 && paymentMethod === 'transfer_scb' && slipFile) {
        const uploaded = await uploadRoomSlipPhoto({
          roomNo: room.room_no,
          billingMonth: String(bookingDate).slice(0, 7),
          file: slipFile
        });
        slipUrl = uploaded.url;
      }

      const res = await createReservation({
        room_id: room.id,
        room_no: room.room_no,
        customer_name: customerName.trim(),
        phone: phone.trim(),
        citizen_id: citizenId.trim() || null,
        business_type: businessType.trim() || 'ค้าขายทั่วไป',
        booking_date: bookingDate,
        expected_move_in_date: expectedMoveInDate || null,
        deposit_amount: amt,
        payment_method: paymentMethod || 'cash',
        slip_url: slipUrl,
        note: note.trim(),
        created_by: adminUser?.name || adminUser?.email || 'Admin'
      });

      setSavedReservation(res.reservation);
      showToast(`บันทึกการจองห้อง ${room.room_no} เรียบร้อยแล้ว`, 'จองห้องสำเร็จ');
    } catch (err) {
      setError(err?.message || 'บันทึกการจองห้องไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelReservation = async () => {
    if (!savedReservation?.id) return;
    const ok = await showConfirm({
      title: 'ยืนยันยกเลิกการจองห้อง',
      message: `ยืนยันยกเลิกการจองห้อง ${room.room_no} (${savedReservation.customer_name})? ห้องจะกลับเป็นสถานะ "ว่าง"`,
      confirmText: 'ยกเลิกการจอง',
      isDanger: true
    });
    if (!ok) return;
    setSaving(true);
    try {
      await cancelReservation(savedReservation.id, room.id);
      showToast(`ยกเลิกการจองห้อง ${room.room_no} และคืนสถานะห้องว่างแล้ว`, 'สำเร็จ');
      onClose();
    } catch (err) {
      setError(err?.message || 'ยกเลิกการจองไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const handlePrint80mm = () => {
    if (!savedReservation) return;
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const logoUrl = `${origin}/logo.png`;
    const amtFmt = Number(savedReservation.deposit_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const methodLabel = savedReservation.payment_method === 'cash' ? 'เงินสด' : 'โอนจ่าย SCB';
    const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>ใบรับเงินมัดจำจองห้อง ${esc(savedReservation.room_no)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page { size: 80mm auto; margin: 2mm; }
    * { box-sizing: border-box; color: #000 !important; }
    body { font-family: 'Sarabun', sans-serif; width: 74mm; margin: 0 auto; padding: 2mm 0; font-size: 13px; font-weight: 700; line-height: 1.45; color: #000; background: #fff; }
    .center { text-align: center; }
    .bold { font-weight: 800; }
    .logo { width: 18mm; height: 18mm; object-fit: contain; display: block; margin: 0 auto 4px; filter: grayscale(100%) contrast(1.4); }
    .divider { border-top: 1.5px dashed #000; margin: 7px 0; }
    .solid-divider { border-top: 2px solid #000; margin: 7px 0; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 2.5px 0; vertical-align: top; }
    .right { text-align: right; white-space: nowrap; }
    .badge { display: inline-block; padding: 3px 10px; border: 2px solid #000; border-radius: 4px; font-weight: 800; font-size: 14px; margin: 5px 0 2px; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="center">
    <img id="rcpt-logo" src="${esc(logoUrl)}" alt="โลโก้" class="logo" />
    <div class="bold" style="font-size:17px;">ตลาดนัดลาดสวายวินเทจ</div>
    <div style="font-size:11.5px;">52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
    <div style="font-size:11.5px;">โทร. 092-869-7774</div>
    <div class="badge">ใบรับเงินมัดจำจองห้องเช่า</div>
  </div>
  <div class="divider"></div>
  <table style="font-size:12.5px;">
    <tr><td>วันที่จอง:</td><td class="right bold">${esc(formatThaiDate(savedReservation.booking_date))}</td></tr>
    <tr><td>ห้องเช่า:</td><td class="right bold">${esc(savedReservation.room_no)}</td></tr>
    <tr><td>ผู้จอง:</td><td class="right bold">${esc(savedReservation.customer_name)}</td></tr>
    <tr><td>เบอร์โทร:</td><td class="right bold">${esc(savedReservation.phone)}</td></tr>
    ${savedReservation.expected_move_in_date ? `<tr><td>กำหนดเข้าอยู่:</td><td class="right bold">${esc(formatThaiDate(savedReservation.expected_move_in_date))}</td></tr>` : ''}
  </table>
  <div class="solid-divider"></div>
  <table>
    <tr style="font-size:16px; font-weight:800;">
      <td>เงินมัดจำจองห้อง</td>
      <td class="right">${amtFmt} บ.</td>
    </tr>
  </table>
  <div class="divider"></div>
  <table style="font-size:12.5px;">
    <tr><td>ช่องทางรับชำระ:</td><td class="right bold">${esc(methodLabel)}</td></tr>
  </table>
  ${savedReservation.note ? `<div style="font-size:11.5px; margin-top:4px;">หมายเหตุ: ${esc(savedReservation.note)}</div>` : ''}
  <div class="divider"></div>
  <div class="center" style="font-size:11.5px;">กรุณานำใบรับเงินมาแสดงในวันทำสัญญาเช่า</div>
  <script>
    (function () {
      var printed = false;
      function doPrint() {
        if (printed) return;
        printed = true;
        window.focus();
        window.print();
      }
      var img = document.getElementById('rcpt-logo');
      if (img && !img.complete) {
        img.onload = function () { setTimeout(doPrint, 200); };
        img.onerror = function () { setTimeout(doPrint, 200); };
        setTimeout(doPrint, 1800);
      } else {
        setTimeout(doPrint, 300);
      }
    })();
  </script>
</body>
</html>`;
    const w = window.open('', '_blank', 'width=390,height=680');
    if (!w) {
      showToast('กรุณาอนุญาตป๊อปอัพเพื่อพิมพ์ใบรับเงินจอง 80mm', 'แจ้งเตือน', true);
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-sky-200 overflow-hidden flex flex-col max-h-[92dvh] text-gray-900 text-xs">
        <div className="bg-gradient-to-r from-sky-800 via-indigo-800 to-purple-900 px-4 py-3.5 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-black text-sm">
                {savedReservation ? `รายละเอียดการจอง · ห้อง ${room.room_no}` : `จองห้องล่วงหน้า · ห้อง ${room.room_no}`}
              </h3>
              <p className="text-[11px] text-sky-100">ค่าเช่า {Number(room.rent_price || 0).toLocaleString()} บาท/เดือน</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {savedReservation ? (
            <>
              <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                <span>ห้องเช่านี้ติดจองเรียบร้อยแล้ว พร้อมแปลงเป็นสัญญาเมื่อวันเข้าอยู่</span>
              </div>

              <div ref={receiptRef} className="border-2 border-black rounded-xl p-4 bg-white text-black space-y-2.5">
                <div className="text-center space-y-0.5">
                  <img src="/logo.png" alt="โลโก้" className="w-12 h-12 mx-auto object-contain" />
                  <div className="font-black text-base text-black">ตลาดนัดลาดสวายวินเทจ</div>
                  <div className="text-[11px] font-bold text-black">52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
                  <div className="inline-block mt-1 px-3 py-0.5 border-2 border-black rounded font-black text-xs text-black">ใบรับเงินมัดจำจองห้องเช่า</div>
                </div>
                <div className="border-t-2 border-dashed border-black pt-2 space-y-1 text-xs font-bold text-black">
                  <div className="flex justify-between"><span>วันที่จอง:</span><span className="font-black">{formatThaiDate(savedReservation.booking_date)}</span></div>
                  <div className="flex justify-between"><span>ห้องเช่า:</span><span className="font-black font-mono">{savedReservation.room_no}</span></div>
                  <div className="flex justify-between"><span>ผู้จอง:</span><span className="font-black">{savedReservation.customer_name}</span></div>
                  <div className="flex justify-between"><span>เบอร์โทร:</span><span className="font-mono font-black">{savedReservation.phone}</span></div>
                  {savedReservation.expected_move_in_date && (
                    <div className="flex justify-between"><span>กำหนดเข้าอยู่:</span><span className="font-black">{formatThaiDate(savedReservation.expected_move_in_date)}</span></div>
                  )}
                </div>
                <div className="border-t-2 border-black pt-2 space-y-1 text-black">
                  <div className="flex justify-between font-black text-sm">
                    <span>ยอดเงินมัดจำจองห้อง:</span>
                    <span className="font-mono">{Number(savedReservation.deposit_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 }) } บาท</span>
                  </div>
                  <div className="flex justify-between text-xs font-bold">
                    <span>ช่องทางรับชำระ:</span>
                    <span className="font-black">{savedReservation.payment_method === 'cash' ? 'เงินสด' : 'โอนจ่าย SCB'}</span>
                  </div>
                  {savedReservation.note && <div className="text-[11px] font-bold">หมายเหตุ: {savedReservation.note}</div>}
                </div>
              </div>

              {savedReservation.slip_url && (
                <a href={savedReservation.slip_url} target="_blank" rel="noopener noreferrer" className="block text-center text-blue-700 font-bold underline text-[11px]">
                  เปิดดูสลิปเงินมัดจำจองที่แนบไว้
                </a>
              )}

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!receiptRef.current) return;
                    const res = await copyReceiptImage(receiptRef.current, {
                      summaryText: `ใบรับเงินมัดจำจองห้อง ${savedReservation.room_no} คุณ ${savedReservation.customer_name} จำนวน ${Number(savedReservation.deposit_amount || 0).toLocaleString()} บาท`,
                      category: 'room'
                    });
                    showToast(res.message, 'สำเร็จ');
                  }}
                  className="min-h-[42px] bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> คัดลอก
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!receiptRef.current) return;
                    const res = await shareReceiptImage(receiptRef.current, `reserve-${savedReservation.room_no}.png`, {
                      title: `ใบรับเงินจองห้อง ${savedReservation.room_no}`
                    });
                    if (res?.type !== 'cancelled' && res?.message) showToast(res.message, 'สำเร็จ');
                  }}
                  className="min-h-[42px] bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" /> แชร์
                </button>
                <button
                  type="button"
                  onClick={handlePrint80mm}
                  className="min-h-[42px] bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-200">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleCancelReservation}
                  className="min-h-[44px] bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" /> ยกเลิกการจอง
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onConvertToContract?.(room, savedReservation);
                  }}
                  className="min-h-[44px] bg-purple-700 hover:bg-purple-800 text-white rounded-xl font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <FileText className="w-4 h-4" /> ทำสัญญาเข้าอยู่
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block font-bold text-gray-700 mb-1">ชื่อ-นามสกุล ผู้จอง <span className="text-red-500">*</span></label>
                <input type="text" required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="ระบุชื่อ-นามสกุล" className="w-full px-3 py-2 text-base border border-gray-300 rounded-xl font-bold" />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">เบอร์มือถือ <span className="text-red-500">*</span></label>
                  <input type="tel" inputMode="tel" maxLength={10} pattern="0[0-9]{9}" required value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="เช่น 0812345678" className="w-full px-3 py-2 text-base border border-gray-300 rounded-xl font-mono font-bold" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">เลขบัตรประชาชน (ถ้ามี)</label>
                  <input type="text" inputMode="numeric" maxLength={13} value={citizenId} onChange={(e) => setCitizenId(e.target.value.replace(/\D/g, '').slice(0, 13))} placeholder="13 หลัก" className="w-full px-3 py-2 text-base border border-gray-300 rounded-xl font-mono" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">วันที่จอง</label>
                  <input type="date" value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} className="w-full px-3 py-2 text-base border border-gray-300 rounded-xl font-bold" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">กำหนดเข้าอยู่</label>
                  <input type="date" value={expectedMoveInDate} onChange={(e) => setExpectedMoveInDate(e.target.value)} className="w-full px-3 py-2 text-base border border-gray-300 rounded-xl font-bold" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">ประเภทกิจการ</label>
                  <input type="text" value={businessType} onChange={(e) => setBusinessType(e.target.value)} className="w-full px-3 py-2 text-base border border-gray-300 rounded-xl" />
                </div>
                <div>
                  <label className="block font-bold text-sky-900 mb-1">เงินมัดจำจอง (บาท)</label>
                  <input type="number" min="0" onFocus={(e) => e.target.select()} value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} className="w-full px-3 py-2 text-base border border-sky-300 rounded-xl font-black text-sky-950" />
                </div>
              </div>

              {(parseFloat(depositAmount) || 0) > 0 && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <label className={`min-h-[44px] flex items-center justify-center gap-1.5 p-2 rounded-xl border-2 font-bold cursor-pointer ${paymentMethod === 'cash' ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-gray-200'}`}>
                      <input type="radio" name="resvPay" value="cash" checked={paymentMethod === 'cash'} onChange={() => setPaymentMethod('cash')} className="hidden" />
                      <Banknote className="w-4 h-4" /><span>เงินสด</span>
                    </label>
                    <label className={`min-h-[44px] flex items-center justify-center gap-1.5 p-2 rounded-xl border-2 font-bold cursor-pointer ${paymentMethod === 'transfer_scb' ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-gray-200'}`}>
                      <input type="radio" name="resvPay" value="transfer_scb" checked={paymentMethod === 'transfer_scb'} onChange={() => setPaymentMethod('transfer_scb')} className="hidden" />
                      <CreditCard className="w-4 h-4" /><span>โอนจ่าย SCB</span>
                    </label>
                  </div>

                  {paymentMethod === 'transfer_scb' && (
                    <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-2.5 space-y-2">
                      <label className="min-h-[44px] flex flex-col items-center justify-center p-2 border-2 border-dashed border-blue-300 rounded-xl bg-white cursor-pointer">
                        <Upload className="w-4 h-4 text-blue-500 mb-1" />
                        <span className="font-bold text-blue-700">{slipFile ? slipFile.name : 'แตะเพื่อแนบสลิปมัดจำจอง'}</span>
                        <input type="file" accept="image/*" onChange={handleSlipSelect} className="hidden" />
                      </label>
                      {slipPreview && <img src={slipPreview} alt="พรีวิวสลิป" className="max-h-24 mx-auto rounded-lg border" />}
                    </div>
                  )}
                </>
              )}

              <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="หมายเหตุการจอง..." className="w-full px-3 py-2 text-base border border-gray-300 rounded-xl" />

              {error && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button type="button" onClick={onClose} className="min-h-[44px] py-2 bg-gray-100 rounded-xl font-bold cursor-pointer">ยกเลิก</button>
                <button type="submit" disabled={saving} className="min-h-[44px] py-2 bg-sky-700 hover:bg-sky-800 text-white rounded-xl font-black cursor-pointer disabled:opacity-50">
                  {saving ? 'กำลังบันทึก...' : 'บันทึกการจองห้อง'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
