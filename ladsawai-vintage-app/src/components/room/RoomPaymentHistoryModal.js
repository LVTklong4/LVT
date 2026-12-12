'use client';

import React, { useMemo } from 'react';
import { useRoom } from '@/context/RoomContext';
import { X, History, CheckCircle2, Clock, Printer, Receipt } from 'lucide-react';

export default function RoomPaymentHistoryModal({ isOpen, onClose, room, contract, onSelectInvoice }) {
  const { invoices } = useRoom();

  const roomInvoices = useMemo(() => {
    if (!room) return [];
    return (invoices || [])
      .filter(inv => inv.room_id === room.id)
      .sort((a, b) => String(b.billing_month || '').localeCompare(String(a.billing_month || '')));
  }, [invoices, room]);

  if (!isOpen || !room) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-purple-200 max-w-xl w-full overflow-hidden flex flex-col max-h-[88dvh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950 px-5 py-3.5 text-white flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-extrabold text-sm">ประวัติการชำระเงิน · ห้อง {room.room_no}</h3>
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
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto flex-1 space-y-2.5 text-xs">
          {roomInvoices.length === 0 ? (
            <div className="py-12 text-center text-gray-400 space-y-1.5">
              <Receipt className="w-9 h-9 mx-auto text-gray-300" />
              <p className="font-bold">ยังไม่มีประวัติใบแจ้งหนี้ / การชำระเงินสำหรับห้องนี้</p>
            </div>
          ) : (
            roomInvoices.map(inv => {
              const isPaid = inv.status === 'paid' || inv.status === 'ชำระแล้ว';
              return (
                <div
                  key={inv.id}
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-all ${
                    isPaid
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-amber-50/50 border-amber-200'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-sm text-gray-900">
                        งวด {inv.billing_month || '-'}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 ${
                        isPaid
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-amber-100 text-amber-800 border border-amber-300'
                      }`}>
                        {isPaid ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        {isPaid ? 'ชำระแล้ว' : 'รอชำระ'}
                      </span>
                    </div>
                    <div className="text-[11px] text-gray-500">
                      เลขที่บิล: <span className="font-semibold text-gray-700">{inv.invoice_no}</span>
                      {inv.payment_method ? ` · ช่องทาง: ${inv.payment_method}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <div className="text-right">
                      <div className="font-black text-base text-purple-950">
                        {Number(inv.total_amount || 0).toLocaleString()} บาท
                      </div>
                      {inv.paid_at && (
                        <div className="text-[10px] text-emerald-700 font-semibold">
                          ชำระเมื่อ {new Date(inv.paid_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectInvoice?.(inv);
                      }}
                      className="px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{isPaid ? 'ดูใบเสร็จ' : 'ดูบิล / ชำระ'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
