'use client';

import React, { useState } from 'react';
import { Home, Droplets, Zap, Copy, Check, Receipt } from 'lucide-react';

function fmtMoney(v) {
  return Number(v || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export default function LineRoomTab({ rooms = [] }) {
  const [copiedAcc, setCopiedAcc] = useState(false);

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText('2041252351');
      setCopiedAcc(true);
      setTimeout(() => setCopiedAcc(false), 2000);
    } catch (e) {}
  };

  if (rooms.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center text-stone-500 text-sm">
        ไม่พบสัญญาห้องเช่าที่ผูกกับเบอร์โทรศัพท์นี้
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {rooms.map((rm) => (
        <div
          key={rm.contractId}
          className="bg-white rounded-2xl border border-purple-200 shadow-xs overflow-hidden"
        >
          <div className="bg-purple-50 px-4 py-3 border-b border-purple-200/70 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-purple-700 text-white flex items-center justify-center shrink-0">
                <Home className="w-4 h-4" />
              </div>
              <div>
                <div className="font-extrabold text-sm text-purple-950">ห้องเช่า {rm.roomNo}</div>
                <div className="text-[11px] text-purple-700 font-semibold">
                  หมดสัญญา: {rm.endDate || '-'}
                </div>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-white text-purple-800 border border-purple-200">
              ฿{Number(rm.rentAmount || 0).toLocaleString('th-TH')}/ด.
            </span>
          </div>

          <div className="p-4 flex flex-col gap-3">
            {rm.invoices.length === 0 ? (
              <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3 font-bold text-center">
                ✓ ยังไม่มีใบแจ้งหนี้ห้องเช่าค้างชำระในงวดนี้
              </div>
            ) : (
              rm.invoices.map((inv) => (
                <div
                  key={inv.id}
                  className="rounded-xl border border-purple-100 bg-purple-50/30 p-3 flex flex-col gap-2 text-xs"
                >
                  <div className="flex justify-between items-center">
                    <span className="font-extrabold text-purple-950">งวด {inv.billingMonth}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        inv.remaining > 0
                          ? 'bg-red-100 text-red-800 border border-red-200'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      }`}
                    >
                      {inv.remaining > 0 ? 'ค้างชำระ' : 'ชำระครบแล้ว'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-stone-600 font-medium">
                    <span>ค่าเช่า: {fmtMoney(inv.rentAmount)}</span>
                    <span className="inline-flex items-center gap-0.5 text-sky-700">
                      <Droplets className="w-3 h-3" /> น้ำ: {fmtMoney(inv.waterAmount)}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-amber-700">
                      <Zap className="w-3 h-3" /> ไฟ: {fmtMoney(inv.elecAmount)}
                    </span>
                  </div>

                  <div className="flex justify-between items-baseline border-t border-purple-200/60 pt-2 font-bold">
                    <span className="text-stone-600">
                      รวม {fmtMoney(inv.totalAmount)} | ชำระแล้ว {fmtMoney(inv.paidAmount)}
                    </span>
                    <span className={`text-sm font-extrabold ${inv.remaining > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                      {inv.remaining > 0 ? `ค้าง ${fmtMoney(inv.remaining)} บ.` : '0.00 บ.'}
                    </span>
                  </div>
                </div>
              ))
            )}

            <div className="px-3 py-2.5 rounded-xl bg-stone-100 border border-stone-200 text-stone-500 text-xs font-bold text-center">
              ส่งสลิปค่าเช่าห้องผ่าน LINE
              <div className="text-[10px] font-medium text-stone-400 mt-0.5">กำลังเปิดใช้งานในขั้นตอนถัดไป</div>
            </div>
          </div>
        </div>
      ))}

      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center justify-between gap-3">
        <div className="text-xs text-emerald-950">
          <div className="font-bold text-emerald-700 flex items-center gap-1">
            <Receipt className="w-3.5 h-3.5" /> ช่องทางโอนเงินค่าเช่าห้อง
          </div>
          <div className="font-black text-base mt-0.5 tracking-wide">204-1-25235-1</div>
          <div className="text-[11px] font-semibold text-emerald-800">
            ธนาคารกสิกรไทย • บจก.เดอะเบสพัฒนาและธุรกิจ
          </div>
        </div>
        <button
          type="button"
          onClick={handleCopyAccount}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95"
        >
          {copiedAcc ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copiedAcc ? 'คัดลอกแล้ว' : 'คัดลอกเลข'}</span>
        </button>
      </div>
    </div>
  );
}
