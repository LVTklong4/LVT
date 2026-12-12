'use client';

import React, { useState } from 'react';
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
  History
} from 'lucide-react';
import RoomContractModal from './RoomContractModal';
import RoomMeterModal from './RoomMeterModal';
import RoomInvoiceModal from './RoomInvoiceModal';
import RoomAddEditModal from './RoomAddEditModal';
import RoomPaymentHistoryModal from './RoomPaymentHistoryModal';

export default function RoomGrid() {
  const { rooms, contracts, meterReadings, invoices, selectedMonth, generateInvoice } = useRoom();

  const [contractModal, setContractModal] = useState({ isOpen: false, room: null, contract: null });
  const [meterModal, setMeterModal] = useState({ isOpen: false, room: null, contract: null });
  const [invoiceModal, setInvoiceModal] = useState({ isOpen: false, invoice: null, room: null, contract: null, reading: null });
  const [historyModal, setHistoryModal] = useState({ isOpen: false, room: null, contract: null });
  const [editRoomModal, setEditRoomModal] = useState({ isOpen: false, room: null });
  const [sizeFilter, setSizeFilter] = useState('all'); // 'all', '3m', '6m'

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

  // Metrics
  const totalRooms = rooms.length;
  const occupiedRooms = rooms.filter(r => r.status === 'occupied' || Boolean(getRoomContract(r))).length;
  const availableRooms = totalRooms - occupiedRooms;

  const currentMonthInvoices = invoices.filter(i => i.billing_month === selectedMonth);
  const totalInvoiced = currentMonthInvoices.reduce((sum, i) => sum + (parseFloat(i.total_amount) || 0), 0);
  const totalPaid = currentMonthInvoices
    .filter(i => i.payment_status === 'paid')
    .reduce((sum, i) => sum + (parseFloat(i.total_amount) || 0), 0);

  // Filter rooms by container size
  const filteredRooms = rooms.filter(r => {
    const is6m = r.container_size === '6 เมตร' || r.room_no >= '52/34-09';
    if (sizeFilter === '3m') return !is6m;
    if (sizeFilter === '6m') return is6m;
    return true;
  });

  const count3m = rooms.filter(r => r.container_size === '3 เมตร' || r.room_no < '52/34-09').length;
  const count6m = rooms.filter(r => r.container_size === '6 เมตร' || r.room_no >= '52/34-09').length;

  // Quick invoice generator callback from meter modal
  const handleAutoInvoice = async (reading) => {
    const room = rooms.find(r => r.id === reading.room_id);
    const contract = getRoomContract(room);
    if (!room) return;

    const res = await generateInvoice({
      room_id: room.id,
      room_no: room.room_no,
      contract_id: contract?.id || null,
      billing_month: reading.billing_month,
      due_date: `${reading.billing_month}-05`,
      rent_amount: contract?.rent_amount || room.rent_price || 0,
      water_amount: reading.water_amount,
      elec_amount: reading.elec_amount,
      common_fee: 0,
      other_fees: 0,
      discount: 0
    });

    setMeterModal({ isOpen: false, room: null, contract: null });
    if (res.success && res.invoice) {
      setInvoiceModal({
        isOpen: true,
        invoice: res.invoice,
        room,
        contract,
        reading
      });
    }
  };

  return (
    <div className="space-y-6">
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
            <div className="text-[11px] font-bold text-gray-500">อัตราการเช่า (Occupancy)</div>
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
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSizeFilter('all')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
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
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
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
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                sizeFilter === '6m'
                  ? 'bg-purple-700 text-white shadow-xs'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              ขนาด 6 เมตร ({count6m})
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

            const isOccupied = room.status === 'occupied' || Boolean(contract);
            const isAvailable = !isOccupied && room.status !== 'maintenance';
            const containerSize = room.container_size || (room.room_no >= '52/34-09' ? '6 เมตร' : '3 เมตร');

            return (
              <div
                key={room.id}
                className={`bg-white rounded-2xl shadow-sm border transition-all duration-200 hover:shadow-md flex flex-col justify-between overflow-hidden ${
                  isOccupied
                    ? 'border-purple-200'
                    : room.status === 'maintenance'
                    ? 'border-red-200 bg-red-50/20'
                    : 'border-emerald-200'
                }`}
              >
                {/* Room Card Header */}
                <div className={`p-4 border-b flex items-start justify-between ${
                  isOccupied
                    ? 'bg-gradient-to-r from-purple-50 to-indigo-50 border-purple-100'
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
                        : room.status === 'maintenance'
                        ? 'bg-red-600 text-white'
                        : 'bg-emerald-600 text-white'
                    }`}>
                      {isOccupied ? 'เช่าแล้ว' : room.status === 'maintenance' ? 'ปิดซ่อม' : 'ว่าง'}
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
                            <div className="text-[10px] text-gray-500 font-mono flex items-center gap-1 mt-0.5">
                              <Phone className="w-3 h-3 shrink-0" />
                              <span>{contract.phone}</span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-[9px] text-gray-400 block">เริ่มสัญญา</span>
                          <span className="text-[10px] font-bold text-gray-700 font-mono">{contract.start_date}</span>
                        </div>
                      </div>

                      {/* Meter & Bill Status for Selected Month */}
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        {/* Meter status */}
                        <div className="p-2 rounded-lg bg-gray-50 border border-gray-200">
                          <div className="text-[10px] text-gray-500 font-semibold mb-0.5">มิเตอร์ {selectedMonth}</div>
                          {reading ? (
                            <div className="text-emerald-700 font-bold flex items-center gap-1">
                              <CheckCircle className="w-3.5 h-3.5" />
                              <span>จดแล้ว (฿{(reading.water_amount + reading.elec_amount).toLocaleString()})</span>
                            </div>
                          ) : (
                            <div className="text-amber-600 font-bold flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              <span>ยังไม่จดมิเตอร์</span>
                            </div>
                          )}
                        </div>

                        {/* Invoice status */}
                        <div className="p-2 rounded-lg bg-gray-50 border border-gray-200">
                          <div className="text-[10px] text-gray-500 font-semibold mb-0.5">ใบแจ้งหนี้ {selectedMonth}</div>
                          {invoice ? (
                            <div className={`font-bold flex items-center gap-1 ${
                              invoice.payment_status === 'paid' ? 'text-emerald-700' : 'text-purple-700'
                            }`}>
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>
                                {invoice.payment_status === 'paid' ? 'ชำระแล้ว (SCB)' : `฿${invoice.total_amount.toLocaleString()}`}
                              </span>
                            </div>
                          ) : (
                            <div className="text-gray-400 font-medium">ยังไม่ออกบิล</div>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-4 text-center text-gray-400 space-y-1">
                      <div className="text-emerald-600 font-bold text-xs">ห้องเช่าว่างพร้อมให้เช่า</div>
                      <div className="text-[11px] text-gray-500">
                        ห้องเช่าขนาด {containerSize} • ค่าน้ำ 18 บ. • ค่าไฟ 8 บ.
                      </div>
                    </div>
                  )}
                </div>

                {/* Room Card Action Toolbar */}
                <div className="p-3 bg-gray-50 border-t border-gray-100 flex items-center gap-2">
                  {isOccupied && contract?.lessor_signature && contract?.tenant_signature ? (
                    <>
                      {/* View / Edit Contract */}
                      <button
                        type="button"
                        onClick={() => setContractModal({ isOpen: true, room, contract })}
                        className="flex-1 py-1.5 px-2 bg-white hover:bg-purple-50 text-purple-900 border border-purple-200 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 shadow-2xs cursor-pointer active:scale-95"
                      >
                        <FileText className="w-3.5 h-3.5 text-purple-600" />
                        <span>{contract?.lessor_signature && contract?.tenant_signature ? 'ดูสัญญา' : 'สัญญา'}</span>
                      </button>

                      {/* Invoice (Meter + 80mm Invoice) */}
                      <button
                        type="button"
                        onClick={() => {
                          if (invoice) {
                            setInvoiceModal({
                              isOpen: true,
                              invoice,
                              room,
                              contract,
                              reading
                            });
                          } else {
                            setMeterModal({ isOpen: true, room, contract });
                          }
                        }}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 shadow-2xs cursor-pointer active:scale-95 ${
                          invoice
                            ? 'bg-purple-700 hover:bg-purple-800 text-white'
                            : 'bg-white hover:bg-amber-50 text-amber-900 border border-amber-300'
                        }`}
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>ใบแจ้งหนี้</span>
                      </button>

                      {/* Payment / History (Requires invoice first) */}
                      <button
                        type="button"
                        disabled={!invoice}
                        onClick={() => setHistoryModal({ isOpen: true, room, contract })}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 shadow-2xs ${
                          invoice
                            ? 'bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-200 cursor-pointer active:scale-95'
                            : 'bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed opacity-60'
                        }`}
                        title={invoice ? 'รับชำระเงิน / ประวัติการชำระเงิน' : 'กรุณาออกใบแจ้งหนี้ก่อน'}
                      >
                        <History className="w-3.5 h-3.5 text-emerald-600" />
                        <span>ชำระเงิน</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setContractModal({ isOpen: true, room, contract: contract || null })}
                      className="w-full py-2 px-3 bg-purple-700 hover:bg-purple-800 active:scale-95 text-white rounded-xl text-xs font-black shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <FileText className="w-4 h-4" />
                      <span>{contract ? 'ดำเนินการทำสัญญา (รอลงนาม)' : 'ทำสัญญาเช่า (เสียบบัตรประชาชน)'}</span>
                    </button>
                      <CreditCard className="w-4 h-4 text-amber-300" />
                      <span>ทำสัญญาเช่า (เสียบบัตรประชาชน)</span>
                    </button>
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
        onClose={() => setContractModal({ isOpen: false, room: null, contract: null })}
        room={contractModal.room}
        existingContract={contractModal.contract}
      />

      <RoomMeterModal
        isOpen={meterModal.isOpen}
        onClose={() => setMeterModal({ isOpen: false, room: null, contract: null })}
        room={meterModal.room}
        contract={meterModal.contract}
        onGenerateInvoice={handleAutoInvoice}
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

      <RoomPaymentHistoryModal
        isOpen={historyModal.isOpen}
        onClose={() => setHistoryModal({ isOpen: false, room: null, contract: null })}
        room={historyModal.room}
        contract={historyModal.contract}
        onSelectInvoice={(inv) => {
          setInvoiceModal({
            isOpen: true,
            invoice: inv,
            room: historyModal.room,
            contract: historyModal.contract,
            reading: null
          });
        }}
      />
    </div>
  );
}
