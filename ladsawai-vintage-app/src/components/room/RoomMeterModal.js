'use client';

import React, { useState, useEffect } from 'react';
import { useRoom } from '@/context/RoomContext';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import {
  X,
  Droplet,
  Zap,
  Calculator,
  CheckCircle,
  AlertCircle,
  FileText,
  Calendar
} from 'lucide-react';

export default function RoomMeterModal({ isOpen, onClose, room, contract, onGenerateInvoice }) {
  const { selectedMonth, meterReadings, saveMeterReading } = useRoom();
  const { adminUser } = useAuthAdmin();

  // Find existing reading for this room in selected month
  const existingReading = meterReadings.find(
    m => m.room_id === room?.id && m.billing_month === selectedMonth
  );

  // Find previous month reading
  const findPrevReading = () => {
    if (!room) return { water: 0, elec: 0 };
    // Find latest reading before selectedMonth
    const pastReadings = meterReadings
      .filter(m => m.room_id === room.id && m.billing_month < selectedMonth)
      .sort((a, b) => b.billing_month.localeCompare(a.billing_month));

    if (pastReadings.length > 0) {
      return {
        water: pastReadings[0].curr_water || 0,
        elec: pastReadings[0].curr_elec || 0
      };
    }

    // Fallback to contract initial meter
    if (contract) {
      return {
        water: contract.init_water_meter || 0,
        elec: contract.init_elec_meter || 0
      };
    }

    return { water: 0, elec: 0 };
  };

  const [formData, setFormData] = useState({
    billing_month: selectedMonth,
    prev_water: 0,
    curr_water: 0,
    water_rate: 18,
    prev_elec: 0,
    curr_elec: 0,
    elec_rate: 8,
    meter_photo_url: ''
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (room) {
      const prev = findPrevReading();
      if (existingReading) {
        setFormData({
          billing_month: existingReading.billing_month,
          prev_water: existingReading.prev_water,
          curr_water: existingReading.curr_water,
          water_rate: existingReading.water_rate,
          prev_elec: existingReading.prev_elec,
          curr_elec: existingReading.curr_elec,
          elec_rate: existingReading.elec_rate,
          meter_photo_url: existingReading.meter_photo_url || ''
        });
      } else {
        setFormData({
          billing_month: selectedMonth,
          prev_water: prev.water,
          curr_water: prev.water,
          water_rate: contract?.water_rate || room?.water_rate || 18,
          prev_elec: prev.elec,
          curr_elec: prev.elec,
          elec_rate: contract?.elec_rate || room?.elec_rate || 8,
          meter_photo_url: ''
        });
      }
    }
    setError('');
  }, [room, contract, selectedMonth, existingReading, isOpen]);

  if (!isOpen || !room) return null;

  const usedWater = Math.max(0, (parseFloat(formData.curr_water) || 0) - (parseFloat(formData.prev_water) || 0));
  const waterAmount = usedWater * (parseFloat(formData.water_rate) || 18);

  const usedElec = Math.max(0, (parseFloat(formData.curr_elec) || 0) - (parseFloat(formData.prev_elec) || 0));
  const elecAmount = usedElec * (parseFloat(formData.elec_rate) || 8);

  const totalUtilityAmount = waterAmount + elecAmount;

  const handleSave = async (autoInvoice = false) => {
    if (parseFloat(formData.curr_water) < parseFloat(formData.prev_water)) {
      setError('เลขมิเตอร์น้ำปัจจุบันต้องไม่น้อยกว่าเลขมิเตอร์ครั้งก่อน');
      return;
    }
    if (parseFloat(formData.curr_elec) < parseFloat(formData.prev_elec)) {
      setError('เลขมิเตอร์ไฟปัจจุบันต้องไม่น้อยกว่าเลขมิเตอร์ครั้งก่อน');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const savedReading = await saveMeterReading({
        room_id: room.id,
        contract_id: contract?.id || null,
        billing_month: formData.billing_month,
        prev_water: formData.prev_water,
        curr_water: formData.curr_water,
        water_rate: formData.water_rate,
        prev_elec: formData.prev_elec,
        curr_elec: formData.curr_elec,
        elec_rate: formData.elec_rate,
        meter_photo_url: formData.meter_photo_url,
        recorded_by: adminUser?.name || 'Admin'
      });

      if (autoInvoice && onGenerateInvoice) {
        onGenerateInvoice(savedReading.reading);
      } else {
        onClose();
      }
    } catch (err) {
      setError(err.message || 'เกิดข้อผิดพลาดในการบันทึกมิเตอร์');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-purple-200 max-w-lg w-full overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-900 to-indigo-900 px-5 py-4 text-white flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">
                จดมิเตอร์น้ำ-ไฟ ห้อง {room.room_no}
              </h3>
              <div className="text-[11px] text-purple-200">
                {contract?.tenant_name ? `ผู้เช่า: ${contract.tenant_name}` : 'ยังไม่มีสัญญาเช่า'} • ประจำเดือน {formData.billing_month}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-purple-300 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Water Meter Section */}
          <div className="p-3.5 bg-blue-50/70 rounded-xl border border-blue-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-blue-950 flex items-center gap-1.5 text-xs">
                <Droplet className="w-4 h-4 text-blue-600" />
                มิเตอร์น้ำประปา
              </span>
              <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full">
                หน่วยละ {formData.water_rate} บ.
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-gray-600 font-semibold mb-0.5 text-[11px]">เลขครั้งก่อน</label>
                <input
                  type="number"
                  step="0.1"
                  value={formData.prev_water}
                  onChange={(e) => setFormData({ ...formData, prev_water: e.target.value })}
                  className="w-full px-2 py-1.5 bg-white border border-blue-200 rounded-lg font-mono font-bold text-gray-700"
                />
              </div>
              <div>
                <label className="block text-blue-900 font-extrabold mb-0.5 text-[11px]">เลขครั้งนี้</label>
                <input
                  type="number"
                  step="0.1"
                  value={formData.curr_water}
                  onChange={(e) => setFormData({ ...formData, curr_water: e.target.value })}
                  className="w-full px-2 py-1.5 bg-white border-2 border-blue-400 rounded-lg font-mono font-black text-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-gray-600 font-semibold mb-0.5 text-[11px]">รวมค่าน้ำ</label>
                <div className="px-2 py-1.5 bg-blue-100/80 rounded-lg font-extrabold text-blue-950 font-mono text-right">
                  {waterAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บ.
                </div>
              </div>
            </div>
            <div className="text-[11px] text-blue-800 font-medium">
              ใช้ไป: <strong className="font-mono">{usedWater.toFixed(1)}</strong> หน่วย × {formData.water_rate} บ. = {waterAmount.toLocaleString()} บาท
            </div>
          </div>

          {/* Electricity Meter Section */}
          <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-amber-950 flex items-center gap-1.5 text-xs">
                <Zap className="w-4 h-4 text-amber-600" />
                มิเตอร์ไฟฟ้า
              </span>
              <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full">
                หน่วยละ {formData.elec_rate} บ.
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-gray-600 font-semibold mb-0.5 text-[11px]">เลขครั้งก่อน</label>
                <input
                  type="number"
                  step="0.1"
                  value={formData.prev_elec}
                  onChange={(e) => setFormData({ ...formData, prev_elec: e.target.value })}
                  className="w-full px-2 py-1.5 bg-white border border-amber-200 rounded-lg font-mono font-bold text-gray-700"
                />
              </div>
              <div>
                <label className="block text-amber-900 font-extrabold mb-0.5 text-[11px]">เลขครั้งนี้</label>
                <input
                  type="number"
                  step="0.1"
                  value={formData.curr_elec}
                  onChange={(e) => setFormData({ ...formData, curr_elec: e.target.value })}
                  className="w-full px-2 py-1.5 bg-white border-2 border-amber-400 rounded-lg font-mono font-black text-amber-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-gray-600 font-semibold mb-0.5 text-[11px]">รวมค่าไฟ</label>
                <div className="px-2 py-1.5 bg-amber-100/80 rounded-lg font-extrabold text-amber-950 font-mono text-right">
                  {elecAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บ.
                </div>
              </div>
            </div>
            <div className="text-[11px] text-amber-800 font-medium">
              ใช้ไป: <strong className="font-mono">{usedElec.toFixed(1)}</strong> หน่วย × {formData.elec_rate} บ. = {elecAmount.toLocaleString()} บาท
            </div>
          </div>

          {/* Grand Total Summary Box */}
          <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 flex items-center justify-between text-purple-950">
            <div>
              <span className="text-gray-600 text-[11px]">รวมค่าน้ำ + ค่าไฟเดือนนี้:</span>
              <div className="text-lg font-extrabold text-purple-900 font-mono">
                ฿{totalUtilityAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="text-right text-[11px] text-gray-600">
              ค่าเช่าห้อง: <strong>฿{(contract?.rent_amount || room.rent_price || 0).toLocaleString()}</strong><br />
              ยอดรวมบิลประมาณ: <strong className="text-purple-950">฿{(totalUtilityAmount + (contract?.rent_amount || room.rent_price || 0)).toLocaleString()}</strong>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded-lg transition-all cursor-pointer"
            >
              ปิด
            </button>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => handleSave(false)}
                disabled={saving}
                className="flex-1 sm:flex-none px-4 py-2 bg-gray-700 hover:bg-gray-800 text-white font-bold rounded-lg transition-all cursor-pointer disabled:opacity-50"
              >
                บันทึกมิเตอร์
              </button>
              <button
                type="button"
                onClick={() => handleSave(true)}
                disabled={saving}
                className="flex-1 sm:flex-none px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
              >
                <FileText className="w-4 h-4" />
                {saving ? 'กำลังบันทึก...' : 'บันทึก & ออกใบแจ้งหนี้'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
