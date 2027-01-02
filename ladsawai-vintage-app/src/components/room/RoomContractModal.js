'use client';

import React, { useState, useEffect } from 'react';
import { useRoom } from '@/context/RoomContext';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { authFetch } from '@/lib/authFetch';
import { readThaiIdCard } from '@/services/smartcard/thaiIdCardService';
import { BANK_ACCOUNTS } from '@/config/bankConfig';
import { DEFAULT_ROOM_WATER_RATE, DEFAULT_ROOM_ELEC_RATE } from '@/config/roomRatesConfig';
import { printRoomContractA4, generateRoomContractHTML } from '@/services/room/roomContractPrintService';
import { copyTextReliable } from '@/services/room/roomContractExpiryService';
import { validateThaiId, validateThaiMobile } from '@/utils/thaiValidation';
import ThaiAddressPicker from './ThaiAddressPicker';
import RoomMoveInReceiptModal from './RoomMoveInReceiptModal';
import RoomMoveOutModal from './RoomMoveOutModal';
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
  Store,
  RefreshCw,
  Receipt,
  LogOut
} from 'lucide-react';

export default function RoomContractModal({
  isOpen,
  onClose,
  room,
  existingContract = null,
  autoRenew = false,
  reservation = null,
  quickExistingTenant = false
}) {
  const { createContract, terminateContract, meterReadings, fetchAllRoomData, showToast, showConfirm } = useRoom();
  const { adminUser } = useAuthAdmin();

  const [activeTab, setActiveTab] = useState('form'); // 'form' or 'print'
  const [smartCardLoading, setSmartCardLoading] = useState(false);
  const [smartCardStatus, setSmartCardStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [refreshingSigns, setRefreshingSigns] = useState(false);
  const [savedContractRecord, setSavedContractRecord] = useState(null);
  const [showMoveInReceipt, setShowMoveInReceipt] = useState(false);
  const [showMoveOutModal, setShowMoveOutModal] = useState(false);
  const [error, setError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isEditing, setIsEditing] = useState(!existingContract);
  const [isRenewing, setIsRenewing] = useState(false);
  const [isExistingTenantMode, setIsExistingTenantMode] = useState(Boolean(quickExistingTenant));
  const [showSignLinksModal, setShowSignLinksModal] = useState(false);
  const [noWitnessConfirmed, setNoWitnessConfirmed] = useState(false);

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
    water_rate: DEFAULT_ROOM_WATER_RATE,
    elec_rate: DEFAULT_ROOM_ELEC_RATE,
    init_water_meter: 0,
    init_elec_meter: 0,
    special_terms: 'ใช้สำหรับประกอบกิจการค้าขาย/เก็บสินค้าเพื่อการค้าเท่านั้น ห้ามใช้เป็นที่พักอาศัยหลับนอน และห้ามดัดแปลงโครงสร้างห้องเช่าโดยมิได้รับอนุญาต'
  });

  useEffect(() => {
    if (room) {
      const defaultSize = room.container_size || (room.room_no >= '52/34-09' ? '6 เมตร' : '3 เมตร');
      const defaultRent = room.rent_price || (defaultSize === '6 เมตร' ? 5000 : 3500);

      if (existingContract) {
        let nextStartDate = existingContract.start_date || new Date().toISOString().split('T')[0];
        let nextEndDate = existingContract.end_date || '';
        let initWater = existingContract.init_water_meter || 0;
        let initElec = existingContract.init_elec_meter || 0;
        if (autoRenew) {
          const baseEnd = existingContract.end_date
            ? new Date(`${String(existingContract.end_date).split('T')[0]}T00:00:00`)
            : new Date();
          const nextStart = new Date(baseEnd);
          nextStart.setDate(nextStart.getDate() + 1);
          const nextEnd = new Date(nextStart);
          nextEnd.setFullYear(nextEnd.getFullYear() + 1);
          nextEnd.setDate(nextEnd.getDate() - 1);
          nextStartDate = nextStart.toISOString().split('T')[0];
          nextEndDate = nextEnd.toISOString().split('T')[0];

          const latestReading = (meterReadings || [])
            .filter((r) => r.room_id === room.id)
            .sort((a, b) => String(b.billing_month || '').localeCompare(String(a.billing_month || '')))[0];
          if (latestReading) {
            initWater = Number(latestReading.curr_water ?? initWater);
            initElec = Number(latestReading.curr_elec ?? initElec);
          }
        }
        setFormData({
          room_id: room.id,
          room_no: room.room_no,
          container_size: existingContract.container_size || defaultSize,
          citizen_id: existingContract.citizen_id || '',
          tenant_name: existingContract.tenant_name || '',
          business_type: existingContract.business_type || 'ค้าขายทั่วไป',
          phone: existingContract.phone || '',
          email: existingContract.email || '',
          address: existingContract.address || '',
          id_card_photo_url: existingContract.id_card_photo_url || '',
          start_date: nextStartDate,
          end_date: nextEndDate,
          rent_amount: existingContract.rent_amount || defaultRent,
          deposit_amount: existingContract.deposit_amount || defaultRent,
          damage_deposit: existingContract.damage_deposit ?? existingContract.deposit_amount ?? defaultRent,
          advance_rent: existingContract.advance_rent || defaultRent,
          witness1_name: existingContract.witness1_name || '',
          witness2_name: existingContract.witness2_name || '',
          water_rate: existingContract.water_rate ?? room.water_rate ?? DEFAULT_ROOM_WATER_RATE,
          elec_rate: existingContract.elec_rate ?? room.elec_rate ?? DEFAULT_ROOM_ELEC_RATE,
          init_water_meter: initWater,
          init_elec_meter: initElec,
          special_terms: existingContract.special_terms || 'ใช้สำหรับประกอบกิจการค้าขาย/เก็บสินค้าเพื่อการค้าเท่านั้น ห้ามใช้เป็นที่พักอาศัยหลับนอน และห้ามดัดแปลงโครงสร้างห้องเช่าโดยมิได้รับอนุญาต'
        });
      } else {
        // Default 1-year contract end date (start from reservation move-in date if converting)
        const startIso = reservation?.expected_move_in_date || new Date().toISOString().split('T')[0];
        const d = new Date(`${startIso}T00:00:00`);
        d.setFullYear(d.getFullYear() + 1);
        d.setDate(d.getDate() - 1);
        const endDateDefault = d.toISOString().split('T')[0];

        setFormData({
          room_id: room.id,
          room_no: room.room_no,
          container_size: defaultSize,
          citizen_id: reservation?.citizen_id || '',
          tenant_name: reservation?.customer_name || '',
          business_type: reservation?.business_type || 'ค้าขายทั่วไป',
          phone: reservation?.phone || '',
          address: '',
          id_card_photo_url: '',
          start_date: startIso,
          end_date: endDateDefault,
          rent_amount: defaultRent,
          deposit_amount: defaultRent,
          advance_rent: defaultRent,
          water_rate: room.water_rate ?? DEFAULT_ROOM_WATER_RATE,
          elec_rate: room.elec_rate ?? DEFAULT_ROOM_ELEC_RATE,
          init_water_meter: 0,
          init_elec_meter: 0,
          special_terms: 'ใช้สำหรับประกอบกิจการค้าขาย/เก็บสินค้าเพื่อการค้าเท่านั้น ห้ามใช้เป็นที่พักอาศัยหลับนอน และห้ามดัดแปลงโครงสร้างห้องเช่าโดยมิได้รับอนุญาต'
        });
      }
    }
    setError('');
    setSmartCardStatus('');
    setIsRenewing(Boolean(autoRenew && existingContract));
    setIsEditing(!existingContract || Boolean(autoRenew && existingContract));
    setIsExistingTenantMode(
      Boolean(quickExistingTenant) || Boolean(existingContract && !String(existingContract.citizen_id || '').trim())
    );
    setSaveSuccess(false);
    setSavedContractRecord(existingContract || null);
    setShowMoveInReceipt(false);
    setShowMoveOutModal(false);
    setActiveTab('form');
    setSignLinks(null);
  }, [room, existingContract, isOpen, autoRenew, reservation, quickExistingTenant]);

  const [signLinks, setSignLinks] = useState(null);
  const [generatingLinks, setGeneratingLinks] = useState(false);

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
    if (!isEditing && !isRenewing && (existingContract?.id || saveSuccess)) {
      return;
    }
    const cleanCitizenId = String(formData.citizen_id || '').replace(/\D/g, '');
    if (cleanCitizenId.length > 0) {
      if (!validateThaiId(cleanCitizenId)) {
        setError('เลขบัตรประชาชนไม่ถูกต้อง (กรุณาตรวจสอบเลข 13 หลักตามสูตรกรมการปกครอง)');
        return;
      }
    } else if (!isExistingTenantMode) {
      setError('กรุณากรอกเลขบัตรประชาชน 13 หลัก (หรือสลับเป็น "โหมดผู้เช่าเดิม" หากต้องการข้ามขั้นตอนนี้ก่อน)');
      return;
    }
    if (!formData.tenant_name.trim()) {
      setError('กรุณากรอกชื่อ-นามสกุล ผู้เช่า');
      return;
    }
    if (!validateThaiMobile(formData.phone)) {
      setError('กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลัก ขึ้นต้นด้วย 0 (เช่น 0812345678)');
      return;
    }

    setSaving(true);
    setError('');
    setSaveSuccess(false);

    try {
      const activeEditId = !isRenewing ? (savedContractRecord?.id || existingContract?.id || null) : null;
      const res = await createContract({
        ...formData,
        existing_contract_id: activeEditId,
        renew_from_contract_id: isRenewing && existingContract?.id ? existingContract.id : null,
        reservation_id: !existingContract && reservation?.id ? reservation.id : null,
        created_by: adminUser?.name || 'Admin'
      });
      if (res?.contract) setSavedContractRecord(res.contract);
      setSaveSuccess(true);
      setIsEditing(false);
      setIsRenewing(false);
    } catch (err) {
      setError(err.message || 'เกิดข้อผิดพลาดในการบันทึกสัญญา');
    } finally {
      setSaving(false);
    }
  };

  const handleTerminate = async () => {
    if (!existingContract) return;
    const ok = await showConfirm({
      title: 'ยืนยันการสิ้นสุดสัญญา',
      message: `ยืนยันการสิ้นสุดสัญญาห้องเช่า ${room.room_no} (${existingContract.tenant_name})? ห้องจะถูกเปลี่ยนเป็นสถานะ "ว่าง"`,
      confirmText: 'สิ้นสุดสัญญา',
      isDanger: true
    });
    if (ok) {
      setSaving(true);
      await terminateContract(existingContract.id, room.id);
      setSaving(false);
      showToast(`สิ้นสุดสัญญาห้อง ${room.room_no} เรียบร้อยแล้ว`, 'สำเร็จ');
      onClose();
    }
  };

  const handleGenerateSignLinks = async () => {
    const targetContract = savedContractRecord || existingContract;
    if (!targetContract?.id) {
      showToast('กรุณาบันทึกสัญญาเช่าก่อนสร้างลิงก์เซ็นสัญญา', 'แจ้งเตือน', true);
      return;
    }
    setGeneratingLinks(true);
    try {
      const res = await authFetch('/api/room/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contractId: targetContract.id, contractSnapshot: targetContract })
      });
      const data = await res.json();
      if (!data.success) {
        showToast(data.error || 'สร้างลิงก์ไม่สำเร็จ', 'ข้อผิดพลาด', true);
        return;
      }
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      setSignLinks({
        lessorUrl: `${origin}/room-sign/${data.lessorToken}`,
        tenantUrl: `${origin}/room-sign/${data.tenantToken}`,
        witness1Url: `${origin}/room-sign/${data.witness1Token}`,
        witness2Url: `${origin}/room-sign/${data.witness2Token}`
      });
    } catch (e) {
      showToast('เกิดข้อผิดพลาดในการสร้างลิงก์', 'ข้อผิดพลาด', true);
    } finally {
      setGeneratingLinks(false);
    }
  };

  const handleCopyLink = async (url, label) => {
    const ok = await copyTextReliable(url);
    if (ok) {
      showToast(`คัดลอกลิงก์สำหรับ ${label} เรียบร้อยแล้ว`, 'คัดลอกสำเร็จ');
    } else {
      showToast('ไม่สามารถคัดลอกลิงก์ได้', 'ข้อผิดพลาด', true);
    }
  };

  const handleRefreshSignatureStatus = async () => {
    setRefreshingSigns(true);
    try {
      await fetchAllRoomData?.();
      showToast('อัปเดตสถานะการลงนามล่าสุดแล้ว', 'สำเร็จ');
    } finally {
      setRefreshingSigns(false);
    }
  };

  const handlePrint = () => {
    printRoomContractA4({
      ...(existingContract || {}),
      ...formData
    });
  };

  const hasAnySignature = Boolean(existingContract?.lessor_signature || existingContract?.tenant_signature);
  const isFullySigned = Boolean(existingContract?.lessor_signature && existingContract?.tenant_signature);
  const needsW1 = Boolean(formData.witness1_name?.trim() || existingContract?.witness1_name?.trim());
  const needsW2 = Boolean(formData.witness2_name?.trim() || existingContract?.witness2_name?.trim());
  const isAllRequiredSigned = Boolean(
    existingContract?.lessor_signature &&
    existingContract?.tenant_signature &&
    (!needsW1 || existingContract?.witness1_signature) &&
    (!needsW2 || existingContract?.witness2_signature)
  );
  const isFormLocked = !isRenewing && (Boolean((existingContract?.id || saveSuccess) && !isEditing) || hasAnySignature);

  const canRenew = (() => {
    if (!existingContract?.end_date) return false;
    const endDt = new Date(`${String(existingContract.end_date).split('T')[0]}T00:00:00`);
    if (isNaN(endDt.getTime())) return false;
    const diffDays = Math.ceil((endDt.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    return diffDays <= 90;
  })();

  const handleRenewContract = () => {
    const baseEnd = existingContract?.end_date ? new Date(`${String(existingContract.end_date).split('T')[0]}T00:00:00`) : new Date();
    const nextStart = new Date(baseEnd);
    nextStart.setDate(nextStart.getDate() + 1);
    const nextEnd = new Date(nextStart);
    nextEnd.setFullYear(nextEnd.getFullYear() + 1);
    nextEnd.setDate(nextEnd.getDate() - 1);

    const latestReading = (meterReadings || [])
      .filter((r) => r.room_id === room?.id)
      .sort((a, b) => String(b.billing_month || '').localeCompare(String(a.billing_month || '')))[0];

    setFormData(prev => ({
      ...prev,
      start_date: nextStart.toISOString().split('T')[0],
      end_date: nextEnd.toISOString().split('T')[0],
      init_water_meter: latestReading ? Number(latestReading.curr_water ?? prev.init_water_meter) : prev.init_water_meter,
      init_elec_meter: latestReading ? Number(latestReading.curr_elec ?? prev.init_elec_meter) : prev.init_elec_meter
    }));
    setIsRenewing(true);
    setIsEditing(true);
    setSaveSuccess(false);
    setActiveTab('form');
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
          {isRenewing && (
            <div className="mb-4 p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 flex items-center gap-2 font-bold">
              <Sparkles className="w-4 h-4 shrink-0 text-amber-600" />
              <span>โหมดต่อสัญญาเช่าฉบับใหม่ (1 ปี) — ระบบกรอกวันเริ่ม-วันสิ้นสุดรอบถัดไปให้อัตโนมัติ ตรวจสอบข้อมูลแล้วกดบันทึกเพื่อสร้างสัญญาใหม่</span>
            </div>
          )}
          {saveSuccess && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-800 flex items-center gap-2 font-bold">
              <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>
                บันทึกข้อมูลผู้เช่าเรียบร้อยแล้ว! สามารถปิดหน้าต่างไปจดมิเตอร์ ออกใบแจ้งหนี้ และรับชำระรายเดือนได้ทันที (หรือกด &quot;✍️ ทำสัญญา&quot; หากต้องการส่งลงนามออนไลน์)
              </span>
            </div>
          )}

          {activeTab === 'form' ? (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Mode Switch: Existing Tenant (Flexible) vs New Full Contract */}
              {!hasAnySignature && (
                <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="space-y-0.5">
                    <div className="font-extrabold text-amber-950 text-xs">
                      {isExistingTenantMode
                        ? 'โหมดผู้เช่าเดิม (เช่าอยู่แล้ว — ข้ามขั้นตอนลงนามและเลขบัตรฯ ก่อนได้)'
                        : 'โหมดทำสัญญาใหม่เต็มรูปแบบ (บังคับกรอกเลขบัตรประชาชน 13 หลัก)'}
                    </div>
                    <p className="text-[11px] text-amber-800">
                      {isExistingTenantMode
                        ? 'กรอกเฉพาะชื่อผู้เช่า เบอร์โทร ค่าเช่า และวันสัญญา เพื่อเริ่มออกใบแจ้งหนี้และรับชำระรายเดือนได้ทันที'
                        : 'เหมาะสำหรับผู้เช่ารายใหม่ที่ต้องการออกสัญญา A4 และส่งลิงก์ลงนามออนไลน์'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsExistingTenantMode(true)}
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                        isExistingTenantMode
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'bg-white text-amber-900 border border-amber-300 hover:bg-amber-100'
                      }`}
                    >
                      ผู้เช่าเดิม (ข้ามสัญญา)
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsExistingTenantMode(false)}
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                        !isExistingTenantMode
                          ? 'bg-purple-700 text-white shadow-xs'
                          : 'bg-white text-purple-900 border border-purple-300 hover:bg-purple-50'
                      }`}
                    >
                      ทำสัญญาใหม่
                    </button>
                  </div>
                </div>
              )}

              <fieldset disabled={isFormLocked} className="space-y-5">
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

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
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
                          damage_deposit: defPrice,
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
                    <label className="block font-bold text-gray-700 mb-1">ประเภทสินค้า</label>
                    <input
                      type="text"
                      value={formData.business_type}
                      onChange={(e) => setFormData({ ...formData, business_type: e.target.value })}
                      placeholder="เช่น ของชำ, เสื้อผ้า"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none text-gray-900 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">ค่าน้ำ : หน่วย</label>
                    <input
                      type="number"
                      min="0"
                      onFocus={(e) => e.target.select()}
                      value={formData.water_rate}
                      onChange={(e) => setFormData({ ...formData, water_rate: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 font-semibold bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">ค่าไฟ : หน่วย</label>
                    <input
                      type="number"
                      min="0"
                      onFocus={(e) => e.target.select()}
                      value={formData.elec_rate}
                      onChange={(e) => setFormData({ ...formData, elec_rate: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 font-semibold bg-white"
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
                      เลขบัตรประชาชน (13 หลัก){' '}
                      {isExistingTenantMode ? (
                        <span className="text-[10px] font-semibold text-amber-700">(เว้นว่างได้ เติมภายหลัง)</span>
                      ) : (
                        <span className="text-red-500">*</span>
                      )}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={13}
                      required={!isExistingTenantMode}
                      value={formData.citizen_id}
                      onChange={(e) => setFormData({ ...formData, citizen_id: e.target.value.replace(/\D/g, '').slice(0, 13) })}
                      placeholder={isExistingTenantMode ? 'ไม่บังคับสำหรับผู้เช่าเดิม' : '1234567890123'}
                      className={`w-full px-3 py-2 text-base sm:text-xs border rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none font-mono text-gray-900 font-bold ${
                        formData.citizen_id.length === 13
                          ? validateThaiId(formData.citizen_id)
                            ? 'border-emerald-400 bg-emerald-50/40'
                            : 'border-red-400 bg-red-50/40'
                          : 'border-gray-300'
                      }`}
                    />
                    {formData.citizen_id.length === 13 && !validateThaiId(formData.citizen_id) && (
                      <p className="text-[11px] text-red-600 font-bold mt-1">เลขบัตรประชาชนไม่ถูกต้อง</p>
                    )}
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
                      className="w-full px-3 py-2 text-base sm:text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none font-bold text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      เบอร์โทรศัพท์ <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      maxLength={10}
                      pattern="0[0-9]{9}"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                      placeholder="เช่น 0812345678"
                      className={`w-full px-3 py-2 text-base sm:text-xs border rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none font-bold text-gray-900 ${
                        formData.phone.length > 0 && !validateThaiMobile(formData.phone)
                          ? 'border-red-400 bg-red-50/40'
                          : 'border-gray-300'
                      }`}
                    />
                    {formData.phone.length > 0 && !validateThaiMobile(formData.phone) && (
                      <p className="text-[11px] text-red-600 font-bold mt-1">กรอกเบอร์มือถือ 10 หลัก ขึ้นต้นด้วย 0</p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">อีเมล (กรณีมี)</label>
                  <input
                    type="email"
                    value={formData.email || ''}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="example@email.com (ไม่บังคับ)"
                    className="w-full px-3 py-2 text-base sm:text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none text-gray-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">ที่อยู่ตามบัตรประชาชน</label>
                  <ThaiAddressPicker
                    value={formData.address}
                    onChange={(val) => setFormData({ ...formData, address: val })}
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

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">วันเริ่มสัญญา</label>
                    <input
                      type="date"
                      required
                      value={formData.start_date}
                      onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-gray-900 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">วันสิ้นสุดสัญญา</label>
                    <input
                      type="date"
                      value={formData.end_date}
                      onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-gray-900 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-purple-950 mb-1">ค่าเช่า : เดือน</label>
                    <input
                      type="number"
                      min="0"
                      onFocus={(e) => e.target.select()}
                      required
                      value={formData.rent_amount}
                      onChange={(e) => setFormData({ ...formData, rent_amount: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-purple-300 rounded-lg text-purple-950 font-black bg-purple-50/50"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-indigo-950 mb-1">เงินประกันสัญญา</label>
                    <input
                      type="number"
                      min="0"
                      onFocus={(e) => e.target.select()}
                      value={formData.advance_rent}
                      onChange={(e) => setFormData({ ...formData, advance_rent: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-indigo-200 rounded-lg text-indigo-950 font-bold bg-indigo-50/30"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-indigo-950 mb-1">เงินประกันความเสียหาย</label>
                    <input
                      type="number"
                      min="0"
                      onFocus={(e) => e.target.select()}
                      value={formData.deposit_amount}
                      onChange={(e) => setFormData({ ...formData, deposit_amount: e.target.value, damage_deposit: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-indigo-200 rounded-lg text-indigo-950 font-bold bg-indigo-50/30"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 p-3 rounded-xl border border-gray-200">
                  <div>
                    <label className="block font-bold text-blue-900 mb-1">เลขมิเตอร์น้ำตั้งต้น</label>
                    <input
                      type="number"
                      step="0.1"
                      onFocus={(e) => e.target.select()}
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
                      onFocus={(e) => e.target.select()}
                      value={formData.init_elec_meter}
                      onChange={(e) => setFormData({ ...formData, init_elec_meter: e.target.value })}
                      className="w-full px-3 py-1.5 border border-amber-200 rounded-lg text-amber-900 font-bold bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">ชื่อ-สกุล พยาน 1 (กรณีมี)</label>
                    <input
                      type="text"
                      value={formData.witness1_name || ''}
                      onChange={(e) => setFormData({ ...formData, witness1_name: e.target.value })}
                      placeholder="ระบุชื่อ-สกุล พยาน 1"
                      className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-gray-900 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">ชื่อ-สกุล พยาน 2 (กรณีมี)</label>
                    <input
                      type="text"
                      value={formData.witness2_name || ''}
                      onChange={(e) => setFormData({ ...formData, witness2_name: e.target.value })}
                      placeholder="ระบุชื่อ-สกุล พยาน 2"
                      className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-gray-900 bg-white"
                    />
                  </div>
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
              </fieldset>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-200">
                <div className="flex items-center gap-2 flex-wrap">
                  {existingContract && !isRenewing && (
                    <button
                      type="button"
                      onClick={() => setShowMoveOutModal(true)}
                      disabled={saving}
                      className="min-h-[40px] px-3.5 py-2 bg-red-50 hover:bg-red-100 text-red-700 font-bold rounded-lg transition-all cursor-pointer border border-red-200 inline-flex items-center gap-1.5"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>แจ้งย้ายออก / คืนเงินประกัน</span>
                    </button>
                  )}
                  {(savedContractRecord?.id || existingContract?.id) && (
                    <button
                      type="button"
                      onClick={() => setShowMoveInReceipt(true)}
                      className="min-h-[40px] px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold rounded-lg transition-all cursor-pointer border border-amber-300 inline-flex items-center gap-1.5"
                    >
                      <Receipt className="w-4 h-4 text-amber-700" />
                      <span>ใบเสร็จเงินประกัน</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded-lg transition-all cursor-pointer"
                  >
                    ปิด
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('print')}
                    className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{hasAnySignature ? 'พิมพ์สัญญา' : 'ดูสัญญา'}</span>
                  </button>
                  {(existingContract?.id || saveSuccess) && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSignLinksModal(true);
                        handleGenerateSignLinks();
                      }}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-md cursor-pointer"
                    >
                      <span>✍️ ทำสัญญา</span>
                    </button>
                  )}
                  {(!hasAnySignature || isRenewing) && (
                    (existingContract?.id || saveSuccess) && !isEditing && !isRenewing ? (
                      <button
                        key="btn-edit-contract"
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSaveSuccess(false);
                          setIsEditing(true);
                        }}
                        className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-md cursor-pointer"
                      >
                        <span>แก้ไข</span>
                      </button>
                    ) : (
                      <button
                        key="btn-submit-contract"
                        type="submit"
                        disabled={saving}
                        className="px-5 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle className="w-4 h-4" />
                        {saving ? 'กำลังบันทึก...' : isRenewing ? 'บันทึกสัญญาฉบับใหม่' : (existingContract?.id || saveSuccess ? 'บันทึกการแก้ไข' : 'บันทึกข้อมูล')}
                      </button>
                    )
                  )}
                </div>
              </div>
            </form>
          ) : (
            /* Printable Standard Commercial Container Shop Rental Agreement (A4) */
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-amber-50 p-3 rounded-xl border border-amber-200">
                <div className="flex items-center gap-2 text-amber-900 font-bold">
                  <Info className="w-4 h-4 shrink-0" />
                  <span>สัญญาเช่าห้องตลาดนัดลาดสวายวินเทจ (3 หน้า A4 · ข้อ 1–12)</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('form')}
                    className="px-3 py-2 bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 font-bold rounded-lg cursor-pointer"
                  >
                    ← กลับหน้าข้อมูล
                  </button>
                  {canRenew && (
                    <button
                      type="button"
                      onClick={handleRenewContract}
                      className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg shadow-md flex items-center gap-1.5 cursor-pointer active:scale-95"
                    >
                      <span>🔄 ต่อสัญญา</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!isAllRequiredSigned}
                    onClick={handlePrint}
                    title={isAllRequiredSigned ? 'สั่งพิมพ์สัญญา (Print A4)' : 'พิมพ์ได้เฉพาะเมื่อลงนามครบทุกฝ่ายแล้วเท่านั้น'}
                    className={`px-4 py-2 font-bold rounded-lg shadow-md flex items-center gap-1.5 transition-all ${
                      isAllRequiredSigned
                        ? 'bg-purple-700 hover:bg-purple-800 text-white cursor-pointer active:scale-95'
                        : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                    }`}
                  >
                    <Printer className="w-4 h-4" />
                    สั่งพิมพ์สัญญา (Print A4)
                  </button>
                </div>
              </div>

              {/* Standard Contract Paper Preview (Exact A4 3-Page Match) */}
              <iframe
                srcDoc={generateRoomContractHTML({
                  ...(existingContract || {}),
                  ...formData
                })}
                title="พรีวิวสัญญาเช่าห้องตลาดนัดลาดสวายวินเทจ"
                className="w-full h-[65vh] bg-white rounded-xl border border-gray-300 shadow-sm"
              />
            </div>
          )}
        </div>
      </div>

      {/* Dedicated Sign Links Modal */}
      {showSignLinksModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-emerald-200 overflow-hidden">
            <div className="bg-emerald-700 px-5 py-3.5 text-white flex items-center justify-between">
              <div>
                <h4 className="font-black text-base">✍️ ลิงก์ส่งลงนามสัญญาเช่า</h4>
                <p className="text-xs text-emerald-100">ห้อง {formData.room_no} · {formData.tenant_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSignLinksModal(false)}
                className="p-1 rounded-lg hover:bg-emerald-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {generatingLinks ? (
                <div className="py-8 text-center font-bold text-emerald-700">กำลังสร้างลิงก์ลงนาม...</div>
              ) : signLinks ? (
                <>
                  <div className="flex items-center justify-between gap-2 bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                    <div className="truncate">
                      <span className="font-bold text-purple-800">ผู้ให้เช่า:</span>{' '}
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold mr-1 ${existingContract?.lessor_signature ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-800'}`}>
                        {existingContract?.lessor_signature ? 'เซ็นแล้ว ✓' : 'รอลงนาม'}
                      </span>
                      <span className="text-gray-600">{signLinks.lessorUrl}</span>
                    </div>
                    <button type="button" onClick={() => handleCopyLink(signLinks.lessorUrl, 'ผู้ให้เช่า')} className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-md shrink-0 cursor-pointer">คัดลอก</button>
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                    <div className="truncate">
                      <span className="font-bold text-emerald-800">ผู้เช่า:</span>{' '}
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold mr-1 ${existingContract?.tenant_signature ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-800'}`}>
                        {existingContract?.tenant_signature ? 'เซ็นแล้ว ✓' : 'รอลงนาม'}
                      </span>
                      <span className="text-gray-600">{signLinks.tenantUrl}</span>
                    </div>
                    <button type="button" onClick={() => handleCopyLink(signLinks.tenantUrl, 'ผู้เช่า')} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-md shrink-0 cursor-pointer">คัดลอก</button>
                  </div>
                  {!noWitnessConfirmed && formData.witness1_name?.trim() && (
                    <div className="flex items-center justify-between gap-2 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                      <div className="truncate">
                        <span className="font-bold text-amber-800">พยาน 1 ({formData.witness1_name}):</span>{' '}
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold mr-1 ${existingContract?.witness1_signature ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-800'}`}>
                          {existingContract?.witness1_signature ? 'เซ็นแล้ว ✓' : 'รอลงนาม'}
                        </span>
                        <span className="text-gray-600">{signLinks.witness1Url}</span>
                      </div>
                      <button type="button" onClick={() => handleCopyLink(signLinks.witness1Url, 'พยาน 1')} className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-md shrink-0 cursor-pointer">คัดลอก</button>
                    </div>
                  )}
                  {!noWitnessConfirmed && formData.witness2_name?.trim() && (
                    <div className="flex items-center justify-between gap-2 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                      <div className="truncate">
                        <span className="font-bold text-amber-800">พยาน 2 ({formData.witness2_name}):</span>{' '}
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold mr-1 ${existingContract?.witness2_signature ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-800'}`}>
                          {existingContract?.witness2_signature ? 'เซ็นแล้ว ✓' : 'รอลงนาม'}
                        </span>
                        <span className="text-gray-600">{signLinks.witness2Url}</span>
                      </div>
                      <button type="button" onClick={() => handleCopyLink(signLinks.witness2Url, 'พยาน 2')} className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-md shrink-0 cursor-pointer">คัดลอก</button>
                    </div>
                  )}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setNoWitnessConfirmed(prev => !prev)}
                      className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${noWitnessConfirmed ? 'bg-slate-700 text-white border-slate-700' : 'bg-white text-slate-700 border-slate-300'}`}
                    >
                      {noWitnessConfirmed ? '✓ ยืนยันไม่มีพยานลงนามแล้ว' : 'ยืนยันไม่มีพยานลงนาม'}
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={refreshingSigns}
                        onClick={handleRefreshSignatureStatus}
                        className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshingSigns ? 'animate-spin' : ''}`} />
                        <span>เช็กสถานะลงนาม</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowSignLinksModal(false)}
                        className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold rounded-lg cursor-pointer"
                      >
                        ปิด
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-6 text-center text-gray-500">ไม่พบลิงก์ กรุณากดปิดแล้วลองใหม่</div>
              )}
            </div>
          </div>
        </div>
      )}
      <RoomMoveInReceiptModal
        isOpen={showMoveInReceipt}
        onClose={() => setShowMoveInReceipt(false)}
        room={room}
        contract={savedContractRecord || existingContract}
      />

      <RoomMoveOutModal
        isOpen={showMoveOutModal}
        onClose={() => setShowMoveOutModal(false)}
        room={room}
        contract={existingContract}
        onCompleted={() => {
          // Keep Move-Out modal open so user can print A4 Settlement; close contract modal when done
        }}
      />
    </div>
  );
}
