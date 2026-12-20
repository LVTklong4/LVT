'use client';

import React, { useMemo, useState } from 'react';
import { useRoom } from '@/context/RoomContext';
import RoomBillingManagerModal from './RoomBillingManagerModal';
import RoomInvoiceModal from './RoomInvoiceModal';
import RoomFinanceSummaryModal from './RoomFinanceSummaryModal';
import RoomContractModal from './RoomContractModal';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { BANK_ACCOUNTS } from '@/config/bankConfig';
import { getExpiringContractsSummary } from '@/services/room/roomContractExpiryService';
import {
  Home,
  PlusCircle,
  RefreshCw,
  Calendar,
  ExternalLink,
  ShieldCheck,
  CreditCard,
  Building,
  BellRing,
  BarChart3
} from 'lucide-react';

export default function RoomTopBar({ onOpenAddRoom }) {
  const {
    fetchAllRoomData, loading, rooms, contracts, contractAlertLogs,
    selectedMonth, setSelectedMonth, setAlertsExpanded, showToast
  } = useRoom();
  const [billingModalState, setBillingModalState] = useState({ isOpen: false, roomId: null });
  const [showFinanceSummary, setShowFinanceSummary] = useState(false);
  const [convertContractModal, setConvertContractModal] = useState({ isOpen: false, room: null, reservation: null });
  const [invoiceModal, setInvoiceModal] = useState({ isOpen: false, invoice: null, room: null, contract: null, reading: null });
  const { adminUser } = useAuthAdmin();

  const expirySummary = useMemo(
    () => getExpiringContractsSummary(rooms, contracts, contractAlertLogs),
    [rooms, contracts, contractAlertLogs]
  );

  const handleJumpToAlerts = () => {
    if (expirySummary.alerts.length === 0) {
      showToast('ไม่มีสัญญาเช่าที่จะครบกำหนดภายใน 90 วัน', 'สถานะสัญญาปกติ');
      return;
    }
    setAlertsExpanded(true);
    setTimeout(() => {
      const el = document.getElementById('room-expiry-alerts-panel');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // Generate dynamic Thai month options (-6 months to +12 months, supports 2570+)
  const monthOptions = useMemo(() => {
    const thaiMonthNames = [
      'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
      'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
    ];
    const now = new Date();
    const opts = [];
    for (let offset = -6; offset <= 12; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      opts.push({ val, label: `${thaiMonthNames[d.getMonth()]} ${d.getFullYear() + 543}` });
    }
    if (selectedMonth && !opts.some((o) => o.val === selectedMonth)) {
      const [sy, sm] = selectedMonth.split('-').map(Number);
      opts.unshift({
        val: selectedMonth,
        label: sm ? `${thaiMonthNames[sm - 1]} ${sy + 543}` : selectedMonth
      });
    }
    return opts;
  }, [selectedMonth]);

  const occupiedCount = rooms.filter(r => r.status === 'occupied').length;
  const availableCount = rooms.filter(r => r.status === 'available').length;

  return (
    <header className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950 text-white shadow-lg border-b border-purple-800/50 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 py-3 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Brand & Portal Title */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-700/80 border border-purple-400/30 flex items-center justify-center shadow-inner text-amber-300">
            <Building className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-extrabold text-base sm:text-lg tracking-tight text-white flex items-center gap-2">
                ระบบจัดการห้องเช่า
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-800 text-purple-200 border border-purple-600/40">
                  ตลาดนัดลาดสวายวินเทจ
                </span>
              </h1>
            </div>
            <div className="text-[11px] text-purple-200 flex items-center gap-2 mt-0.5">
              <span>เลขที่ 52/34 หมู่ 5 ต.ลาดสวาย</span>
              <span>•</span>
              <span className="text-emerald-300 font-medium">มีผู้เช่า {occupiedCount}/{rooms.length} ห้อง</span>
              {availableCount > 0 && (
                <span className="text-amber-300 font-medium">(ว่าง {availableCount} ห้อง)</span>
              )}
            </div>
          </div>
        </div>

        {/* Bank Account Callout Banner (SCB Dedicated) */}
        <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-purple-900/90 border border-purple-700 text-xs shadow-inner">
          <CreditCard className="w-4 h-4 text-purple-300 shrink-0" />
          <div className="text-left">
            <div className="text-[10px] text-purple-300 font-medium leading-none">บัญชีรับโอนห้องเช่า:</div>
            <div className="font-bold text-amber-200 text-xs mt-0.5 tracking-wide">
              {BANK_ACCOUNTS.ROOM.bankName} {BANK_ACCOUNTS.ROOM.accountNumber} ({BANK_ACCOUNTS.ROOM.accountName})
            </div>
          </div>
        </div>

        {/* Actions & Filters */}
        <div className="flex items-center gap-2 flex-wrap justify-between md:justify-end">
          {/* Global Billing Month Selector */}
          <div className="flex items-center gap-1.5 bg-purple-900/90 border border-purple-700 rounded-lg px-2 py-1 min-h-[38px]">
            <Calendar className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <select
              aria-label="เลือกรอบเดือน"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent text-white text-xs font-bold focus:outline-none cursor-pointer pr-1"
            >
              {monthOptions.map((o) => (
                <option key={o.val} value={o.val} className="text-gray-900 bg-white">
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          {/* Contract Expiry Alert Bell Button */}
          <button
            type="button"
            onClick={handleJumpToAlerts}
            title="แจ้งเตือนสัญญาใกล้หมดอายุ (90/60/30/20/15/7 วัน)"
            className={`relative min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
              expirySummary.alerts.length > 0
                ? expirySummary.urgentCount > 0
                  ? 'bg-red-600 hover:bg-red-700 border-red-400 text-white shadow-sm'
                  : 'bg-amber-500/90 hover:bg-amber-500 border-amber-300 text-white shadow-sm'
                : 'bg-purple-900/80 hover:bg-purple-800 border-purple-700 text-purple-200'
            }`}
          >
            <BellRing className={`w-4 h-4 ${expirySummary.urgentCount > 0 ? 'animate-bounce' : ''}`} />
            <span className="hidden sm:inline">สัญญาใกล้หมด</span>
            {expirySummary.alerts.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-white text-red-700 font-black text-[10px] leading-none">
                {expirySummary.alerts.length.toLocaleString()}
              </span>
            )}
          </button>

          {/* Billing & Payment Manager Button */}
          <button
            type="button"
            onClick={() => setBillingModalState({ isOpen: true, roomId: null })}
            className="min-h-[38px] flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white font-black text-xs px-3 py-1.5 rounded-lg shadow-sm transition-all cursor-pointer active:scale-95"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>ค่าเช่า & ชำระเงิน</span>
          </button>

          {/* Room Finance Summary & History Button */}
          <button
            type="button"
            onClick={() => setShowFinanceSummary(true)}
            className="min-h-[38px] flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-3 py-1.5 rounded-lg shadow-sm transition-all cursor-pointer active:scale-95"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">สรุปบัญชี & ประวัติ</span>
            <span className="sm:hidden">สรุปบัญชี</span>
          </button>

          {/* Refresh Data */}
          <button
            type="button"
            onClick={fetchAllRoomData}
            disabled={loading}
            className="p-1.5 rounded-lg bg-purple-900/80 hover:bg-purple-800 border border-purple-700 text-purple-200 hover:text-white transition-all cursor-pointer active:scale-95"
            title="รีเฟรชข้อมูล"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-300' : ''}`} />
          </button>

          {/* Add Room Button */}
          <button
            type="button"
            onClick={onOpenAddRoom}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md transition-all active:scale-95 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>เพิ่มห้องเช่า</span>
          </button>

          {/* Link back to Main Market Portal */}
          <a
            href="/"
            className="px-2.5 py-1.5 rounded-lg bg-purple-950/90 hover:bg-black/40 border border-purple-700/60 text-purple-300 hover:text-white text-xs font-semibold flex items-center gap-1 transition-all"
            title="กลับไปยังระบบผังตลาด"
          >
            <span>ระบบตลาด</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      <RoomBillingManagerModal
        isOpen={billingModalState.isOpen}
        onClose={() => setBillingModalState({ isOpen: false, roomId: null })}
        initialRoomId={billingModalState.roomId}
        onOpenInvoice={(invoice, room, contract, reading) => {
          setInvoiceModal({ isOpen: true, invoice, room, contract, reading });
        }}
      />

      <RoomFinanceSummaryModal
        isOpen={showFinanceSummary}
        onClose={() => setShowFinanceSummary(false)}
        onOpenRoomBilling={(roomId) => setBillingModalState({ isOpen: true, roomId })}
        onConvertReservation={(room, reservation) => setConvertContractModal({ isOpen: true, room, reservation })}
      />

      <RoomContractModal
        isOpen={convertContractModal.isOpen}
        onClose={() => setConvertContractModal({ isOpen: false, room: null, reservation: null })}
        room={convertContractModal.room}
        existingContract={null}
        reservation={convertContractModal.reservation}
      />

      <RoomInvoiceModal
        isOpen={invoiceModal.isOpen}
        onClose={() => setInvoiceModal({ isOpen: false, invoice: null, room: null, contract: null, reading: null })}
        invoice={invoiceModal.invoice}
        room={invoiceModal.room}
        contract={invoiceModal.contract}
        reading={invoiceModal.reading}
      />
    </header>
  );
}
