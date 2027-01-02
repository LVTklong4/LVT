'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X, Droplet, Zap, Camera, Check, AlertCircle, Lock, ChevronDown, ChevronUp, RotateCcw, Trash2 } from 'lucide-react';
import { useRoom } from '@/context/RoomContext';
import { DEFAULT_ROOM_WATER_RATE, DEFAULT_ROOM_ELEC_RATE } from '@/config/roomRatesConfig';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { extractMeterPhotos, getPreviousMeterValues } from '@/services/room/roomMeterPhotoService';
import RoomMeterPhotoInput from './RoomMeterPhotoInput';
import RoomMeterPhotoLightbox from './RoomMeterPhotoLightbox';

function getDefaultNextMonthDueDate(billingMonth) {
  const parts = String(billingMonth || '').split('-').map(Number);
  if (parts.length !== 2 || parts.some(Number.isNaN)) {
    const d = new Date();
    const next = new Date(d.getFullYear(), d.getMonth() + 1, 5);
    return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-05`;
  }
  const [y, m] = parts;
  const next = new Date(y, m, 5); // m is 1-based, so JS Date(y, m, 5) is 5th of next month
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-05`;
}

export default function RoomQuickMeterModal({
  isOpen,
  onClose,
  room,
  contract,
  reading,
  invoice,
  billingMonth
}) {
  const { meterReadings, saveMeterReading, updateMeterPhotos, generateInvoice, resetRoomMonthBilling, showToast, showConfirm } = useRoom();
  const { adminUser } = useAuthAdmin();

  const [waterPrevInput, setWaterPrevInput] = useState('0');
  const [elecPrevInput, setElecPrevInput] = useState('0');
  const [waterCurr, setWaterCurr] = useState('');
  const [elecCurr, setElecCurr] = useState('');
  const [meterReplacedMode, setMeterReplacedMode] = useState(false);

  const [dueDate, setDueDate] = useState('');
  const [commonFee, setCommonFee] = useState('0');
  const [otherFees, setOtherFees] = useState('0');
  const [discount, setDiscount] = useState('0');
  const [billNote, setBillNote] = useState('');
  const [showAdjustments, setShowAdjustments] = useState(false);

  const [waterPhotoUrl, setWaterPhotoUrl] = useState(null);
  const [elecPhotoUrl, setElecPhotoUrl] = useState(null);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);

  const prevInfo = useMemo(
    () => getPreviousMeterValues(meterReadings, room?.id, billingMonth, contract),
    [meterReadings, room?.id, billingMonth, contract]
  );

  const isInvoicePaidOrPartial = Boolean(
    invoice && (invoice.payment_status === 'paid' || invoice.payment_status === 'partial' || Number(invoice.paid_amount || 0) > 0)
  );

  useEffect(() => {
    if (!isOpen || !room) return;
    const photos = extractMeterPhotos(reading);
    setWaterPrevInput(String(prevInfo.prevWater));
    setElecPrevInput(String(prevInfo.prevElec));
    setWaterCurr(String(reading?.curr_water ?? prevInfo.prevWater));
    setElecCurr(String(reading?.curr_elec ?? prevInfo.prevElec));
    setMeterReplacedMode(false);

    const existingCommon = Number(invoice?.common_fee || 0);
    const existingOther = Number(invoice?.other_fees || 0);
    const existingDiscount = Number(invoice?.discount || 0);
    const existingNote = invoice?.note || '';

    setDueDate(invoice?.due_date || getDefaultNextMonthDueDate(billingMonth));
    setCommonFee(String(existingCommon));
    setOtherFees(String(existingOther));
    setDiscount(String(existingDiscount));
    setBillNote(existingNote);
    setShowAdjustments(Boolean(existingCommon > 0 || existingOther > 0 || existingDiscount > 0 || existingNote));

    setWaterPhotoUrl(photos.waterPhotoUrl);
    setElecPhotoUrl(photos.elecPhotoUrl);
    setError('');
  }, [isOpen, room, reading, invoice, billingMonth, prevInfo.prevWater, prevInfo.prevElec]);

  if (!isOpen || !room) return null;

  const effPrevWater = meterReplacedMode ? (parseFloat(waterPrevInput) || 0) : prevInfo.prevWater;
  const effPrevElec = meterReplacedMode ? (parseFloat(elecPrevInput) || 0) : prevInfo.prevElec;

  const waterRate = Number(contract?.water_rate ?? room?.water_rate ?? DEFAULT_ROOM_WATER_RATE);
  const elecRate = Number(contract?.elec_rate ?? room?.elec_rate ?? DEFAULT_ROOM_ELEC_RATE);
  const parsedWater = parseFloat(waterCurr);
  const parsedElec = parseFloat(elecCurr);
  const usedWater = Math.max(0, (Number.isNaN(parsedWater) ? effPrevWater : parsedWater) - effPrevWater);
  const usedElec = Math.max(0, (Number.isNaN(parsedElec) ? effPrevElec : parsedElec) - effPrevElec);
  const waterCost = Math.round(usedWater * waterRate * 100) / 100;
  const elecCost = Math.round(usedElec * elecRate * 100) / 100;
  const rentAmount = Number(contract?.rent_amount ?? room?.rent_price ?? 0);
  const numCommonFee = Math.max(0, parseFloat(commonFee) || 0);
  const numOtherFees = Math.max(0, parseFloat(otherFees) || 0);
  const numDiscount = Math.max(0, parseFloat(discount) || 0);
  const grandTotal = Math.max(0, rentAmount + waterCost + elecCost + numCommonFee + numOtherFees - numDiscount);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (isInvoicePaidOrPartial && reading?.id) {
        await updateMeterPhotos(reading.id, {
          water_photo_url: waterPhotoUrl,
          elec_photo_url: elecPhotoUrl
        });
        showToast(`อัปเดตรูปมิเตอร์ห้อง ${room.room_no} เรียบร้อยแล้ว`, 'สำเร็จ');
        onClose();
        return;
      }

      const wCurr = Number.isNaN(parsedWater) ? effPrevWater : parsedWater;
      const eCurr = Number.isNaN(parsedElec) ? effPrevElec : parsedElec;

      if (wCurr < effPrevWater || eCurr < effPrevElec) {
        setError('เลขมิเตอร์ครั้งนี้ต้องไม่น้อยกว่าเลขครั้งก่อน (หากเปลี่ยนตัวมิเตอร์ใหม่ กรุณาติ๊ก "เปลี่ยนตัวมิเตอร์ใหม่" เพื่อตั้งเลขเริ่มต้น)');
        setSaving(false);
        return;
      }

      const res = await saveMeterReading({
        room_id: room.id,
        contract_id: contract?.id || null,
        billing_month: billingMonth,
        prev_water: effPrevWater,
        curr_water: wCurr,
        water_rate: waterRate,
        prev_elec: effPrevElec,
        curr_elec: eCurr,
        elec_rate: elecRate,
        water_photo_url: waterPhotoUrl,
        elec_photo_url: elecPhotoUrl,
        recorded_by: adminUser?.name || adminUser?.email || 'Admin'
      });

      await generateInvoice({
        room_id: room.id,
        room_no: room.room_no || '',
        contract_id: contract?.id || null,
        billing_month: billingMonth,
        rent_amount: rentAmount,
        water_amount: waterCost,
        elec_amount: elecCost,
        common_fee: numCommonFee,
        other_fees: numOtherFees,
        discount: numDiscount,
        note: billNote.trim(),
        reading_id: res?.reading?.id || null,
        due_date: dueDate || getDefaultNextMonthDueDate(billingMonth)
      });

      showToast(`บันทึกมิเตอร์และออกใบแจ้งหนี้ห้อง ${room.room_no} เรียบร้อยแล้ว`, 'สำเร็จ');
      onClose();
    } catch (err) {
      setError(err?.message || 'บันทึกข้อมูลมิเตอร์ไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-4">
        <form
          onSubmit={handleSubmit}
          className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-amber-200 overflow-hidden flex flex-col max-h-[92dvh] text-gray-900"
        >
          <div className="bg-gradient-to-r from-amber-600 to-orange-600 px-4 py-3.5 text-white flex items-center justify-between shrink-0">
            <div>
              <h3 className="font-black text-sm sm:text-base flex items-center gap-2">
                <Camera className="w-4 h-4" />
                <span>จดมิเตอร์ & ถ่ายรูป · ห้อง {room.room_no}</span>
              </h3>
              <p className="text-[11px] text-amber-100">
                รอบบิล {billingMonth} · {contract?.tenant_name || 'ผู้เช่า'} ({prevInfo.sourceLabel})
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-white/15 cursor-pointer"
              aria-label="ปิด"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            {isInvoicePaidOrPartial ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <span>บิลรอบนี้มีการรับชำระเงินแล้ว ระบบล็อกตัวเลขมิเตอร์ไว้ สามารถถ่ายหรืออัปเดตรูปมิเตอร์เพิ่มเติมได้เท่านั้น</span>
              </div>
            ) : (
              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs cursor-pointer">
                <span className="font-bold text-slate-700 flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  <span>เปลี่ยนตัวมิเตอร์ใหม่ (ปลดล็อกแก้เลขครั้งก่อน)</span>
                </span>
                <input
                  type="checkbox"
                  checked={meterReplacedMode}
                  onChange={(e) => setMeterReplacedMode(e.target.checked)}
                  className="w-4 h-4 accent-amber-600 cursor-pointer"
                />
              </label>
            )}

            {/* Water Section */}
            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-3">
              <div className="flex items-center justify-between text-xs font-extrabold text-blue-900">
                <span className="flex items-center gap-1.5">
                  <Droplet className="w-4 h-4 text-blue-600" />
                  มิเตอร์น้ำประปา ({waterRate.toLocaleString()} บาท/หน่วย)
                </span>
                <span className="text-blue-700 font-black">
                  ใช้ {usedWater.toLocaleString()} หน่วย · {waterCost.toLocaleString()} บาท
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 mb-1">เลขครั้งก่อน</label>
                  <input
                    type="number"
                    step="0.1"
                    readOnly={!meterReplacedMode || isInvoicePaidOrPartial}
                    onFocus={(e) => e.target.select()}
                    value={meterReplacedMode ? waterPrevInput : prevInfo.prevWater}
                    onChange={(e) => setWaterPrevInput(e.target.value)}
                    className={`w-full px-3 py-2 text-base border rounded-xl font-bold ${
                      meterReplacedMode && !isInvoicePaidOrPartial
                        ? 'bg-white border-blue-400 text-blue-950'
                        : 'bg-gray-100 border-gray-200 text-gray-600'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-blue-900 mb-1">เลขครั้งนี้</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    disabled={isInvoicePaidOrPartial}
                    onFocus={(e) => e.target.select()}
                    value={waterCurr}
                    onChange={(e) => setWaterCurr(e.target.value)}
                    className="w-full px-3 py-2 text-base bg-white border border-blue-300 rounded-xl font-black text-blue-950 disabled:bg-gray-100"
                  />
                </div>
              </div>
              <RoomMeterPhotoInput
                label="รูปถ่ายหน้าปัดมิเตอร์น้ำประปา"
                meterType="water"
                roomNo={room.room_no}
                billingMonth={billingMonth}
                photoUrl={waterPhotoUrl}
                onChange={setWaterPhotoUrl}
                onPreview={() => setPreviewOpen(true)}
                onError={(msg) => setError(msg)}
              />
            </div>

            {/* Electric Section */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-3">
              <div className="flex items-center justify-between text-xs font-extrabold text-amber-900">
                <span className="flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-amber-600" />
                  มิเตอร์ไฟฟ้า ({elecRate.toLocaleString()} บาท/หน่วย)
                </span>
                <span className="text-amber-700 font-black">
                  ใช้ {usedElec.toLocaleString()} หน่วย · {elecCost.toLocaleString()} บาท
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 mb-1">เลขครั้งก่อน</label>
                  <input
                    type="number"
                    step="0.1"
                    readOnly={!meterReplacedMode || isInvoicePaidOrPartial}
                    onFocus={(e) => e.target.select()}
                    value={meterReplacedMode ? elecPrevInput : prevInfo.prevElec}
                    onChange={(e) => setElecPrevInput(e.target.value)}
                    className={`w-full px-3 py-2 text-base border rounded-xl font-bold ${
                      meterReplacedMode && !isInvoicePaidOrPartial
                        ? 'bg-white border-amber-400 text-amber-950'
                        : 'bg-gray-100 border-gray-200 text-gray-600'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-amber-900 mb-1">เลขครั้งนี้</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    disabled={isInvoicePaidOrPartial}
                    onFocus={(e) => e.target.select()}
                    value={elecCurr}
                    onChange={(e) => setElecCurr(e.target.value)}
                    className="w-full px-3 py-2 text-base bg-white border border-amber-300 rounded-xl font-black text-amber-950 disabled:bg-gray-100"
                  />
                </div>
              </div>
              <RoomMeterPhotoInput
                label="รูปถ่ายหน้าปัดมิเตอร์ไฟฟ้า"
                meterType="elec"
                roomNo={room.room_no}
                billingMonth={billingMonth}
                photoUrl={elecPhotoUrl}
                onChange={setElecPhotoUrl}
                onPreview={() => setPreviewOpen(true)}
                onError={(msg) => setError(msg)}
              />
            </div>

            {/* Optional Bill Adjustments (Due Date, Extra Fees, Discount, Note) */}
            {!isInvoicePaidOrPartial && (
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAdjustments((prev) => !prev)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-extrabold text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  <span>ตั้งค่าวันครบกำหนด / ค่าส่วนกลาง / ค่าใช้จ่ายอื่น / ส่วนลด</span>
                  {showAdjustments ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showAdjustments && (
                  <div className="p-3.5 pt-1 space-y-2.5 border-t border-gray-200 text-xs">
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">วันครบกำหนดชำระ</label>
                      <input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="w-full px-3 py-2 text-base bg-white border border-gray-300 rounded-xl font-bold text-gray-900"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">ค่าส่วนกลาง</label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          onFocus={(e) => e.target.select()}
                          value={commonFee}
                          onChange={(e) => setCommonFee(e.target.value)}
                          className="w-full px-2.5 py-2 text-base bg-white border border-gray-300 rounded-xl font-bold text-gray-900"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">ค่าปรับ/อื่นๆ</label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          onFocus={(e) => e.target.select()}
                          value={otherFees}
                          onChange={(e) => setOtherFees(e.target.value)}
                          className="w-full px-2.5 py-2 text-base bg-white border border-gray-300 rounded-xl font-bold text-gray-900"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-emerald-700 mb-1">ส่วนลด</label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          onFocus={(e) => e.target.select()}
                          value={discount}
                          onChange={(e) => setDiscount(e.target.value)}
                          className="w-full px-2.5 py-2 text-base bg-white border border-emerald-300 rounded-xl font-bold text-emerald-800"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">หมายเหตุบนใบแจ้งหนี้</label>
                      <input
                        type="text"
                        value={billNote}
                        onChange={(e) => setBillNote(e.target.value)}
                        placeholder="เช่น ค่าขยะ, ค่าปรับจ่ายล่าช้า, ส่วนลดพิเศษ..."
                        className="w-full px-3 py-2 text-base bg-white border border-gray-300 rounded-xl text-gray-900"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="rounded-xl bg-purple-50 border border-purple-200 p-3 flex items-center justify-between text-xs">
              <div>
                <div className="font-bold text-purple-900">ยอดสุทธิใบแจ้งหนี้รอบนี้</div>
                <div className="text-[10px] text-purple-700">กำหนดชำระ: {dueDate || getDefaultNextMonthDueDate(billingMonth)}</div>
              </div>
              <span className="text-base font-black text-purple-950 font-mono">
                {grandTotal.toLocaleString()} บาท
              </span>
            </div>

            {(reading || invoice) && !isInvoicePaidOrPartial && (
              <button
                type="button"
                disabled={saving || resetting}
                onClick={async () => {
                  const ok = await showConfirm({
                    title: 'ล้างข้อมูลมิเตอร์และใบแจ้งหนี้',
                    message: `ยืนยันล้างข้อมูลมิเตอร์และใบแจ้งหนี้ห้อง ${room.room_no} (รอบ ${billingMonth}) เพื่อย้อนกลับเป็นสถานะ "ยังไม่จดมิเตอร์"?`,
                    confirmText: 'ล้างข้อมูลรอบนี้',
                    isDanger: true
                  });
                  if (!ok) return;
                  setResetting(true);
                  setError('');
                  try {
                    await resetRoomMonthBilling({
                      roomId: room.id,
                      billingMonth,
                      invoiceId: invoice?.id || null,
                      reading: reading || null
                    });
                    showToast(`ล้างข้อมูลมิเตอร์และใบแจ้งหนี้ห้อง ${room.room_no} เรียบร้อยแล้ว`, 'สำเร็จ');
                    onClose();
                  } catch (err) {
                    setError(err?.message || 'ล้างข้อมูลมิเตอร์ไม่สำเร็จ');
                  } finally {
                    setResetting(false);
                  }
                }}
                className="w-full min-h-[44px] py-2 px-3 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>{resetting ? 'กำลังล้างข้อมูล...' : 'ล้างข้อมูลมิเตอร์และใบแจ้งหนี้รอบนี้ (จดใหม่)'}</span>
              </button>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div className="p-3.5 border-t border-gray-200 bg-gray-50 grid grid-cols-2 gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] py-2.5 bg-white hover:bg-gray-100 border border-gray-300 text-gray-700 rounded-xl text-sm font-bold cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-sm font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'กำลังบันทึก...' : isInvoicePaidOrPartial ? 'บันทึกรูปมิเตอร์' : 'บันทึกมิเตอร์'}</span>
            </button>
          </div>
        </form>
      </div>

      <RoomMeterPhotoLightbox
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        room={room}
        billingMonth={billingMonth}
        reading={{
          ...(reading || {}),
          billing_month: billingMonth,
          prev_water: effPrevWater,
          curr_water: Number.isNaN(parsedWater) ? effPrevWater : parsedWater,
          used_water: usedWater,
          water_amount: waterCost,
          prev_elec: effPrevElec,
          curr_elec: Number.isNaN(parsedElec) ? effPrevElec : parsedElec,
          used_elec: usedElec,
          elec_amount: elecCost,
          water_photo_url: waterPhotoUrl,
          elec_photo_url: elecPhotoUrl
        }}
      />
    </>
  );
}
