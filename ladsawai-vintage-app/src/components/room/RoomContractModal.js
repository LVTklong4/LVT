'use client';

import React, { useState, useEffect } from 'react';
import { useRoom } from '@/context/RoomContext';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { readThaiIdCard } from '@/services/smartcard/thaiIdCardService';
import { BANK_ACCOUNTS } from '@/config/bankConfig';
import {
  X,
  FileText,
  CreditCard,
  Printer,
  CheckCircle,
  AlertCircle,
  UserCheck,
  Building,
  Calendar,
  Lock,
  Zap,
  Droplet,
  Smartphone,
  Sparkles,
  Info,
  Package,
  Store
} from 'lucide-react';

export default function RoomContractModal({ isOpen, onClose, room, existingContract = null }) {
  const { createContract, terminateContract } = useRoom();
  const { adminUser } = useAuthAdmin();

  const [activeTab, setActiveTab] = useState('form'); // 'form' or 'print'
  const [smartCardLoading, setSmartCardLoading] = useState(false);
  const [smartCardStatus, setSmartCardStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [formData, setFormData] = useState({
    room_id: '',
    room_no: '',
    container_size: '3 เมตร',
    citizen_id: '',
    tenant_name: '',
    business_type: 'ค้าขายทั่วไป',
    phone: '',
    address: '',
    id_card_photo_url: '',
    start_date: new Date().toISOString().split('T')[0],
    end_date: '',
    rent_amount: 3500,
    deposit_amount: 3500,
    advance_rent: 3500,
    water_rate: 18,
    elec_rate: 8,
    init_water_meter: 0,
    init_elec_meter: 0,
    special_terms: 'ใช้สำหรับประกอบกิจการค้าขาย/เก็บสินค้าเพื่อการค้าเท่านั้น ห้ามใช้เป็นที่พักอาศัยหลับนอน และห้ามดัดแปลงโครงสร้างห้องเช่าโดยมิได้รับอนุญาต'
  });

  useEffect(() => {
    if (room) {
      const defaultSize = room.container_size || (room.room_no >= '52/34-09' ? '6 เมตร' : '3 เมตร');
      const defaultRent = room.rent_price || (defaultSize === '6 เมตร' ? 5000 : 3500);

      if (existingContract) {
        setFormData({
          room_id: room.id,
          room_no: room.room_no,
          container_size: existingContract.container_size || defaultSize,
          citizen_id: existingContract.citizen_id || '',
          tenant_name: existingContract.tenant_name || '',
          business_type: existingContract.business_type || 'ค้าขายทั่วไป',
          phone: existingContract.phone || '',
          address: existingContract.address || '',
          id_card_photo_url: existingContract.id_card_photo_url || '',
          start_date: existingContract.start_date || new Date().toISOString().split('T')[0],
          end_date: existingContract.end_date || '',
          rent_amount: existingContract.rent_amount || defaultRent,
          deposit_amount: existingContract.deposit_amount || defaultRent,
          advance_rent: existingContract.advance_rent || defaultRent,
          water_rate: existingContract.water_rate || room.water_rate || 18,
          elec_rate: existingContract.elec_rate || room.elec_rate || 8,
          init_water_meter: existingContract.init_water_meter || 0,
          init_elec_meter: existingContract.init_elec_meter || 0,
          special_terms: existingContract.special_terms || 'ใช้สำหรับประกอบกิจการค้าขาย/เก็บสินค้าเพื่อการค้าเท่านั้น ห้ามใช้เป็นที่พักอาศัยหลับนอน และห้ามดัดแปลงโครงสร้างห้องเช่าโดยมิได้รับอนุญาต'
        });
      } else {
        // Default 1-year contract end date
        const d = new Date();
        d.setFullYear(d.getFullYear() + 1);
        const endDateDefault = d.toISOString().split('T')[0];

        setFormData({
          room_id: room.id,
          room_no: room.room_no,
          container_size: defaultSize,
          citizen_id: '',
          tenant_name: '',
          business_type: 'ค้าขายทั่วไป',
          phone: '',
          address: '',
          id_card_photo_url: '',
          start_date: new Date().toISOString().split('T')[0],
          end_date: endDateDefault,
          rent_amount: defaultRent,
          deposit_amount: defaultRent,
          advance_rent: defaultRent,
          water_rate: room.water_rate || 18,
          elec_rate: room.elec_rate || 8,
          init_water_meter: 0,
          init_elec_meter: 0,
          special_terms: 'ใช้สำหรับประกอบกิจการค้าขาย/เก็บสินค้าเพื่อการค้าเท่านั้น ห้ามใช้เป็นที่พักอาศัยหลับนอน และห้ามดัดแปลงโครงสร้างห้องเช่าโดยมิได้รับอนุญาต'
        });
      }
    }
    setError('');
    setSmartCardStatus('');
    setActiveTab('form');
  }, [room, existingContract, isOpen]);

  if (!isOpen || !room) return null;

  // --- Smart Card Reader Handler ---
  const handleReadSmartCard = async () => {
    setSmartCardLoading(true);
    setSmartCardStatus('กำลังเชื่อมต่อเครื่องอ่านบัตรประชาชน...');
    setError('');

    try {
      const res = await readThaiIdCard({ allowDemoFallback: true });
      if (res.success && res.data) {
        const card = res.data;
        setFormData(prev => ({
          ...prev,
          citizen_id: card.citizen_id || prev.citizen_id,
          tenant_name: card.name_th || card.name_en || prev.tenant_name,
          address: card.address || prev.address,
          id_card_photo_url: card.photo_base64 || prev.id_card_photo_url
        }));
        setSmartCardStatus(`✅ อ่านบัตรสำเร็จ: ${card.name_th} (${card.citizen_id})`);
      } else {
        setError(res.error || 'ไม่สามารถอ่านบัตรได้ กรุณาเสียบบัตรให้แน่น');
      }
    } catch (err) {
      setError('เกิดข้อผิดพลาดในการเชื่อมต่อเครื่องอ่านบัตร: ' + err.message);
    } finally {
      setSmartCardLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.citizen_id.trim() || formData.citizen_id.length !== 13) {
      setError('กรุณากรอกเลขบัตรประชาชนให้ครบ 13 หลัก');
      return;
    }
    if (!formData.tenant_name.trim()) {
      setError('กรุณากรอกชื่อ-นามสกุล ผู้เช่า');
      return;
    }
    if (!formData.phone.trim()) {
      setError('กรุณากรอกเบอร์โทรศัพท์ติดต่อ');
      return;
    }

    setSaving(true);
    setError('');

    try {
      await createContract({
        ...formData,
        created_by: adminUser?.name || 'Admin'
      });
      setActiveTab('print');
    } catch (err) {
      setError(err.message || 'เกิดข้อผิดพลาดในการบันทึกสัญญา');
    } finally {
      setSaving(false);
    }
  };

  const handleTerminate = async () => {
    if (!existingContract) return;
    if (confirm(`ยืนยันการสิ้นสุดสัญญาห้องเช่า ${room.room_no} (${existingContract.tenant_name})? ห้องจะถูกเปลี่ยนเป็นสถานะ "ว่าง"`)) {
      setSaving(true);
      await terminateContract(existingContract.id, room.id);
      setSaving(false);
      onClose();
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4 animate-fade-in overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-purple-200 max-w-4xl w-full my-4 overflow-hidden flex flex-col max-h-[95vh]">
        {/* Header Bar */}
        <div className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950 px-5 py-3.5 text-white flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2">
            <Store className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">
                {existingContract ? `สัญญาเช่าห้องเช่า ${room.room_no} (ฉบับปัจจุบัน)` : `ทำสัญญาเช่าห้องเช่า ${room.room_no}`}
              </h3>
              <div className="text-[11px] text-purple-200">
                ห้องเช่าขนาด {formData.container_size} • ตลาดนัดลาดสวายวินเทจ
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Tab Switches */}
            <div className="bg-purple-950/80 p-0.5 rounded-lg border border-purple-700/60 flex items-center text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('form')}
                className={`px-3 py-1 rounded-md font-bold transition-all cursor-pointer ${
                  activeTab === 'form' ? 'bg-purple-600 text-white shadow-xs' : 'text-purple-300 hover:text-white'
                }`}
              >
                กรอกข้อมูล
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('print')}
                className={`px-3 py-1 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  activeTab === 'print' ? 'bg-purple-600 text-white shadow-xs' : 'text-purple-300 hover:text-white'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                พิมพ์สัญญา A4
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="text-purple-300 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 text-xs text-gray-800">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {activeTab === 'form' ? (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Smart Card Reader Trigger Box */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-purple-50 via-indigo-50 to-blue-50 border-2 border-dashed border-purple-300 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-md">
                    <UserCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-sm text-purple-950 flex items-center gap-1.5">
                      เครื่องอ่านบัตรประชาชน (Smart Card Reader)
                      <span className="text-[10px] bg-purple-200 text-purple-800 px-2 py-0.5 rounded-full font-bold">
                        Auto-Fill
                      </span>
                    </h4>
                    <p className="text-gray-600 text-[11px] mt-0.5">
                      เสียบบัตรประชาชนของผู้เช่า แล้วกดปุ่มเพื่อดึงข้อมูลชื่อและที่อยู่อัตโนมัติ
                    </p>
                    {smartCardStatus && (
                      <p className="text-emerald-700 font-bold text-[11px] mt-1">{smartCardStatus}</p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleReadSmartCard}
                  disabled={smartCardLoading}
                  className="w-full sm:w-auto px-4 py-2.5 bg-purple-700 hover:bg-purple-800 active:scale-95 text-white font-black rounded-xl shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                >
                  <CreditCard className="w-4 h-4 text-amber-300" />
                  <span>{smartCardLoading ? 'กำลังอ่านบัตร...' : '💳 เสียบบัตรประชาชน (อ่านข้อมูล)'}</span>
                </button>
              </div>

              {/* Room & Container Specs */}
              <div className="bg-purple-50/50 p-4 rounded-xl border border-purple-200 shadow-2xs space-y-3">
                <h4 className="font-extrabold text-purple-950 border-b border-purple-200/60 pb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Store className="w-4 h-4 text-purple-700" />
                    <span>ข้อมูลห้องเช่า</span>
                  </div>
                  <span className="text-xs bg-purple-700 text-white font-bold px-2.5 py-0.5 rounded-full">
                    {formData.room_no}
                  </span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">หมายเลขห้องเช่า</label>
                    <input
                      type="text"
                      readOnly
                      value={formData.room_no}
                      className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg font-mono font-bold text-purple-950 cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">ขนาดห้องเช่า</label>
                    <select
                      value={formData.container_size}
                      onChange={(e) => {
                        const sz = e.target.value;
                        const defPrice = sz === '6 เมตร' ? 5000 : 3500;
                        setFormData({
                          ...formData,
                          container_size: sz,
                          rent_amount: defPrice,
                          deposit_amount: defPrice,
                          advance_rent: defPrice
                        });
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none font-bold text-gray-900 bg-white"
                    >
                      <option value="3 เมตร">ขนาด 3 เมตร</option>
                      <option value="6 เมตร">ขนาด 6 เมตร</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">ประเภทสินค้า / ธุรกิจที่จำหน่าย</label>
                    <input
                      type="text"
                      value={formData.business_type}
                      onChange={(e) => setFormData({ ...formData, business_type: e.target.value })}
                      placeholder="เช่น ของชำ, เสื้อผ้า, คลังสินค้า"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none text-gray-900 font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* Tenant Details */}
              <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs space-y-3">
                <h4 className="font-extrabold text-gray-900 border-b pb-2 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-purple-600" />
                  ข้อมูลผู้เช่าห้องเช่า
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      เลขบัตรประชาชน (13 หลัก) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength="13"
                      required
                      value={formData.citizen_id}
                      onChange={(e) => setFormData({ ...formData, citizen_id: e.target.value.replace(/\D/g, '') })}
                      placeholder="1234567890123"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none font-mono text-gray-900 font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      ชื่อ-นามสกุล ผู้เช่า <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.tenant_name}
                      onChange={(e) => setFormData({ ...formData, tenant_name: e.target.value })}
                      placeholder="นาย/นาง/นางสาว สมชาย ใจดี"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none font-bold text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      เบอร์โทรศัพท์ <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="0812345678"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none font-bold text-gray-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">ที่อยู่ตามบัตรประชาชน</label>
                  <textarea
                    rows="2"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="บ้านเลขที่, หมู่, ตำบล, อำเภอ, จังหวัด, รหัสไปรษณีย์"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none text-gray-900"
                  />
                </div>
              </div>

              {/* Financial Terms & Deposit */}
              <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs space-y-3">
                <h4 className="font-extrabold text-gray-900 border-b pb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-purple-600" />
                    เงื่อนไขสัญญาเช่าและค่าใช้จ่ายพาณิชย์
                  </div>
                  <span className="text-[10px] text-purple-800 font-semibold bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200">
                    กำหนดชำระทุกวันที่ 5 ของเดือน
                  </span>
                </h4>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">วันเริ่มสัญญา</label>
                    <input
                      type="date"
                      required
                      value={formData.start_date}
                      onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                      className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-gray-900 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">วันสิ้นสุดสัญญา</label>
                    <input
                      type="date"
                      value={formData.end_date}
                      onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                      className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-gray-900 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-purple-950 mb-1">ค่าเช่ารายเดือน (บาท)</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={formData.rent_amount}
                      onChange={(e) => setFormData({ ...formData, rent_amount: e.target.value })}
                      className="w-full px-3 py-1.5 border border-purple-300 rounded-lg text-purple-950 font-black bg-purple-50/50"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-indigo-950 mb-1">เงินประกันความเสียหาย</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.deposit_amount}
                      onChange={(e) => setFormData({ ...formData, deposit_amount: e.target.value })}
                      className="w-full px-3 py-1.5 border border-indigo-200 rounded-lg text-indigo-950 font-bold bg-indigo-50/30"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 p-3 rounded-xl border border-gray-200">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">ค่าน้ำ (บาท/หน่วย)</label>
                    <input
                      type="number"
                      value={formData.water_rate}
                      onChange={(e) => setFormData({ ...formData, water_rate: e.target.value })}
                      className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-gray-900 font-semibold bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">ค่าไฟ (บาท/หน่วย)</label>
                    <input
                      type="number"
                      value={formData.elec_rate}
                      onChange={(e) => setFormData({ ...formData, elec_rate: e.target.value })}
                      className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-gray-900 font-semibold bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-blue-900 mb-1">เลขมิเตอร์น้ำตั้งต้น</label>
                    <input
                      type="number"
                      step="0.1"
                      value={formData.init_water_meter}
                      onChange={(e) => setFormData({ ...formData, init_water_meter: e.target.value })}
                      className="w-full px-3 py-1.5 border border-blue-200 rounded-lg text-blue-900 font-bold bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-amber-900 mb-1">เลขมิเตอร์ไฟตั้งต้น</label>
                    <input
                      type="number"
                      step="0.1"
                      value={formData.init_elec_meter}
                      onChange={(e) => setFormData({ ...formData, init_elec_meter: e.target.value })}
                      className="w-full px-3 py-1.5 border border-amber-200 rounded-lg text-amber-900 font-bold bg-white"
                    />
                  </div>
                </div>

                {/* Bank Account for Payment Notice (SCB) */}
                <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 flex items-center justify-between text-purple-900">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-purple-700 shrink-0" />
                    <div>
                      <span className="font-bold">บัญชีรับชำระค่าห้องเช่าตามสัญญา:</span>
                      <span className="ml-2 font-mono font-bold text-purple-950">
                        {BANK_ACCOUNTS.ROOM.bankName} {BANK_ACCOUNTS.ROOM.accountNo} ({BANK_ACCOUNTS.ROOM.accountName})
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] bg-purple-200 text-purple-900 px-2 py-0.5 rounded-full font-bold shrink-0">
                    เฉพาะห้องเช่า
                  </span>
                </div>
              </div>

              {/* Special Terms */}
              <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs space-y-2">
                <label className="block font-bold text-gray-700">ข้อตกลงและระเบียบตลาดเพิ่มเติม</label>
                <textarea
                  rows="2"
                  value={formData.special_terms}
                  onChange={(e) => setFormData({ ...formData, special_terms: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none text-gray-900"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between pt-3 border-t border-gray-200">
                {existingContract ? (
                  <button
                    type="button"
                    onClick={handleTerminate}
                    disabled={saving}
                    className="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-700 font-bold rounded-lg transition-all cursor-pointer border border-red-200"
                  >
                    ยกเลิกสัญญา / ย้ายออก
                  </button>
                ) : <div />}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded-lg transition-all cursor-pointer"
                  >
                    ปิด
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle className="w-4 h-4" />
                    {saving ? 'กำลังบันทึก...' : 'บันทึกสัญญาเช่า'}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            /* Printable Standard Commercial Container Shop Rental Agreement (A4) */
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-amber-50 p-3 rounded-xl border border-amber-200">
                <div className="flex items-center gap-2 text-amber-900 font-bold">
                  <Info className="w-4 h-4" />
                  <span>ตัวอย่างหนังสือสัญญาเช่าห้องเช่าเพื่อการค้า สำหรับสั่งพิมพ์ A4</span>
                </div>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-lg shadow-md flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Printer className="w-4 h-4" />
                  สั่งพิมพ์สัญญา (Print A4)
                </button>
              </div>

              {/* Standard Contract Paper Preview */}
              <div className="bg-white p-8 sm:p-12 rounded-xl shadow-lg border border-gray-300 max-w-2xl mx-auto text-gray-900 font-serif leading-relaxed text-[12.5px] print:shadow-none print:border-none print:p-0">
                <div className="text-center mb-6">
                  <h2 className="text-xl font-bold font-sans tracking-wide">หนังสือสัญญาเช่าห้องเช่า</h2>
                  <h3 className="text-sm font-bold font-sans text-purple-950 mt-0.5">
                    (ห้องเช่าเพื่อทำการค้าและประกอบกิจการ)
                  </h3>
                  <p className="text-xs text-gray-600 font-sans mt-0.5">
                    โครงการตลาดนัดลาดสวายวินเทจ เลขที่ 52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150
                  </p>
                  <p className="text-xs font-sans mt-1 font-bold text-gray-700">
                    เลขที่สัญญา: {existingContract?.contract_no || `RC-${formData.start_date.replace(/-/g, '').slice(0, 6)}-${formData.room_no.replace('/', '_')}`}
                  </p>
                </div>

                <div className="text-right mb-4">
                  ทำที่: <strong>ตลาดนัดลาดสวายวินเทจ</strong><br />
                  วันที่ทำสัญญา: <strong>{formData.start_date}</strong>
                </div>

                <p className="indent-8 mb-3">
                  สัญญาฉบับนี้ทำขึ้นระหว่าง <strong>ตลาดนัดลาดสวายวินเทจ (โดย นาย ทรงยศ ขอจุลช้วน)</strong> ตั้งอยู่เลขที่ 52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150 โทร. 092-869-7774 ซึ่งต่อไปในสัญญานี้เรียกว่า <strong>"ผู้ให้เช่า"</strong> ฝ่ายหนึ่ง กับ
                </p>
                <p className="indent-8 mb-3">
                  <strong>{formData.tenant_name || '....................................................................'}</strong> บัตรประจำตัวประชาชนเลขที่ <strong>{formData.citizen_id || '.............................................'}</strong> อยู่บ้านเลขที่ {formData.address || '................................................................................................................'} เบอร์โทรศัพท์ {formData.phone || '.........................'} ซึ่งต่อไปในสัญญานี้เรียกว่า <strong>"ผู้เช่า"</strong> อีกฝ่ายหนึ่ง
                </p>

                <p className="mb-2 font-bold font-sans text-sm text-gray-950">คู่สัญญาทั้งสองฝ่ายตกลงยินยอมทำสัญญามีข้อความดังต่อไปนี้:</p>

                <ol className="list-decimal list-inside space-y-2.5 mb-4">
                  <li>
                    <strong>ทรัพย์สินที่เช่า:</strong> ผู้ให้เช่าตกลงให้เช่า และผู้เช่าตกลงเช่าห้องเช่าหมายเลข <strong>{formData.room_no}</strong> ขนาด <strong>{formData.container_size}</strong> ตั้งอยู่ภายในพื้นที่ตลาดนัดลาดสวายวินเทจ
                  </li>
                  <li>
                    <strong>วัตถุประสงค์แห่งการเช่า:</strong> ผู้เช่าตกลงเช่าเพื่อใช้ในการ <strong>ประกอบกิจการ / ค้าขาย ({formData.business_type || 'สินค้าทั่วไป'}) / จัดเก็บสินค้าเพื่อการพาณิชย์เท่านั้น โดยห้ามมิให้ใช้เป็นที่พักอาศัยหลับนอนถาวรโดยเด็ดขาด</strong> และห้ามนำสิ่งของผิดกฎหมาย สารเสพติด วัตถุไวไฟ หรือของอันตรายเข้ามาในสถานที่เช่า
                  </li>
                  <li>
                    <strong>ระยะเวลาการเช่า:</strong> มีกำหนดเวลาเริ่มต้นตั้งแต่วันที่ <strong>{formData.start_date}</strong> ถึงวันที่ <strong>{formData.end_date || '........................'}</strong>
                  </li>
                  <li>
                    <strong>อัตราค่าเช่าและการชำระเงิน:</strong> ผู้เช่าตกลงชำระค่าเช่าในอัตราเดือนละ <strong>{parseFloat(formData.rent_amount || 0).toLocaleString()} บาท</strong> โดยกำหนดชำระล่วงหน้าภายในวันที่ 5 ของทุกเดือน โดยโอนเงินเข้าบัญชี <strong>{BANK_ACCOUNTS.ROOM.bankName} สาขาบิ๊กซี ลำลูกกา 2 เลขที่บัญชี {BANK_ACCOUNTS.ROOM.accountNo} ชื่อบัญชี {BANK_ACCOUNTS.ROOM.accountName}</strong>
                  </li>
                  <li>
                    <strong>เงินประกันและค่าเช่าล่วงหน้า:</strong> ในวันทำสัญญานี้ ผู้เช่าได้วางเงินประกันความเสียหายจำนวน <strong>{parseFloat(formData.deposit_amount || 0).toLocaleString()} บาท</strong> และค่าเช่าล่วงหน้าจำนวน <strong>{parseFloat(formData.advance_rent || 0).toLocaleString()} บาท</strong> รวมเป็นเงินทั้งสิ้น {((parseFloat(formData.deposit_amount) || 0) + (parseFloat(formData.advance_rent) || 0)).toLocaleString()} บาท เงินประกันนี้จะได้รับคืนเมื่อสิ้นสุดสัญญาและส่งมอบห้องเช่าคืนในสภาพเรียบร้อยปราศจากหนี้สินค้างชำระ
                  </li>
                  <li>
                    <strong>ค่าน้ำประปาและค่ากระแสไฟฟ้า:</strong> ผู้เช่าตกลงชำระค่าน้ำประปาในอัตราหน่วยละ <strong>{formData.water_rate} บาท</strong> (เลขมิเตอร์ตั้งต้น {formData.init_water_meter}) และค่ากระแสไฟฟ้าในอัตราหน่วยละ <strong>{formData.elec_rate} บาท</strong> (เลขมิเตอร์ตั้งต้น {formData.init_elec_meter}) ตามที่ใช้จริงในแต่ละเดือนตามมาตรวัด
                  </li>
                  <li>
                    <strong>การดูแลรักษาและห้ามดัดแปลงโครงสร้าง:</strong> ผู้เช่ามีหน้าที่ดูแลรักษาห้องเช่าให้อยู่ในสภาพสะอาดและเรียบร้อย <strong>ห้ามเจาะ ตัด ต่อเติม หรือดัดแปลงโครงสร้างห้องเช่า</strong> โดยไม่ได้รับความยินยอมเป็นลายลักษณ์อักษรจากผู้ให้เช่า
                  </li>
                  <li>
                    <strong>ความปลอดภัยและอัคคีภัย:</strong> ผู้เช่าต้องจัดให้มีถังดับเพลิงประจำห้องเช่า และดูแลความปลอดภัยของระบบไฟฟ้าภายในห้องเช่า ผู้ให้เช่าไม่ต้องรับผิดชอบในความสูญหายหรือเสียหายต่อสินค้าและทรัพย์สินของผู้เช่าไม่ว่าจากกรณีใดๆ
                  </li>
                  <li>
                    <strong>การผิดนัดและการบอกเลิกสัญญา:</strong> หากผู้เช่าผิดนัดไม่ชำระค่าเช่าหรือค่าน้ำ-ค่าไฟเกินกำหนด หรือฝ่าฝืนระเบียบของตลาด ผู้ให้เช่ามีสิทธิ์บอกเลิกสัญญา ตัดระบบน้ำ-ไฟ และเข้าครอบครองพื้นที่เช่าได้ทันที
                  </li>
                  <li>
                    <strong>การส่งมอบพื้นที่คืน:</strong> เมื่อสัญญาเช่าสิ้นสุดลง ผู้เช่าต้องขนย้ายทรัพย์สินและส่งมอบห้องเช่าคืนในสภาพเดิม หากละเลยเกินกว่า 7 วัน ผู้ให้เช่ามีสิทธิ์ขนย้ายทรัพย์สินออกโดยคิดค่าใช้จ่ายจากผู้เช่า
                  </li>
                </ol>

                <p className="indent-8 mb-6">
                  สัญญานี้ทำขึ้นเป็นสองฉบับมีข้อความถูกต้องตรงกัน ทั้งสองฝ่ายได้อ่านและเข้าใจข้อความโดยละเอียดแล้ว จึงได้ลงลายมือชื่อไว้เป็นสำคัญต่อหน้าพยาน
                </p>

                {/* Signature Block */}
                <div className="grid grid-cols-2 gap-8 text-center pt-6 font-sans">
                  <div className="space-y-1">
                    <p className="mb-8">ลงชื่อ......................................................ผู้ให้เช่า</p>
                    <p className="font-bold">( นาย ทรงยศ ขอจุลช้วน )</p>
                    <p className="text-[11px] text-gray-500">ตลาดนัดลาดสวายวินเทจ</p>
                  </div>
                  <div className="space-y-1">
                    <p className="mb-8">ลงชื่อ......................................................ผู้เช่า</p>
                    <p className="font-bold">( {formData.tenant_name || '........................................'} )</p>
                    <p className="text-[11px] text-gray-500">ผู้เช่าห้อง {formData.room_no}</p>
                  </div>
                  <div className="space-y-1 pt-4">
                    <p className="mb-8">ลงชื่อ......................................................พยาน</p>
                    <p>( ...................................................... )</p>
                  </div>
                  <div className="space-y-1 pt-4">
                    <p className="mb-8">ลงชื่อ......................................................พยาน</p>
                    <p>( ...................................................... )</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
