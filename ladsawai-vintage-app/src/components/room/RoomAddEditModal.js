'use client';

import React, { useState, useEffect } from 'react';
import { useRoom } from '@/context/RoomContext';
import { DEFAULT_ROOM_WATER_RATE, DEFAULT_ROOM_ELEC_RATE } from '@/config/roomRatesConfig';
import { X, Building, Check, Trash2, AlertCircle, Store } from 'lucide-react';

export default function RoomAddEditModal({ isOpen, onClose, editRoom = null }) {
  const { createRoom, updateRoom, deleteRoom, showConfirm, showToast } = useRoom();

  const [formData, setFormData] = useState({
    room_no: '',
    floor: 1,
    building: 'ตลาดนัดลาดสวายวินเทจ',
    container_size: '3 เมตร',
    room_type: 'ห้องเช่าขนาด 3 เมตร',
    rent_price: 3500,
    water_rate: DEFAULT_ROOM_WATER_RATE,
    elec_rate: DEFAULT_ROOM_ELEC_RATE,
    status: 'available',
    note: ''
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (editRoom) {
      setFormData({
        room_no: editRoom.room_no || '',
        floor: editRoom.floor || 1,
        building: editRoom.building || 'ตลาดนัดลาดสวายวินเทจ',
        container_size: editRoom.container_size || (editRoom.room_no >= '52/34-09' ? '6 เมตร' : '3 เมตร'),
        room_type: editRoom.room_type || 'ห้องเช่าขนาด 3 เมตร',
        rent_price: editRoom.rent_price || 3500,
        water_rate: editRoom.water_rate ?? DEFAULT_ROOM_WATER_RATE,
        elec_rate: editRoom.elec_rate ?? DEFAULT_ROOM_ELEC_RATE,
        status: editRoom.status || 'available',
        note: editRoom.note || ''
      });
    } else {
      setFormData({
        room_no: '52/34-',
        floor: 1,
        building: 'ตลาดนัดลาดสวายวินเทจ',
        container_size: '3 เมตร',
        room_type: 'ห้องเช่าขนาด 3 เมตร',
        rent_price: 3500,
        water_rate: 18,
        elec_rate: 8,
        status: 'available',
        note: ''
      });
    }
    setError('');
  }, [editRoom, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.room_no.trim()) {
      setError('กรุณาระบุหมายเลขห้องเช่า เช่น 52/34-01');
      return;
    }

    setLoading(true);
    setError('');

    try {
      if (editRoom) {
        await updateRoom(editRoom.id, formData);
      } else {
        await createRoom(formData);
      }
      onClose();
    } catch (err) {
      setError(err.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!editRoom) return;
    const ok = await showConfirm({
      title: 'ยืนยันการลบห้องเช่า',
      message: `ยืนยันการลบห้องเช่า ${editRoom.room_no}? หากมีสัญญาอยู่จะไม่สามารถกู้คืนได้`,
      confirmText: 'ลบห้องเช่า',
      isDanger: true
    });
    if (ok) {
      setLoading(true);
      await deleteRoom(editRoom.id);
      setLoading(false);
      showToast(`ลบห้องเช่า ${editRoom.room_no} เรียบร้อยแล้ว`, 'สำเร็จ');
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-purple-200 max-w-md w-full overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-900 to-indigo-900 px-5 py-4 text-white flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Store className="w-5 h-5 text-purple-300" />
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">
                {editRoom ? `แก้ไขข้อมูลห้องเช่า ${editRoom.room_no}` : 'เพิ่มห้องเช่าใหม่'}
              </h3>
              <div className="text-[10px] text-purple-200">ตลาดนัดลาดสวายวินเทจ</div>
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
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-700 mb-1">
                หมายเลขห้องเช่า <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.room_no}
                onChange={(e) => setFormData({ ...formData, room_no: e.target.value })}
                placeholder="เช่น 52/34-01"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none font-bold text-purple-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-700 mb-1">ขนาดห้องเช่า</label>
              <select
                value={formData.container_size}
                onChange={(e) => {
                  const sz = e.target.value;
                  const defRent = sz === '6 เมตร' ? 5000 : 3500;
                  setFormData({
                    ...formData,
                    container_size: sz,
                    room_type: `ห้องเช่าขนาด ${sz}`,
                    rent_price: defRent
                  });
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none text-gray-900 bg-white font-bold"
              >
                <option value="3 เมตร">ขนาด 3 เมตร</option>
                <option value="6 เมตร">ขนาด 6 เมตร</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-700 mb-1">ประเภท</label>
              <select
                value={formData.room_type}
                onChange={(e) => setFormData({ ...formData, room_type: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none text-gray-900 bg-white font-medium"
              >
                <option value="ห้องเช่าขนาด 3 เมตร">ห้องเช่าขนาด 3 เมตร</option>
                <option value="ห้องเช่าขนาด 6 เมตร">ห้องเช่าขนาด 6 เมตร</option>
                <option value="ห้องเช่าเพื่อการค้า">ห้องเช่าเพื่อการค้า</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-gray-700 mb-1">สถานะห้อง</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none text-gray-900 bg-white font-medium"
              >
                <option value="available">ว่าง</option>
                <option value="occupied">มีผู้เช่า</option>
                <option value="maintenance">ปิดซ่อมบำรุง</option>
                <option value="reserved">ติดจอง</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-gray-700 mb-1">
              ค่าเช่ารายเดือน (บาท) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              min="0"
              step="100"
              required
              onFocus={(e) => e.target.select()}
              value={formData.rent_price}
              onChange={(e) => setFormData({ ...formData, rent_price: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none font-bold text-purple-900 text-base"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 bg-purple-50/60 p-3 rounded-xl border border-purple-100">
            <div>
              <label className="block font-bold text-purple-950 mb-1">ค่าน้ำ (บาท/หน่วย)</label>
              <input
                type="number"
                min="0"
                step="1"
                onFocus={(e) => e.target.select()}
                value={formData.water_rate}
                onChange={(e) => setFormData({ ...formData, water_rate: e.target.value })}
                className="w-full px-3 py-1.5 border border-purple-200 rounded-lg bg-white font-semibold text-gray-900 text-base"
              />
              <span className="text-[10px] text-gray-500">มาตรฐาน {DEFAULT_ROOM_WATER_RATE} บาท</span>
            </div>
            <div>
              <label className="block font-bold text-purple-950 mb-1">ค่าไฟ (บาท/หน่วย)</label>
              <input
                type="number"
                min="0"
                step="0.5"
                onFocus={(e) => e.target.select()}
                value={formData.elec_rate}
                onChange={(e) => setFormData({ ...formData, elec_rate: e.target.value })}
                className="w-full px-3 py-1.5 border border-purple-200 rounded-lg bg-white font-semibold text-gray-900 text-base"
              />
              <span className="text-[10px] text-gray-500">มาตรฐาน {DEFAULT_ROOM_ELEC_RATE} บาท</span>
            </div>
          </div>

          <div>
            <label className="block font-bold text-gray-700 mb-1">หมายเหตุเพิ่มเติม</label>
            <textarea
              rows="2"
              value={formData.note}
              onChange={(e) => setFormData({ ...formData, note: e.target.value })}
              placeholder="ระบุสิ่งอำนวยความสะดวก หรือข้อมูลเพิ่มเติมเกี่ยวกับห้องเช่า..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none text-gray-900"
            />
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-between pt-3 border-t border-gray-200">
            {editRoom ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={loading}
                className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-700 font-bold rounded-lg transition-all flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                ลบห้อง
              </button>
            ) : <div />}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded-lg transition-all cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                {loading ? 'กำลังบันทึก...' : 'บันทึกห้องเช่า'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
