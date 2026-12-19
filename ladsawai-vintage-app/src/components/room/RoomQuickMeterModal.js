'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X, Droplet, Zap, Camera, Check, AlertCircle, Lock } from 'lucide-react';
import { useRoom } from '@/context/RoomContext';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { extractMeterPhotos, getPreviousMeterValues } from '@/services/room/roomMeterPhotoService';
import RoomMeterPhotoInput from './RoomMeterPhotoInput';
import RoomMeterPhotoLightbox from './RoomMeterPhotoLightbox';

export default function RoomQuickMeterModal({
  isOpen,
  onClose,
  room,
  contract,
  reading,
  invoice,
  billingMonth
}) {
  const { meterReadings, saveMeterReading, updateMeterPhotos, generateInvoice, showToast } = useRoom();
  const { adminUser } = useAuthAdmin();

  const [waterCurr, setWaterCurr] = useState('');
  const [elecCurr, setElecCurr] = useState('');
  const [waterPhotoUrl, setWaterPhotoUrl] = useState(null);
  const [elecPhotoUrl, setElecPhotoUrl] = useState(null);
  const [saving, setSaving] = useState(false);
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
    setWaterCurr(String(reading?.curr_water ?? prevInfo.prevWater));
    setElecCurr(String(reading?.curr_elec ?? prevInfo.prevElec));
    setWaterPhotoUrl(photos.waterPhotoUrl);
    setElecPhotoUrl(photos.elecPhotoUrl);
    setError('');
  }, [isOpen, room, reading, prevInfo.prevWater, prevInfo.prevElec]);

  if (!isOpen || !room) return null;

  const waterRate = Number(contract?.water_rate ?? room?.water_rate ?? 18);
  const elecRate = Number(contract?.elec_rate ?? room?.elec_rate ?? 8);
  const parsedWater = parseFloat(waterCurr);
  const parsedElec = parseFloat(elecCurr);
  const usedWater = Math.max(0, (Number.isNaN(parsedWater) ? prevInfo.prevWater : parsedWater) - prevInfo.prevWater);
  const usedElec = Math.max(0, (Number.isNaN(parsedElec) ? prevInfo.prevElec : parsedElec) - prevInfo.prevElec);
  const waterCost = Math.round(usedWater * waterRate * 100) / 100;
  const elecCost = Math.round(usedElec * elecRate * 100) / 100;
  const rentAmount = Number(contract?.rent_amount ?? room?.rent_price ?? 0);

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

      const wCurr = Number.isNaN(parsedWater) ? prevInfo.prevWater : parsedWater;
      const eCurr = Number.isNaN(parsedElec) ? prevInfo.prevElec : parsedElec;

      if (wCurr < prevInfo.prevWater || eCurr < prevInfo.prevElec) {
        setError('เลขมิเตอร์ครั้งนี้ต้องไม่น้อยกว่าเลขครั้งก่อน กรุณาตรวจสอบอีกครั้ง');
        setSaving(false);
        return;
      }

      const res = await saveMeterReading({
        room_id: room.id,
        contract_id: contract?.id || null,
        billing_month: billingMonth,
        prev_water: prevInfo.prevWater,
        curr_water: wCurr,
        water_rate: waterRate,
        prev_elec: prevInfo.prevElec,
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
        reading_id: res?.reading?.id || null,
        due_date: `${billingMonth}-05`
      });

      showToast(`บันทึกมิเตอร์และรูปถ่ายห้อง ${room.room_no} เรียบร้อยแล้ว`, 'สำเร็จ');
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

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {isInvoicePaidOrPartial && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <span>บิลรอบนี้มีการรับชำระเงินแล้ว ระบบล็อกตัวเลขมิเตอร์ไว้ สามารถถ่ายหรืออัปเดตรูปมิเตอร์เพิ่มเติมได้เท่านั้น</span>
              </div>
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
                    type="text"
                    readOnly
                    value={prevInfo.prevWater.toLocaleString()}
                    className="w-full px-3 py-2 text-base bg-gray-100 border border-gray-200 rounded-xl font-bold text-gray-600"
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
                    type="text"
                    readOnly
                    value={prevInfo.prevElec.toLocaleString()}
                    className="w-full px-3 py-2 text-base bg-gray-100 border border-gray-200 rounded-xl font-bold text-gray-600"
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

            <div className="rounded-xl bg-purple-50 border border-purple-200 p-3 flex items-center justify-between text-xs">
              <span className="font-bold text-purple-900">รวมค่าเช่า + ค่าน้ำ + ค่าไฟรอบนี้</span>
              <span className="text-base font-black text-purple-950 font-mono">
                {(rentAmount + waterCost + elecCost).toLocaleString()} บาท
              </span>
            </div>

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
          prev_water: prevInfo.prevWater,
          curr_water: Number.isNaN(parsedWater) ? prevInfo.prevWater : parsedWater,
          used_water: usedWater,
          water_amount: waterCost,
          prev_elec: prevInfo.prevElec,
          curr_elec: Number.isNaN(parsedElec) ? prevInfo.prevElec : parsedElec,
          used_elec: usedElec,
          elec_amount: elecCost,
          water_photo_url: waterPhotoUrl,
          elec_photo_url: elecPhotoUrl
        }}
      />
    </>
  );
}
