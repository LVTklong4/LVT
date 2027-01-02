'use client';

import React, { useMemo, useState } from 'react';
import { useRoom } from '@/context/RoomContext';
import { DEFAULT_ROOM_WATER_RATE, DEFAULT_ROOM_ELEC_RATE } from '@/config/roomRatesConfig';
import {
  User,
  Phone,
  CreditCard,
  FileText,
  Edit,
  PlusCircle,
  CheckCircle,
  Clock,
  AlertTriangle,
  TrendingUp,
  Store,
  Filter,
  Camera,
  BellRing,
  CalendarCheck,
  UserPlus
} from 'lucide-react';
import RoomContractModal from './RoomContractModal';
import RoomInvoiceModal from './RoomInvoiceModal';
import RoomAddEditModal from './RoomAddEditModal';
import RoomBillingManagerModal from './RoomBillingManagerModal';
import RoomExpiryAlertsPanel from './RoomExpiryAlertsPanel';
import RoomQuickMeterModal from './RoomQuickMeterModal';
import RoomMeterPhotoLightbox from './RoomMeterPhotoLightbox';
import RoomReservationModal from './RoomReservationModal';
import { extractMeterPhotos } from '@/services/room/roomMeterPhotoService';
import { evaluateContractExpiry, formatThaiDate } from '@/services/room/roomContractExpiryService';

function formatShortThaiMonth(billingMonth) {
  if (!billingMonth || !String(billingMonth).includes('-')) return billingMonth || '-';
  const [yStr, mStr] = String(billingMonth).split('-');
  const shortMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const mIdx = parseInt(mStr, 10) - 1;
  const thaiYr = (parseInt(yStr, 10) + 543) % 100;
  return `${shortMonths[mIdx] || mStr} ${String(thaiYr).padStart(2, '0')}`;
}

export default function RoomGrid({ onOpenAddRoom }) {
  const { rooms, contracts, meterReadings, invoices, reservations, contractAlertLogs, selectedMonth } = useRoom();

  const [contractModal, setContractModal] = useState({
    isOpen: false,
    room: null,
    contract: null,
    autoRenew: false,
    reservation: null,
    quickExistingTenant: false
  });
  const [invoiceModal, setInvoiceModal] = useState({ isOpen: false, invoice: null, room: null, contract: null, reading: null });
  const [billingModal, setBillingModal] = useState({ isOpen: false, roomId: null });
  const [editRoomModal, setEditRoomModal] = useState({ isOpen: false, room: null });
  const [reservationModal, setReservationModal] = useState({ isOpen: false, room: null, reservation: null });
  const [quickMeterModal, setQuickMeterModal] = useState({ isOpen: false, room: null, contract: null, reading: null, invoice: null });
  const [lightboxState, setLightboxState] = useState({ isOpen: false, room: null, reading: null, contract: null, invoice: null });
  const [sizeFilter, setSizeFilter] = useState('all'); // 'all', '3m', '6m', 'occupied', 'available', 'expiring'

  const getRoomContract = (room) =>
    contracts.find((c) => (c.room_id === room.id || c.room_no === room.room_no) && c.status === 'active') || null;

  const getRoomReading = (roomId) =>
    meterReadings.find((m) => m.room_id === roomId && m.billing_month === selectedMonth) || null;

  const getRoomInvoice = (roomId) =>
    invoices.find((i) => i.room_id === roomId && i.billing_month === selectedMonth) || null;

  const getRoomReservation = (room) =>
    (reservations || []).find((r) => (r.room_id === room.id || r.room_no === room.room_no) && r.status === 'reserved') || null;

  const monthThaiShort = formatShortThaiMonth(selectedMonth);

  // Metrics (unified with RoomTopBar)
  const totalRooms = rooms.length;
  const occupiedRooms = rooms.filter((r) => r.status === 'occupied' || Boolean(getRoomContract(r))).length;
  const reservedRooms = rooms.filter((r) => {
    if (r.status === 'occupied' || Boolean(getRoomContract(r))) return false;
    return r.status === 'reserved' || Boolean(getRoomReservation(r));
  }).length;
  const availableRooms = rooms.filter((r) => {
    if (r.status === 'occupied' || Boolean(getRoomContract(r))) return false;
    if (r.status === 'reserved' || Boolean(getRoomReservation(r))) return false;
    return r.status !== 'maintenance';
  }).length;

  const currentMonthInvoices = invoices.filter((i) => i.billing_month === selectedMonth);
  const totalInvoiced = currentMonthInvoices.reduce((sum, i) => sum + (parseFloat(i.total_amount) || 0), 0);
  const totalPaid = currentMonthInvoices.reduce((sum, i) => {
    if (i.payment_status === 'paid') return sum + Math.max(Number(i.paid_amount || 0), Number(i.total_amount || 0));
    return sum + Number(i.paid_amount || 0);
  }, 0);

  const expiringRoomIds = useMemo(() => {
    const ids = new Set();
    rooms.forEach((r) => {
      const c = contracts.find((ct) => (ct.room_id === r.id || ct.room_no === r.room_no) && ct.status === 'active');
      if (c && evaluateContractExpiry(c, r, contractAlertLogs)) {
        ids.add(r.id);
      }
    });
    return ids;
  }, [rooms, contracts, contractAlertLogs]);

  const filteredRooms = rooms.filter((r) => {
    const is6m = r.container_size === '6 เมตร' || r.room_no >= '52/34-09';
    const isOcc = r.status === 'occupied' || Boolean(getRoomContract(r));
    const isResv = !isOcc && (r.status === 'reserved' || Boolean(getRoomReservation(r)));
    if (sizeFilter === '3m') return !is6m;
    if (sizeFilter === '6m') return is6m;
    if (sizeFilter === 'occupied') return isOcc;
    if (sizeFilter === 'available') return !isOcc && !isResv && r.status !== 'maintenance';
    if (sizeFilter === 'expiring') return expiringRoomIds.has(r.id);
    return true;
  });

  const count3m = rooms.filter((r) => r.container_size === '3 เมตร' || r.room_no < '52/34-09').length;
  const count6m = rooms.filter((r) => r.container_size === '6 เมตร' || r.room_no >= '52/34-09').length;
  const countExpiring = expiringRoomIds.size;

  return (
    <div className="space-y-5">
      {/* Contract Expiry Alerts Panel (90 / 60 / 30 / 20 / 15 / 7 Days) */}
      <RoomExpiryAlertsPanel
        onRenewContract={(room, contract) => {
          if (room) setContractModal({ isOpen: true, room, contract, autoRenew: true, reservation: null, quickExistingTenant: false });
        }}
      />

      {/* Metrics Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl shadow-2xs border border-gray-200/80 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-gray-500">ห้องเช่าทั้งหมด</div>
            <div className="text-xl sm:text-2xl font-black text-gray-900 mt-0.5">{totalRooms.toLocaleString()} ห้อง</div>
            <div className="text-[11px] text-gray-500 mt-0.5">
              เช่าแล้ว {occupiedRooms} · ว่าง {availableRooms}{reservedRooms > 0 ? ` · จอง ${reservedRooms}` : ''}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl shadow-2xs border border-gray-200/80 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-gray-500">อัตราการเช่า</div>
            <div className="text-xl sm:text-2xl font-black text-purple-900 mt-0.5">
              {totalRooms > 0 ? `${Math.round((occupiedRooms / totalRooms) * 100)}%` : '0%'}
            </div>
            <div className="text-[11px] text-emerald-600 font-semibold mt-0.5">
              {occupiedRooms} จาก {totalRooms} ห้อง
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl shadow-2xs border border-gray-200/80 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-gray-500">ยอดเรียกเก็บ ({monthThaiShort})</div>
            <div className="text-lg sm:text-xl font-black text-gray-900 mt-0.5 font-mono">
              ฿{totalInvoiced.toLocaleString()}
            </div>
            <div className="text-[11px] text-gray-500 mt-0.5">
              ออกบิลแล้ว {currentMonthInvoices.length} ห้อง
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl shadow-2xs border border-gray-200/80 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-gray-500">รับชำระแล้ว ({monthThaiShort})</div>
            <div className="text-lg sm:text-xl font-black text-emerald-700 mt-0.5 font-mono">
              ฿{totalPaid.toLocaleString()}
            </div>
            <div className="text-[11px] text-emerald-600 font-semibold mt-0.5">
              คงค้าง ฿{Math.max(0, totalInvoiced - totalPaid).toLocaleString()}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Clean Filter Bar + Add Room Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white px-3.5 py-2.5 rounded-2xl border border-gray-200/90 shadow-2xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Filter className="w-4 h-4 text-purple-700 shrink-0 mr-1 hidden sm:block" />
          {[
            { key: 'all', label: `ทั้งหมด (${rooms.length})` },
            { key: 'occupied', label: `เช่าแล้ว (${occupiedRooms})` },
            { key: 'available', label: `ว่าง (${availableRooms})` },
            { key: '3m', label: `3 เมตร (${count3m})` },
            { key: '6m', label: `6 เมตร (${count6m})` }
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSizeFilter(tab.key)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                sizeFilter === tab.key
                  ? 'bg-purple-700 text-white shadow-2xs'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
          {countExpiring > 0 && (
            <button
              type="button"
              onClick={() => setSizeFilter('expiring')}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1 ${
                sizeFilter === 'expiring'
                  ? 'bg-red-600 text-white shadow-2xs'
                  : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
              }`}
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>ใกล้หมดสัญญา ({countExpiring})</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => (onOpenAddRoom ? onOpenAddRoom() : setEditRoomModal({ isOpen: true, room: null }))}
          className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          <span>เพิ่มห้องเช่า</span>
        </button>
      </div>

      {/* Room Directory Grid */}
      {filteredRooms.length === 0 ? (
        <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-purple-50 text-purple-700 flex items-center justify-center mx-auto mb-3">
            <Store className="w-7 h-7" />
          </div>
          <h3 className="text-sm font-extrabold text-gray-900">ไม่พบข้อมูลห้องเช่าในหมวดนี้</h3>
          <p className="text-xs text-gray-500 mt-1">ลองเปลี่ยนตัวกรองด้านบน หรือเพิ่มห้องเช่าใหม่</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredRooms.map((room) => {
            const contract = getRoomContract(room);
            const reading = getRoomReading(room.id);
            const invoice = getRoomInvoice(room.id);
            const reservation = !contract ? getRoomReservation(room) : null;

            const isOccupied = room.status === 'occupied' || Boolean(contract);
            const isReserved = !isOccupied && (room.status === 'reserved' || Boolean(reservation));
            const containerSize = room.container_size || (room.room_no >= '52/34-09' ? '6 เมตร' : '3 เมตร');
            const expiryInfo = contract ? evaluateContractExpiry(contract, room, contractAlertLogs) : null;
            const meterPhotos = extractMeterPhotos(reading);
            const invRemaining = invoice ? Math.max(0, Number(invoice.total_amount || 0) - Number(invoice.paid_amount || 0)) : 0;
            const isInvPaid = Boolean(invoice && (invoice.payment_status === 'paid' || invRemaining <= 0));

            return (
              <div
                key={room.id}
                className={`bg-white rounded-2xl border transition-all duration-150 hover:shadow-md flex flex-col justify-between overflow-hidden ${
                  isOccupied
                    ? 'border-purple-200/90 shadow-xs'
                    : isReserved
                    ? 'border-sky-200 shadow-xs'
                    : room.status === 'maintenance'
                    ? 'border-red-200 bg-red-50/15'
                    : 'border-gray-200/90 shadow-2xs'
                }`}
              >
                {/* Room Card Header */}
                <div
                  className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                    isOccupied
                      ? 'bg-purple-50/60 border-purple-100'
                      : isReserved
                      ? 'bg-sky-50/70 border-sky-100'
                      : room.status === 'maintenance'
                      ? 'bg-red-50/70 border-red-100'
                      : 'bg-gray-50/70 border-gray-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-black text-gray-900 font-mono tracking-tight">
                        {room.room_no}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white text-gray-600 border border-gray-200">
                        {containerSize}
                      </span>
                    </div>
                    <div className="text-[11px] text-gray-500 mt-0.5 font-medium">
                      ค่าเช่า ฿{Number(contract?.rent_amount || room.rent_price || 0).toLocaleString()}/เดือน
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        isOccupied
                          ? 'bg-purple-700 text-white'
                          : isReserved
                          ? 'bg-sky-600 text-white'
                          : room.status === 'maintenance'
                          ? 'bg-red-600 text-white'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      {isOccupied ? 'เช่าแล้ว' : isReserved ? 'ติดจอง' : room.status === 'maintenance' ? 'ปิดซ่อม' : 'ว่าง'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditRoomModal({ isOpen: true, room })}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-white transition-colors cursor-pointer"
                      title="ตั้งค่าห้องเช่า"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Room Card Body */}
                <div className="p-3.5 space-y-2.5 flex-1 text-xs">
                  {isOccupied && contract ? (
                    <>
                      {/* Tenant Strip */}
                      <div className="flex items-center justify-between gap-2 bg-slate-50/80 px-3 py-2 rounded-xl border border-slate-100">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-purple-100/80 text-purple-700 flex items-center justify-center shrink-0">
                            <User className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-extrabold text-gray-900 leading-tight truncate flex items-center gap-1.5">
                              <span className="truncate">{contract.tenant_name}</span>
                              {(!contract.lessor_signature || !contract.tenant_signature) && (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                                  สัญญาเดิม
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-gray-500 font-mono flex items-center gap-1 mt-0.5">
                              <Phone className="w-3 h-3 shrink-0" />
                              <span>{contract.phone}</span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-[9px] text-gray-400 block">สิ้นสุดสัญญา</span>
                          <span className={`text-[10px] font-bold ${expiryInfo ? 'text-red-700' : 'text-gray-600'}`}>
                            {contract.end_date ? formatThaiDate(contract.end_date) : '-'}
                          </span>
                        </div>
                      </div>

                      {/* Expiry Alert Strip (only if within 90 days) */}
                      {expiryInfo && (
                        <div
                          className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-2 ${
                            expiryInfo.severity === 'expired' || expiryInfo.severity === 'critical'
                              ? 'bg-red-50 border-red-200 text-red-800'
                              : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}
                        >
                          <span className="flex items-center gap-1 min-w-0 truncate">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{expiryInfo.badgeText}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setContractModal({ isOpen: true, room, contract, autoRenew: true, reservation: null, quickExistingTenant: false })}
                            className="px-2 py-0.5 rounded-md bg-white border border-current text-[10px] font-black shrink-0 cursor-pointer"
                          >
                            ต่อสัญญา
                          </button>
                        </div>
                      )}

                      {/* Clean Clickable Status Pair (No extra cluttered mini-buttons!) */}
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        {/* Meter Tile */}
                        <div className="p-2.5 rounded-xl bg-gray-50/80 hover:bg-amber-50/50 border border-gray-200/80 transition-colors">
                          <button
                            type="button"
                            onClick={() => setQuickMeterModal({ isOpen: true, room, contract, reading, invoice })}
                            className="w-full text-left cursor-pointer"
                          >
                            <div className="text-[10px] text-gray-500 font-semibold">มิเตอร์ {monthThaiShort}</div>
                            {reading ? (
                              <div className="text-emerald-700 font-bold flex items-center gap-1 mt-0.5">
                                <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">฿{((reading.water_amount || 0) + (reading.elec_amount || 0)).toLocaleString()}</span>
                              </div>
                            ) : (
                              <div className="text-amber-700 font-bold flex items-center gap-1 mt-0.5">
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>ยังไม่จด</span>
                              </div>
                            )}
                          </button>
                          {meterPhotos.count > 0 && reading && (
                            <button
                              type="button"
                              onClick={() => setLightboxState({ isOpen: true, room, reading, contract, invoice })}
                              className="mt-1 text-[10px] font-bold text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Camera className="w-3 h-3" />
                              <span>ดูรูป ({meterPhotos.count}/2)</span>
                            </button>
                          )}
                        </div>

                        {/* Invoice Tile */}
                        <button
                          type="button"
                          onClick={() => {
                            if (invoice) setInvoiceModal({ isOpen: true, invoice, room, contract, reading });
                            else setQuickMeterModal({ isOpen: true, room, contract, reading, invoice });
                          }}
                          className="p-2.5 rounded-xl bg-gray-50/80 hover:bg-purple-50/60 border border-gray-200/80 transition-colors text-left cursor-pointer"
                        >
                          <div className="text-[10px] text-gray-500 font-semibold">ใบแจ้งหนี้ {monthThaiShort}</div>
                          {invoice ? (
                            <div className={`font-bold flex items-center gap-1 mt-0.5 ${isInvPaid ? 'text-emerald-700' : 'text-purple-700'}`}>
                              <CreditCard className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {isInvPaid ? 'ชำระแล้ว' : `฿${Number(invoice.total_amount || 0).toLocaleString()}`}
                              </span>
                            </div>
                          ) : (
                            <div className="text-gray-400 font-semibold mt-0.5">+ กดออกบิล</div>
                          )}
                        </button>
                      </div>
                    </>
                  ) : isReserved && reservation ? (
                    <div className="p-3 rounded-xl bg-sky-50/60 border border-sky-200/80 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sky-950 flex items-center gap-1 truncate">
                          <CalendarCheck className="w-4 h-4 text-sky-600 shrink-0" />
                          <span className="truncate">{reservation.customer_name}</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-900 text-[10px] font-bold shrink-0">
                          มัดจำ ฿{Number(reservation.deposit_amount || 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-[11px] text-sky-800 flex items-center justify-between gap-2">
                        <span className="font-mono">{reservation.phone}</span>
                        {reservation.expected_move_in_date && (
                          <span>เข้าอยู่ {formatThaiDate(reservation.expected_move_in_date)}</span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="py-5 text-center space-y-1">
                      <div className="text-gray-600 font-bold text-xs">พร้อมให้เช่า</div>
                      <div className="text-[11px] text-gray-400">
                        ค่าน้ำ {Number(room.water_rate ?? DEFAULT_ROOM_WATER_RATE)} บ. · ค่าไฟ {Number(room.elec_rate ?? DEFAULT_ROOM_ELEC_RATE)} บ.
                      </div>
                    </div>
                  )}
                </div>

                {/* Clean Action Toolbar (Single Primary Visual Accent per Card) */}
                <div className="px-3.5 py-2.5 bg-gray-50/70 border-t border-gray-100 flex items-center gap-2">
                  {isOccupied && contract ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setContractModal({ isOpen: true, room, contract, autoRenew: false, reservation: null, quickExistingTenant: false })}
                        className="min-h-[38px] px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 rounded-xl text-xs font-bold transition-all inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                      >
                        <FileText className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                        <span>ข้อมูล</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setQuickMeterModal({ isOpen: true, room, contract, reading, invoice })}
                        className="flex-1 min-h-[38px] px-2.5 py-1.5 bg-white hover:bg-amber-50 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold transition-all inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                      >
                        <Camera className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>มิเตอร์/บิล</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setBillingModal({ isOpen: true, roomId: room.id })}
                        className="flex-1 min-h-[38px] px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-2xs transition-all inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                      >
                        <CreditCard className="w-3.5 h-3.5 shrink-0" />
                        <span>ชำระเงิน</span>
                      </button>
                    </>
                  ) : isReserved && reservation ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setReservationModal({ isOpen: true, room, reservation })}
                        className="flex-1 min-h-[38px] px-3 py-1.5 bg-white hover:bg-sky-50 text-sky-800 border border-sky-200 rounded-xl text-xs font-bold transition-all inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                      >
                        <CalendarCheck className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>ดูใบจอง</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setContractModal({ isOpen: true, room, contract: null, autoRenew: false, reservation, quickExistingTenant: false })}
                        className="flex-1 min-h-[38px] px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-xs font-bold shadow-2xs transition-all inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span>ทำสัญญา</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setReservationModal({ isOpen: true, room, reservation: null })}
                        className="min-h-[38px] px-3.5 py-1.5 bg-white hover:bg-sky-50 text-gray-600 hover:text-sky-800 border border-gray-200 rounded-xl text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shrink-0"
                      >
                        <CalendarCheck className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>จองห้อง</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setContractModal({ isOpen: true, room, contract: null, autoRenew: false, reservation: null, quickExistingTenant: true })}
                        className="flex-1 min-h-[38px] px-3 py-1.5 bg-purple-50 hover:bg-purple-700 text-purple-800 hover:text-white border border-purple-200 hover:border-purple-700 rounded-xl text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                      >
                        <UserPlus className="w-3.5 h-3.5 shrink-0" />
                        <span>เพิ่มผู้เช่า / ทำสัญญา</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modals */}
      <RoomContractModal
        isOpen={contractModal.isOpen}
        onClose={() => setContractModal({ isOpen: false, room: null, contract: null, autoRenew: false, reservation: null, quickExistingTenant: false })}
        room={contractModal.room}
        existingContract={contractModal.contract}
        autoRenew={contractModal.autoRenew}
        reservation={contractModal.reservation}
        quickExistingTenant={contractModal.quickExistingTenant}
      />

      <RoomReservationModal
        isOpen={reservationModal.isOpen}
        onClose={() => setReservationModal({ isOpen: false, room: null, reservation: null })}
        room={reservationModal.room}
        existingReservation={reservationModal.reservation}
        onConvertToContract={(resvRoom, resv) => {
          setContractModal({ isOpen: true, room: resvRoom, contract: null, autoRenew: false, reservation: resv, quickExistingTenant: false });
        }}
      />

      <RoomInvoiceModal
        isOpen={invoiceModal.isOpen}
        onClose={() => setInvoiceModal({ isOpen: false, invoice: null, room: null, contract: null, reading: null })}
        invoice={invoiceModal.invoice}
        room={invoiceModal.room}
        contract={invoiceModal.contract}
        reading={invoiceModal.reading}
      />

      <RoomAddEditModal
        isOpen={editRoomModal.isOpen}
        onClose={() => setEditRoomModal({ isOpen: false, room: null })}
        editRoom={editRoomModal.room}
      />

      <RoomBillingManagerModal
        isOpen={billingModal.isOpen}
        onClose={() => setBillingModal({ isOpen: false, roomId: null })}
        initialRoomId={billingModal.roomId}
        onOpenInvoice={(inv, invRoom, invContract, invReading) => {
          setInvoiceModal({
            isOpen: true,
            invoice: inv,
            room: invRoom,
            contract: invContract,
            reading: invReading
          });
        }}
      />

      <RoomQuickMeterModal
        isOpen={quickMeterModal.isOpen}
        onClose={() => setQuickMeterModal({ isOpen: false, room: null, contract: null, reading: null, invoice: null })}
        room={quickMeterModal.room}
        contract={quickMeterModal.contract}
        reading={quickMeterModal.reading}
        invoice={quickMeterModal.invoice}
        billingMonth={selectedMonth}
      />

      <RoomMeterPhotoLightbox
        isOpen={lightboxState.isOpen}
        onClose={() => setLightboxState({ isOpen: false, room: null, reading: null, contract: null, invoice: null })}
        room={lightboxState.room}
        reading={lightboxState.reading}
        billingMonth={selectedMonth}
        onEditPhotos={() => {
          const target = lightboxState;
          setLightboxState({ isOpen: false, room: null, reading: null, contract: null, invoice: null });
          setQuickMeterModal({
            isOpen: true,
            room: target.room,
            contract: target.contract,
            reading: target.reading,
            invoice: target.invoice
          });
        }}
      />
    </div>
  );
}
