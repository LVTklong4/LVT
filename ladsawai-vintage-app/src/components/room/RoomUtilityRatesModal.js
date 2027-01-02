'use client';

import React, { useState, useEffect } from 'react';
import { useRoom } from '@/context/RoomContext';
import { DEFAULT_ROOM_WATER_RATE, DEFAULT_ROOM_ELEC_RATE } from '@/config/roomRatesConfig';
import { X, Droplet, Zap, Check, AlertCircle, SlidersHorizontal } from 'lucide-react';

export default function RoomUtilityRatesModal({ isOpen, onClose }) {
  const { rooms, contracts, updateAllRoomUtilityRates, showToast } = useRoom();

  const [waterRate, setWaterRate] = useState(DEFAULT_ROOM_WATER_RATE);
  const [elecRate, setElecRate] = useState(DEFAULT_ROOM_ELEC_RATE);
  const [applyToActiveContracts, setApplyToActiveContracts] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const firstRoom = (rooms || [])[0];
    setWaterRate(Number(firstRoom?.water_rate ?? DEFAULT_ROOM_WATER_RATE));
    setElecRate(Number(firstRoom?.elec_rate ?? DEFAULT_ROOM_ELEC_RATE));
    setApplyToActiveContracts(true);
    setError('');
  }, [isOpen, rooms]);

  if (!isOpen) return null;

  const activeContractCount = (contracts || []).filter((c) => c.status === 'active').length;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const w = parseFloat(waterRate);
    const el = parseFloat(elecRate);
    if (!Number.isFinite(w) || w < 0 || !Number.isFinite(el) || el < 0) {
      setError('กรุณาระบุอัตราค่าน้ำและค่าไฟเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await updateAllRoomUtilityRates({
        waterRate: w,
        elecRate: el,
        applyToActiveContracts
      });
      showToast(
        `บันทึกอัตราใหม่แล้ว (น้ำ ${w.toLocaleString()} บ./หน่วย · ไฟ ${el.toLocaleString()} บ./หน่วย)`,
        'อัปเดตอัตราค่าน้ำ-ค่าไฟสำเร็จ'
      );
      onClose();
    } catch (err) {
      setError(err.message || 'บันทึกอัตราค่าน้ำ-ค่าไฟไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-purple-200 max-w-md w-full overflow-hidden">
        <div className="bg-gradient-to-r from-purple-900 to-indigo-900 px-5 py-4 text-white flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">ตั้งค่าอัตราค่าน้ำ-ค่าไฟมาตรฐาน</h3>
              <div className="text-[11px] text-purple-200">ระบบห้องเช่า ตลาดนัดลาดสวายวินเทจ</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="text-purple-200 hover:text-white p-1.5 rounded-lg cursor-pointer"
            aria-label="ปิด"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs text-gray-800">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 flex items-center gap-2 font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 bg-purple-50/70 p-3.5 rounded-xl border border-purple-100">
            <div>
              <label className="font-bold text-blue-950 mb-1.5 flex items-center gap-1">
                <Droplet className="w-3.5 h-3.5 text-blue-600" />
                <span>ค่าน้ำ (บาท/หน่วย)</span>
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                required
                onFocus={(e) => e.target.select()}
                value={waterRate}
                onChange={(e) => setWaterRate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-blue-200 rounded-lg bg-white font-black text-blue-950 text-base focus:ring-2 focus:ring-purple-500 focus:outline-none"
              />
              <span className="text-[10.5px] text-gray-500 mt-1 block">มาตรฐาน {DEFAULT_ROOM_WATER_RATE} บาท</span>
            </div>

            <div>
              <label className="font-bold text-amber-950 mb-1.5 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-amber-600" />
                <span>ค่าไฟ (บาท/หน่วย)</span>
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                required
                onFocus={(e) => e.target.select()}
                value={elecRate}
                onChange={(e) => setElecRate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-amber-200 rounded-lg bg-white font-black text-amber-950 text-base focus:ring-2 focus:ring-purple-500 focus:outline-none"
              />
              <span className="text-[10.5px] text-gray-500 mt-1 block">มาตรฐาน {DEFAULT_ROOM_ELEC_RATE} บาท</span>
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={applyToActiveContracts}
              onChange={(e) => setApplyToActiveContracts(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-purple-700 cursor-pointer shrink-0"
            />
            <div className="leading-relaxed">
              <div className="font-bold text-amber-950">
                อัปเดตสัญญาเช่าที่กำลังใช้งานอยู่ด้วย ({activeContractCount.toLocaleString()} สัญญา)
              </div>
              <div className="text-[11px] text-amber-900/80">
                มีผลกับการจดมิเตอร์และออกใบแจ้งหนี้รอบใหม่เท่านั้น ไม่เปลี่ยนแปลงยอดบิลเดือนเก่าที่ออกไปแล้ว
              </div>
            </div>
          </label>

          <div className="text-[11px] text-gray-500 leading-relaxed">
            ระบบจะอัปเดตอัตราพื้นฐานของห้องเช่าทั้งหมด <strong>{(rooms || []).length.toLocaleString()} ห้อง</strong> พร้อมกัน (ยังสามารถปรับแก้เฉพาะรายห้องได้ตลอดที่ปุ่มแก้ไขของแต่ละห้อง)
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[44px] px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'กำลังบันทึก...' : 'บันทึกอัตราทั้งหมด'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
