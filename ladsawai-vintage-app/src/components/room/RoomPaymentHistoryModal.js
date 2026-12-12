'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRoom } from '@/context/RoomContext';
import {
  X, History, CheckCircle2, Clock, Printer, Receipt,
  CreditCard, Banknote, Check, Loader2
} from 'lucide-react';

export default function RoomPaymentHistoryModal({ isOpen, onClose, room, contract, onSelectInvoice }) {
  const { invoices, markInvoicePaid } = useRoom();

  const roomInvoices = useMemo(() => {
    if (!room) return [];
    return (invoices || [])
      .filter(inv => inv.room_id === room.id)
      .sort((a, b) => String(b.billing_month || '').localeCompare(String(a.billing_month || '')));
  }, [invoices, room]);

  const [selectedId, setSelectedId] = useState(null);
  const [payMethod, setPayMethod] = useState('transfer_scb');
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    if (isOpen && roomInvoices.length > 0) {
      const firstUnpaid = roomInvoices.find(i => i.payment_status !== 'paid' && i.status !== 'paid');
      setSelectedId((firstUnpaid || roomInvoices[0]).id);
      setPayMethod('transfer_scb');
    } else if (!isOpen) {
      setSelectedId(null);
    }
  }, [isOpen, roomInvoices]);

  if (!isOpen || !room) return null;

  const selectedInvoice = roomInvoices.find(i => i.id === selectedId) || roomInvoices[0] || null;
  const isSelectedPaid = selectedInvoice && (selectedInvoice.payment_status === 'paid' || selectedInvoice.status === 'paid');

  const handleConfirmPay = async () => {
    if (!selectedInvoice || isSelectedPaid) return;
    setPaying(true);
    try {
      await markInvoicePaid(selectedInvoice.id, {
        payment_method: payMethod,
        payment_date: new Date().toISOString()
      });
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-purple-200 max-w-4xl w-full overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950 px-5 py-3.5 text-white flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">ชำระเงิน & ประวัติการชำระ · ห้อง {room.room_no}</h3>
              <p className="text-[11px] text-purple-200">
                ผู้เช่า: {contract?.tenant_name || '-'} · บัญชี SCB 204-1-25235-1
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 text-purple-200 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body: 2-Column Split (Left/Top = List, Right/Bottom = Payment & Details) */}
        <div className="flex-1 overflow-y-auto md:overflow-hidden flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-gray-200">
          {/* Left Panel: Invoice List */}
          <div className="w-full md:w-1/2 p-4 overflow-y-auto space-y-2.5 text-xs bg-gray-50/50">
            <div className="font-extrabold text-purple-950 text-xs flex items-center justify-between pb-1 border-b border-gray-200">
              <span>รายการบิลค่าเช่าทั้งหมด ({roomInvoices.length})</span>
              <span className="text-[10px] text-gray-500 font-semibold">คลิกเพื่อเลือกดู/รับชำระ</span>
            </div>

            {roomInvoices.length === 0 ? (
              <div className="py-12 text-center text-gray-400 space-y-1.5">
                <Receipt className="w-9 h-9 mx-auto text-gray-300" />
                <p className="font-bold">ยังไม่มีใบแจ้งหนี้สำหรับห้องนี้</p>
              </div>
            ) : (
              roomInvoices.map(inv => {
                const isPaid = inv.payment_status === 'paid' || inv.status === 'paid';
                const isActive = selectedInvoice?.id === inv.id;
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => setSelectedId(inv.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isActive
                        ? 'border-purple-600 bg-purple-50 shadow-sm ring-1 ring-purple-400'
                        : isPaid
                          ? 'bg-white border-emerald-200 hover:bg-emerald-50/40'
                          : 'bg-white border-amber-200 hover:bg-amber-50/40'
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-black text-sm text-gray-900">งวด {inv.billing_month || '-'}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 ${
                          isPaid
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-amber-100 text-amber-800 border border-amber-300'
                        }`}>
                          {isPaid ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {isPaid ? 'ชำระแล้ว' : 'รอชำระ'}
                        </span>
                      </div>
                      <div className="text-[11px] text-gray-500 truncate">{inv.invoice_no}</div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-black text-sm text-purple-950">
                        {Number(inv.total_amount || 0).toLocaleString()} บ.
                      </div>
                      {inv.payment_date && (
                        <div className="text-[10px] text-emerald-700 font-semibold">
                          {new Date(inv.payment_date).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right Panel: Selected Bill Payment / Receipt */}
          <div className="w-full md:w-1/2 p-4 overflow-y-auto text-xs flex flex-col justify-between gap-4 bg-white">
            {selectedInvoice ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b pb-2">
                  <div>
                    <div className="font-extrabold text-sm text-purple-950">งวด {selectedInvoice.billing_month}</div>
                    <div className="text-[11px] text-gray-500 font-mono">{selectedInvoice.invoice_no}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectInvoice?.(selectedInvoice);
                    }}
                    className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{isSelectedPaid ? 'พิมพ์ใบเสร็จ 80mm' : 'ดูใบแจ้งหนี้ / พิมพ์'}</span>
                  </button>
                </div>

                {/* Breakdown */}
                <div className="bg-purple-50/50 border border-purple-100 rounded-xl p-3 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-gray-600">ค่าเช่าห้อง:</span>
                    <span className="font-bold">{Number(selectedInvoice.rent_amount || 0).toLocaleString()} บาท</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">ค่าน้ำประปา:</span>
                    <span className="font-bold">{Number(selectedInvoice.water_amount || 0).toLocaleString()} บาท</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">ค่าไฟฟ้า:</span>
                    <span className="font-bold">{Number(selectedInvoice.elec_amount || 0).toLocaleString()} บาท</span>
                  </div>
                  <div className="flex justify-between border-t border-purple-200 pt-1.5 font-black text-sm text-purple-950">
                    <span>ยอดรวมสุทธิ:</span>
                    <span>{Number(selectedInvoice.total_amount || 0).toLocaleString()} บาท</span>
                  </div>
                </div>

                {isSelectedPaid ? (
                  <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 text-center space-y-1.5">
                    <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                    <div className="font-black text-sm text-emerald-900">ชำระเงินเรียบร้อยแล้ว</div>
                    <div className="text-[11px] text-emerald-700 font-semibold">
                      ช่องทาง: {selectedInvoice.payment_method === 'cash' ? 'เงินสด' : 'โอนเงิน SCB'}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="font-extrabold text-gray-800">เลือกช่องทางการรับชำระเงิน</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPayMethod('transfer_scb')}
                        className={`p-2.5 rounded-xl border-2 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                          payMethod === 'transfer_scb'
                            ? 'border-purple-600 bg-purple-50 text-purple-900'
                            : 'border-gray-200 bg-white text-gray-600'
                        }`}
                      >
                        <CreditCard className="w-4 h-4" />
                        <span>โอนเงิน SCB</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayMethod('cash')}
                        className={`p-2.5 rounded-xl border-2 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                          payMethod === 'cash'
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                            : 'border-gray-200 bg-white text-gray-600'
                        }`}
                      >
                        <Banknote className="w-4 h-4" />
                        <span>เงินสด</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={paying}
                      onClick={handleConfirmPay}
                      className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-sm shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {paying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      <span>{paying ? 'กำลังบันทึก...' : 'ยืนยันรับชำระเงิน'}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-16 text-center text-gray-400 font-bold">
                เลือกรายการบิลทางด้านซ้ายเพื่อดูรายละเอียดและรับชำระเงิน
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
