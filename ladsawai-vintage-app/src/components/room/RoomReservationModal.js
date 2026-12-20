'use client';

import React, { useEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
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

  const handlePrint80mm = async () => {
    if (!receiptRef.current) return;
    const w = window.open('', '_blank', 'width=400,height=700');
    if (!w) return;
    try {
      const dataUrl = await toPng(receiptRef.current, { pixelRatio: 2, backgroundColor: '#ffffff' });
      w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>ใบรับเงินมัดจำจองห้อง</title>
        <style>@page{size:80mm auto;margin:3mm;}body{margin:0;padding:0;background:#fff;display:flex;justify-content:center;}
        img{width:74mm;max-width:100%;height:auto;display:block;}</style></head><body>
        <img src="${dataUrl}" onload="window.print()" /></body></html>`);
      w.document.close();
    } catch {
      w.close();
      showToast('ไม่สามารถพิมพ์ใบรับเงินจองได้', 'ข้อผิดพลาด', true);
    }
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

              <div ref={receiptRef} className="border border-gray-200 rounded-xl p-4 bg-white space-y-2.5">
                <div className="text-center space-y-0.5">
                  <img src="/logo.png" alt="โลโก้" className="w-12 h-12 mx-auto object-contain" />
                  <div className="font-black text-sm">ตลาดนัดลาดสวายวินเทจ</div>
                  <div className="text-[10px] text-gray-500">52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
                  <div className="font-black text-xs pt-1 text-sky-900">ใบรับเงินมัดจำจองห้องเช่า</div>
                </div>
                <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-[11px]">
                  <div className="flex justify-between"><span className="text-gray-500">วันที่จอง:</span><span className="font-bold">{formatThaiDate(savedReservation.booking_date)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">ห้องเช่า:</span><span className="font-bold font-mono">{savedReservation.room_no}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">ผู้จอง:</span><span className="font-bold">{savedReservation.customer_name}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">เบอร์โทร:</span><span className="font-mono font-bold">{savedReservation.phone}</span></div>
                  {savedReservation.expected_move_in_date && (
                    <div className="flex justify-between"><span className="text-gray-500">กำหนดเข้าอยู่:</span><span className="font-bold text-purple-800">{formatThaiDate(savedReservation.expected_move_in_date)}</span></div>
                  )}
                </div>
                <div className="border-t border-dashed border-gray-300 pt-2 space-y-1">
                  <div className="flex justify-between font-black text-sky-950 text-sm">
                    <span>ยอดเงินมัดจำจองห้อง:</span>
                    <span>{Number(savedReservation.deposit_amount || 0).toLocaleString()}.00 บาท</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-gray-600">
                    <span>ช่องทางรับชำระ:</span>
                    <span className="font-bold">{savedReservation.payment_method === 'cash' ? 'เงินสด' : 'โอนจ่าย SCB'}</span>
                  </div>
                  {savedReservation.note && <div className="text-[10px] text-gray-500">หมายเหตุ: {savedReservation.note}</div>}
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
