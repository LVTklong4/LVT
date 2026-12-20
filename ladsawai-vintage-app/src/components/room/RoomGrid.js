'use client';

import React, { useMemo, useState } from 'react';
import { useRoom } from '@/context/RoomContext';
import {
  Building,
  User,
  Phone,
  Calendar,
  CreditCard,
  FileText,
  Droplet,
  Zap,
  Edit,
  PlusCircle,
  CheckCircle,
  Clock,
  AlertTriangle,
  ChevronRight,
  TrendingUp,
  ShieldCheck,
  Store,
  Filter,
  History,
  Camera,
  BellRing,
  CalendarCheck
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

export default function RoomGrid() {
  const { rooms, contracts, meterReadings, invoices, reservations, contractAlertLogs, selectedMonth } = useRoom();

  const [contractModal, setContractModal] = useState({ isOpen: false, room: null, contract: null, autoRenew: false, reservation: null, quickExistingTenant: false });
  const [invoiceModal, setInvoiceModal] = useState({ isOpen: false, invoice: null, room: null, contract: null, reading: null });
  const [billingModal, setBillingModal] = useState({ isOpen: false, roomId: null });
  const [editRoomModal, setEditRoomModal] = useState({ isOpen: false, room: null });
  const [reservationModal, setReservationModal] = useState({ isOpen: false, room: null, reservation: null });
  const [quickMeterModal, setQuickMeterModal] = useState({ isOpen: false, room: null, contract: null, reading: null, invoice: null });
  const [lightboxState, setLightboxState] = useState({ isOpen: false, room: null, reading: null, contract: null, invoice: null });
  const [sizeFilter, setSizeFilter] = useState('all'); // 'all', '3m', '6m', 'expiring'

  // Filter or map contracts to rooms
  const getRoomContract = (room) => {
    return contracts.find(c => (c.room_id === room.id || c.room_no === room.room_no) && c.status === 'active') || null;
  };

  const getRoomReading = (roomId) => {
    return meterReadings.find(m => m.room_id === roomId && m.billing_month === selectedMonth) || null;
  };

  const getRoomInvoice = (roomId) => {
    return invoices.find(i => i.room_id === roomId && i.billing_month === selectedMonth) || null;
  };

  const getRoomReservation = (room) => {
    return (reservations || []).find(r => (r.room_id === room.id || r.room_no === room.room_no) && r.status === 'reserved') || null;
  };

  // Metrics
  const totalRooms = rooms.length;
  const occupiedRooms = rooms.filter(r => r.status === 'occupied' || Boolean(getRoomContract(r))).length;
  const availableRooms = totalRooms - occupiedRooms;

  const currentMonthInvoices = invoices.filter(i => i.billing_month === selectedMonth);
  const totalInvoiced = currentMonthInvoices.reduce((sum, i) => sum + (parseFloat(i.total_amount) || 0), 0);
  const totalPaid = currentMonthInvoices
    .filter(i => i.payment_status === 'paid')
    .reduce((sum, i) => sum + (parseFloat(i.total_amount) || 0), 0);

  const expiringRoomIds = useMemo(() => {
    const ids = new Set();
    rooms.forEach((r) => {
      const c = contracts.find(ct => (ct.room_id === r.id || ct.room_no === r.room_no) && ct.status === 'active');
      if (c && evaluateContractExpiry(c, r, contractAlertLogs)) {
        ids.add(r.id);
      }
    });
    return ids;
  }, [rooms, contracts, contractAlertLogs]);

  // Filter rooms by container size or expiring status
  const filteredRooms = rooms.filter(r => {
    const is6m = r.container_size === '6 เมตร' || r.room_no >= '52/34-09';
    if (sizeFilter === '3m') return !is6m;
    if (sizeFilter === '6m') return is6m;
    if (sizeFilter === 'expiring') return expiringRoomIds.has(r.id);
    return true;
  });

  const count3m = rooms.filter(r => r.container_size === '3 เมตร' || r.room_no < '52/34-09').length;
  const count6m = rooms.filter(r => r.container_size === '6 เมตร' || r.room_no >= '52/34-09').length;
  const countExpiring = expiringRoomIds.size;

  return (
    <div className="space-y-6">
      {/* Contract Expiry Alerts Panel (90 / 60 / 30 / 20 / 15 / 7 Days) */}
      <RoomExpiryAlertsPanel
        onRenewContract={(room, contract) => {
          if (room) setContractModal({ isOpen: true, room, contract, autoRenew: true });
        }}
      />

      {/* Metrics Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-purple-100 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-gray-500">ห้องเช่าทั้งหมด</div>
            <div className="text-xl sm:text-2xl font-black text-gray-900 mt-0.5">{totalRooms} ห้อง</div>
            <div className="text-[10px] text-gray-500 mt-0.5">
              ว่าง {availableRooms} • เช่าแล้ว {occupiedRooms}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold">
            <Store className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl shadow-xs border border-purple-100 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-gray-500">อัตราการเช่า</div>
            <div className="text-xl sm:text-2xl font-black text-purple-900 mt-0.5">
              {totalRooms > 0 ? `${Math.round((occupiedRooms / totalRooms) * 100)}%` : '0%'}
            </div>
            <div className="text-[10px] text-emerald-600 font-bold mt-0.5">
              {occupiedRooms} จาก {totalRooms} ห้อง
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl shadow-xs border border-purple-100 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-gray-500">ยอดเรียกเก็บ ({selectedMonth})</div>
            <div className="text-lg sm:text-xl font-black text-gray-900 mt-0.5 font-mono">
              ฿{totalInvoiced.toLocaleString()}
            </div>
            <div className="text-[10px] text-gray-500 mt-0.5">
              ออกบิลแล้ว {currentMonthInvoices.length} ห้อง
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl shadow-xs border border-purple-100 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-gray-500">รับชำระแล้ว (SCB)</div>
            <div className="text-lg sm:text-xl font-black text-emerald-700 mt-0.5 font-mono">
              ฿{totalPaid.toLocaleString()}
            </div>
            <div className="text-[10px] text-emerald-600 font-bold mt-0.5">
              โอนเข้าบัญชี SCB เรียบร้อย
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
            <CreditCard className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter and View Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-gray-200 shadow-2xs">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-purple-700 shrink-0" />
          <span className="text-xs font-bold text-gray-700">ขนาดห้องเช่า:</span>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setSizeFilter('all')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                sizeFilter === 'all'
                  ? 'bg-purple-700 text-white shadow-xs'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              ทั้งหมด ({rooms.length})
            </button>
            <button
              type="button"
              onClick={() => setSizeFilter('3m')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                sizeFilter === '3m'
                  ? 'bg-purple-700 text-white shadow-xs'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              ขนาด 3 เมตร ({count3m})
            </button>
            <button
              type="button"
              onClick={() => setSizeFilter('6m')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                sizeFilter === '6m'
                  ? 'bg-purple-700 text-white shadow-xs'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              ขนาด 6 เมตร ({count6m})
            </button>
            <button
              type="button"
              onClick={() => setSizeFilter('expiring')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1 ${
                sizeFilter === 'expiring'
                  ? 'bg-red-600 text-white shadow-xs'
                  : countExpiring > 0
                  ? 'bg-amber-100 text-amber-950 hover:bg-amber-200'
                  : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
              }`}
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>ใกล้หมดสัญญา ({countExpiring})</span>
            </button>
          </div>
        </div>

        <div className="text-xs text-gray-500 font-medium">
          แสดง <strong className="text-purple-950 font-bold">{filteredRooms.length}</strong> ห้องเช่า (ตลาดนัดลาดสวายวินเทจ)
        </div>
      </div>

      {/* Room Directory Grid */}
      {filteredRooms.length === 0 ? (
        <div className="bg-white rounded-2xl border-2 border-dashed border-purple-200 p-12 text-center shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center mx-auto mb-4 shadow-inner">
            <Store className="w-8 h-8" />
          </div>
          <h3 className="text-base font-extrabold text-gray-900">ไม่พบข้อมูลห้องเช่าในหมวดนี้</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-5">
            สามารถเพิ่มห้องเช่าใหม่ได้โดยกดปุ่มด้านล่าง
          </p>
          <button
            type="button"
            onClick={() => setEditRoomModal({ isOpen: true, room: null })}
            className="px-5 py-2.5 bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold rounded-xl shadow-md transition-all active:scale-95 cursor-pointer inline-flex items-center gap-2"
          >
            <PlusCircle className="w-4 h-4" />
            <span>+ เพิ่มห้องเช่า</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredRooms.map(room => {
            const contract = getRoomContract(room);
            const reading = getRoomReading(room.id);
            const invoice = getRoomInvoice(room.id);
            const reservation = !contract ? getRoomReservation(room) : null;

            const isOccupied = room.status === 'occupied' || Boolean(contract);
            const isReserved = !isOccupied && (room.status === 'reserved' || Boolean(reservation));
            const isAvailable = !isOccupied && !isReserved && room.status !== 'maintenance';
            const containerSize = room.container_size || (room.room_no >= '52/34-09' ? '6 เมตร' : '3 เมตร');
            const expiryInfo = contract ? evaluateContractExpiry(contract, room, contractAlertLogs) : null;
            const meterPhotos = extractMeterPhotos(reading);

            return (
              <div
                key={room.id}
                className={`bg-white rounded-2xl shadow-sm border transition-all duration-200 hover:shadow-md flex flex-col justify-between overflow-hidden ${
                  isOccupied
                    ? 'border-purple-200'
                    : isReserved
                    ? 'border-sky-300'
                    : room.status === 'maintenance'
                    ? 'border-red-200 bg-red-50/20'
                    : 'border-emerald-200'
                }`}
              >
                {/* Room Card Header */}
                <div className={`p-4 border-b flex items-start justify-between ${
                  isOccupied
                    ? 'bg-gradient-to-r from-purple-50 to-indigo-50 border-purple-100'
                    : isReserved
                    ? 'bg-gradient-to-r from-sky-50 to-blue-50 border-sky-200'
                    : room.status === 'maintenance'
                    ? 'bg-red-50 border-red-100'
                    : 'bg-emerald-50/60 border-emerald-100'
                }`}>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-black text-gray-900 font-mono tracking-tight">
                        {room.room_no}
                      </span>
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-purple-100 text-purple-900 border border-purple-200">
                        {containerSize}
                      </span>
                    </div>
                    <div className="text-[11px] text-gray-600 mt-0.5 font-medium">
                      ค่าเช่า ฿{(contract?.rent_amount || room.rent_price || 0).toLocaleString()}/เดือน
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* Status badge */}
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                      isOccupied
                        ? 'bg-purple-700 text-white shadow-2xs'
                        : isReserved
                        ? 'bg-sky-600 text-white shadow-2xs'
                        : room.status === 'maintenance'
                        ? 'bg-red-600 text-white'
                        : 'bg-emerald-600 text-white'
                    }`}>
                      {isOccupied ? 'เช่าแล้ว' : isReserved ? 'ติดจอง' : room.status === 'maintenance' ? 'ปิดซ่อม' : 'ว่าง'}
                    </span>

                    {/* Edit room button */}
                    <button
                      type="button"
                      onClick={() => setEditRoomModal({ isOpen: true, room })}
                      className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-white transition-colors cursor-pointer"
                      title="แก้ไขห้องเช่า"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Room Card Body */}
                <div className="p-4 space-y-3 flex-1 text-xs">
                  {isOccupied && contract ? (
                    <div className="space-y-2">
                      {/* Tenant info */}
                      <div className="flex items-center justify-between bg-gray-50 p-2.5 rounded-xl border border-gray-100">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-xs shrink-0">
                            <User className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-extrabold text-gray-900 leading-tight truncate">
                              {contract.tenant_name}
                              {contract.business_type && (
                                <span className="text-[10px] text-purple-700 font-semibold ml-1.5 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200">
                                  {contract.business_type}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-gray-500 font-mono flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <span className="inline-flex items-center gap-1">
                                <Phone className="w-3 h-3 shrink-0" />
                                <span>{contract.phone}</span>
                              </span>
                              {(!contract.lessor_signature || !contract.tenant_signature) && (
                                <span className="font-sans text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                  สัญญาเดิม
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-[9px] text-gray-400 block">สิ้นสุดสัญญา</span>
                          <span className={`text-[10px] font-bold font-mono ${expiryInfo ? 'text-red-700' : 'text-gray-700'}`}>
                            {contract.end_date ? formatThaiDate(contract.end_date) : contract.start_date}
                          </span>
                        </div>
                      </div>

                      {/* Expiry Alert Strip on Room Card */}
                      {expiryInfo && (
                        <div className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-2 ${
                          expiryInfo.severity === 'expired' || expiryInfo.severity === 'critical'
                            ? 'bg-red-50 border-red-200 text-red-800'
                            : expiryInfo.severity === 'high'
                            ? 'bg-orange-50 border-orange-200 text-orange-800'
                            : expiryInfo.severity === 'medium' || expiryInfo.severity === 'notice'
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-sky-50 border-sky-200 text-sky-900'
                        }`}>
                          <span className="flex items-center gap-1 min-w-0 truncate">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{expiryInfo.badgeText}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setContractModal({ isOpen: true, room, contract, autoRenew: true })}
                            className="px-2 py-0.5 rounded-md bg-white/90 hover:bg-white border border-current text-[10px] font-black shrink-0 cursor-pointer"
                          >
                            ต่อสัญญา
                          </button>
                        </div>
                      )}

                      {/* Meter & Bill Status for Selected Month */}
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        {/* Meter status */}
                        <div className="p-2 rounded-lg bg-gray-50 border border-gray-200 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] text-gray-500 font-semibold">มิเตอร์ {selectedMonth}</span>
                            <button
                              type="button"
                              onClick={() => setQuickMeterModal({ isOpen: true, room, contract, reading, invoice })}
                              title="จดมิเตอร์ / ถ่ายรูปหน้าปัดมิเตอร์"
                              className="px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <Camera className="w-3 h-3" />
                              <span>{reading ? 'รูป' : 'จด'}</span>
                            </button>
                          </div>
                          {reading ? (
                            <div className="space-y-1">
                              <div className="text-emerald-700 font-bold flex items-center gap-1">
                                <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">จดแล้ว (฿{((reading.water_amount || 0) + (reading.elec_amount || 0)).toLocaleString()})</span>
                              </div>
                              {meterPhotos.count > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setLightboxState({ isOpen: true, room, reading, contract, invoice })}
                                  className="text-[10px] font-bold text-blue-700 hover:text-blue-900 underline inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Camera className="w-3 h-3" />
                                  <span>ดูรูปมิเตอร์ ({meterPhotos.count}/2)</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setQuickMeterModal({ isOpen: true, room, contract, reading, invoice })}
                              className="text-amber-600 hover:text-amber-800 font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>ยังไม่จดมิเตอร์</span>
                            </button>
                          )}
                        </div>

                        {/* Invoice status (clickable 1-tap open invoice or create bill) */}
                        <div className="p-2 rounded-lg bg-gray-50 border border-gray-200 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] text-gray-500 font-semibold">ใบแจ้งหนี้ {selectedMonth}</span>
                            {invoice && (
                              <button
                                type="button"
                                onClick={() => setInvoiceModal({ isOpen: true, invoice, room, contract, reading })}
                                className="px-1.5 py-0.5 rounded bg-purple-100 hover:bg-purple-200 text-purple-900 text-[10px] font-bold cursor-pointer"
                              >
                                เปิดบิล
                              </button>
                            )}
                          </div>
                          {invoice ? (
                            <button
                              type="button"
                              onClick={() => setInvoiceModal({ isOpen: true, invoice, room, contract, reading })}
                              className={`font-bold flex items-center gap-1 cursor-pointer hover:underline ${
                                invoice.payment_status === 'paid' ? 'text-emerald-700' : 'text-purple-700'
                              }`}
                            >
                              <CreditCard className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {invoice.payment_status === 'paid'
                                  ? 'ชำระแล้ว (SCB)'
                                  : `฿${Number(invoice.total_amount || 0).toLocaleString()}`}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setQuickMeterModal({ isOpen: true, room, contract, reading, invoice })}
                              className="text-gray-500 hover:text-purple-700 font-semibold cursor-pointer"
                            >
                              + กดเพื่อออกบิล
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : isReserved && reservation ? (
                    <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-sky-950 flex items-center gap-1">
                          <CalendarCheck className="w-4 h-4 text-sky-600 shrink-0" />
                          <span>ผู้จอง: {reservation.customer_name}</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-black shrink-0">
                          มัดจำ ฿{Number(reservation.deposit_amount || 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-[11px] text-sky-900 flex items-center justify-between gap-2">
                        <span className="font-mono">โทร. {reservation.phone}</span>
                        {reservation.expected_move_in_date && (
                          <span className="font-bold">นัดเข้าอยู่: {formatThaiDate(reservation.expected_move_in_date)}</span>
                        )}
                      </div>
                      {reservation.note && <div className="text-[10px] text-gray-600 truncate">หมายเหตุ: {reservation.note}</div>}
                    </div>
                  ) : (
                    <div className="py-4 text-center text-gray-400 space-y-1">
                      <div className="text-emerald-600 font-bold text-xs">ห้องเช่าว่างพร้อมให้เช่า</div>
                      <div className="text-[11px] text-gray-500">
                        ห้องเช่าขนาด {containerSize} • ค่าน้ำ {Number(room.water_rate || 18)} บ. • ค่าไฟ {Number(room.elec_rate || 8)} บ.
                      </div>
                    </div>
                  )}
                </div>

                {/* Room Card Action Toolbar (Unblocked for existing tenants even without digital signature) */}
                <div className="p-3 bg-gray-50 border-t border-gray-100 flex items-center gap-1.5">
                  {isOccupied && contract ? (
                    <>
                      {/* View / Edit Tenant & Contract Info */}
                      <button
                        type="button"
                        onClick={() => setContractModal({ isOpen: true, room, contract, autoRenew: false, reservation: null, quickExistingTenant: false })}
                        className="flex-1 min-h-[40px] py-2 px-2 bg-white hover:bg-purple-50 text-purple-900 border border-purple-200 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 shadow-2xs cursor-pointer active:scale-95"
                      >
                        <FileText className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                        <span>ข้อมูล</span>
                      </button>

                      {/* Quick Meter, Photo & Invoice */}
                      <button
                        type="button"
                        onClick={() => setQuickMeterModal({ isOpen: true, room, contract, reading, invoice })}
                        className="flex-1 min-h-[40px] py-2 px-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 shadow-sm cursor-pointer active:scale-95"
                      >
                        <Camera className="w-3.5 h-3.5 shrink-0" />
                        <span>มิเตอร์/บิล</span>
                      </button>

                      {/* Unified Payment & Receipt Modal */}
                      <button
                        type="button"
                        onClick={() => setBillingModal({ isOpen: true, roomId: room.id })}
                        className="flex-1 min-h-[40px] py-2 px-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 shadow-sm cursor-pointer active:scale-95"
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
                        className="flex-1 min-h-[40px] py-2 px-2.5 bg-white hover:bg-sky-50 text-sky-900 border border-sky-300 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                      >
                        <CalendarCheck className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>ดูใบจอง</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setContractModal({ isOpen: true, room, contract: null, autoRenew: false, reservation, quickExistingTenant: false })}
                        className="flex-1 min-h-[40px] py-2 px-2.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-xs font-black shadow-sm transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span>ทำสัญญาเข้าอยู่</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setReservationModal({ isOpen: true, room, reservation: null })}
                        className="min-h-[40px] py-2 px-2.5 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-300 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95 shrink-0"
                      >
                        <CalendarCheck className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>จอง</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setContractModal({ isOpen: true, room, contract: null, autoRenew: false, reservation: null, quickExistingTenant: true })}
                        className="flex-1 min-h-[40px] py-2 px-2.5 bg-amber-500 hover:bg-amber-600 active:scale-95 text-white rounded-xl text-xs font-black shadow-sm transition-all flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <User className="w-3.5 h-3.5 shrink-0" />
                        <span>ผู้เช่าเดิม</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setContractModal({ isOpen: true, room, contract: null, autoRenew: false, reservation: null, quickExistingTenant: false })}
                        className="flex-1 min-h-[40px] py-2 px-2.5 bg-purple-700 hover:bg-purple-800 active:scale-95 text-white rounded-xl text-xs font-black shadow-sm transition-all flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span>สัญญาใหม่</span>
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
          setContractModal({ isOpen: true, room: resvRoom, contract: null, autoRenew: false, reservation: resv });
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
