'use client';

import React, { useMemo, useState } from 'react';
import { useRoom } from '@/context/RoomContext';
import RoomBillingManagerModal from './RoomBillingManagerModal';
import RoomInvoiceModal from './RoomInvoiceModal';
import RoomFinanceSummaryModal from './RoomFinanceSummaryModal';
import RoomContractModal from './RoomContractModal';
import RoomUtilityRatesModal from './RoomUtilityRatesModal';
import { getExpiringContractsSummary } from '@/services/room/roomContractExpiryService';
import {
  RefreshCw,
  Calendar,
  ExternalLink,
  CreditCard,
  Building,
  BellRing,
  BarChart3,
  SlidersHorizontal
} from 'lucide-react';

export default function RoomTopBar() {
  const {
    fetchAllRoomData, loading, rooms, contracts, reservations, contractAlertLogs,
    selectedMonth, setSelectedMonth, setAlertsExpanded, showToast
  } = useRoom();
  const [billingModalState, setBillingModalState] = useState({ isOpen: false, roomId: null });
  const [showFinanceSummary, setShowFinanceSummary] = useState(false);
  const [showUtilityRatesModal, setShowUtilityRatesModal] = useState(false);
  const [convertContractModal, setConvertContractModal] = useState({ isOpen: false, room: null, reservation: null });
  const [invoiceModal, setInvoiceModal] = useState({ isOpen: false, invoice: null, room: null, contract: null, reading: null });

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

  // Dynamic Thai month selector (-6 to +12 months, supports 2570+)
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

  // Unified room status counts (matches RoomGrid exactly)
  const { occupiedCount, reservedCount, availableCount } = useMemo(() => {
    let occ = 0;
    let resv = 0;
    let avail = 0;
    (rooms || []).forEach((r) => {
      const hasActiveContract = (contracts || []).some(
        (c) => (c.room_id === r.id || c.room_no === r.room_no) && c.status === 'active'
      );
      const hasReservation = !hasActiveContract && (reservations || []).some(
        (rv) => (rv.room_id === r.id || rv.room_no === r.room_no) && rv.status === 'reserved'
      );
      if (r.status === 'occupied' || hasActiveContract) occ++;
      else if (r.status === 'reserved' || hasReservation) resv++;
      else if (r.status !== 'maintenance') avail++;
    });
    return { occupiedCount: occ, reservedCount: resv, availableCount: avail };
  }, [rooms, contracts, reservations]);

  return (
    <header className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950 text-white shadow-md border-b border-purple-800/50 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 py-2.5 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        {/* Brand & Compact Status (Single-line, never wraps awkwardly) */}
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-amber-300 shrink-0">
              <Building className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-base sm:text-lg tracking-tight text-white whitespace-nowrap">
                  ระบบจัดการห้องเช่า
                </h1>
                <span className="hidden sm:inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-purple-100 border border-white/15 whitespace-nowrap">
                  ตลาดนัดลาดสวายวินเทจ
                </span>
              </div>
              <div className="text-[11px] text-purple-200 flex items-center gap-1.5 whitespace-nowrap">
                <span className="text-emerald-300 font-semibold">เช่าแล้ว {occupiedCount}/{rooms.length} ห้อง</span>
                {reservedCount > 0 && (
                  <>
                    <span>·</span>
                    <span className="text-sky-300 font-semibold">ติดจอง {reservedCount}</span>
                  </>
                )}
                <span>·</span>
                <span className="text-purple-200">ว่าง {availableCount}</span>
              </div>
            </div>
          </div>

          {/* Mobile quick refresh + market link */}
          <div className="flex lg:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={fetchAllRoomData}
              disabled={loading}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-purple-100 cursor-pointer"
              title="รีเฟรชข้อมูล"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-300' : ''}`} />
            </button>
            <a
              href="/"
              className="px-2.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-purple-100 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <span>ตลาด</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Clean Single-Row Action Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 lg:pb-0 lg:overflow-visible shrink-0">
          {/* Global Billing Month Selector */}
          <div className="flex items-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/20 rounded-lg px-2.5 min-h-[38px] shrink-0">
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

          {/* Compact Alert Bell (Expands badge only when expiring > 0) */}
          <button
            type="button"
            onClick={handleJumpToAlerts}
            title={
              expirySummary.alerts.length > 0
                ? `สัญญาใกล้หมดอายุ ${expirySummary.alerts.length} ห้อง`
                : 'สถานะสัญญาเช่าปกติ (ไม่มีห้องใกล้หมดใน 90 วัน)'
            }
            className={`min-h-[38px] rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 shrink-0 ${
              expirySummary.alerts.length > 0
                ? expirySummary.urgentCount > 0
                  ? 'px-2.5 bg-red-600 hover:bg-red-700 border-red-400 text-white shadow-sm'
                  : 'px-2.5 bg-amber-500 hover:bg-amber-600 border-amber-300 text-white shadow-sm'
                : 'w-[38px] bg-white/10 hover:bg-white/20 border-white/20 text-purple-200 hover:text-white'
            }`}
          >
            <BellRing className={`w-4 h-4 ${expirySummary.urgentCount > 0 ? 'animate-bounce' : ''}`} />
            {expirySummary.alerts.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-white text-red-700 font-black text-[10px] leading-none">
                {expirySummary.alerts.length.toLocaleString()}
              </span>
            )}
          </button>

          {/* Primary Action: Billing & Payment Manager */}
          <button
            type="button"
            onClick={() => setBillingModalState({ isOpen: true, roomId: null })}
            className="min-h-[38px] px-3.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <CreditCard className="w-3.5 h-3.5 shrink-0" />
            <span>ค่าเช่า &amp; ชำระเงิน</span>
          </button>

          {/* Secondary Action: Room Finance Summary & History */}
          <button
            type="button"
            onClick={() => setShowFinanceSummary(true)}
            className="min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <BarChart3 className="w-3.5 h-3.5 text-purple-200 shrink-0" />
            <span>สรุปบัญชี</span>
          </button>

          {/* Standard Utility Rates Setting Button */}
          <button
            type="button"
            onClick={() => setShowUtilityRatesModal(true)}
            className="min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
            title="ตั้งค่าอัตราค่าน้ำ-ค่าไฟมาตรฐานทุกห้อง"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>ค่าน้ำ-ไฟ</span>
          </button>

          {/* Desktop Refresh & Market Portal Link */}
          <button
            type="button"
            onClick={fetchAllRoomData}
            disabled={loading}
            className="hidden lg:flex w-[38px] h-[38px] items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-purple-200 hover:text-white transition-all cursor-pointer active:scale-95 shrink-0"
            title="รีเฟรชข้อมูล"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-300' : ''}`} />
          </button>

          <a
            href="/"
            className="hidden lg:flex min-h-[38px] px-3 items-center gap-1 rounded-lg bg-black/25 hover:bg-black/40 border border-white/15 text-purple-200 hover:text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0"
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

      <RoomUtilityRatesModal
        isOpen={showUtilityRatesModal}
        onClose={() => setShowUtilityRatesModal(false)}
      />
    </header>
  );
}
