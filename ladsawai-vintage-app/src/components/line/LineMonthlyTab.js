'use client';

import React, { useState } from 'react';
import { Store, Copy, Check, CalendarClock, Receipt } from 'lucide-react';

function fmtMoney(v) {
  return Number(v || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export default function LineMonthlyTab({ monthly = [] }) {
  const [copiedAcc, setCopiedAcc] = useState(false);

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText('2041252351');
      setCopiedAcc(true);
      setTimeout(() => setCopiedAcc(false), 2000);
    } catch (e) {}
  };

  if (monthly.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center text-stone-500 text-sm">
        ยังไม่มีสัญญาล็อครายเดือนที่เปิดใช้งานหรือค้างชำระในขณะนี้
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {monthly.map((item) => {
        const minDue = item.minDue;
        return (
          <div
            key={item.id}
            className="bg-white rounded-2xl border border-[#8B4513]/20 shadow-xs overflow-hidden"
          >
            {/* Card Header */}
            <div className="bg-[#FAF3EB] px-4 py-3 border-b border-[#8B4513]/15 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#8B4513] text-white flex items-center justify-center shrink-0">
                  <Store className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-extrabold text-sm text-[#3E2723] truncate">
                    ล็อค {item.stalls}
                  </div>
                  <div className="text-xs text-stone-500 truncate">
                    {item.product || 'ทั่วไป'}
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300 shrink-0">
                {item.bookingMonth}
              </span>
            </div>

            {/* Money Breakdown */}
            <div className="p-4 flex flex-col gap-3 text-sm">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-stone-50 rounded-xl p-2">
                  <div className="text-[11px] text-stone-500">ยอดรวม</div>
                  <div className="font-extrabold text-stone-800 text-xs mt-0.5">
                    {fmtMoney(item.totalPrice)}
                  </div>
                </div>
                <div className="bg-emerald-50/70 rounded-xl p-2">
                  <div className="text-[11px] text-emerald-700">ชำระแล้ว</div>
                  <div className="font-extrabold text-emerald-700 text-xs mt-0.5">
                    {fmtMoney(item.paidAmount)}
                  </div>
                </div>
                <div className={`rounded-xl p-2 ${item.remaining > 0 ? 'bg-red-50' : 'bg-emerald-50/70'}`}>
                  <div className="text-[11px] text-stone-600">คงเหลือ</div>
                  <div className={`font-extrabold text-xs mt-0.5 ${item.remaining > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                    {item.remaining > 0 ? fmtMoney(item.remaining) : 'ครบแล้ว'}
                  </div>
                </div>
              </div>

              {/* Milestone Minimum Due */}
              {minDue && (
                <div
                  className={`rounded-xl p-3 border text-xs flex flex-col gap-1.5 ${
                    minDue.allFulfilled
                      ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50/90 border-amber-300 text-amber-950'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-extrabold flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5" />
                      ยอดขั้นต่ำ ณ {minDue.dateLabel}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/80 border border-amber-200">
                      {minDue.badge}
                    </span>
                  </div>

                  {minDue.allFulfilled ? (
                    <div className="font-bold text-emerald-700">
                      ✓ ชำระครบตามเงื่อนไขวันนี้แล้ว
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col gap-1 pt-1 border-t border-amber-200/80">
                        {minDue.lines.map((line) => (
                          <div key={line.key} className="flex justify-between gap-2">
                            <span className="text-amber-950 font-semibold">{line.label}</span>
                            <span className={`font-extrabold shrink-0 ${line.isFulfilled ? 'text-emerald-700' : 'text-amber-950'}`}>
                              {line.isFulfilled ? 'ครบแล้ว' : `${fmtMoney(line.amountDue)} บ.`}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-between items-baseline border-t border-dashed border-amber-400 pt-1.5 font-extrabold">
                        <span>รวมขั้นต่ำที่ต้องชำระวันนี้</span>
                        <span className="text-sm text-red-700">{fmtMoney(minDue.totalMinDueToday)} บาท</span>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Upcoming Phase 2B/2C Service Indicators (honest disabled status until wired) */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="px-3 py-2.5 rounded-xl bg-stone-100 border border-stone-200 text-stone-500 text-xs font-bold text-center">
                  แจ้งลาหยุด / ต่อล็อค
                  <div className="text-[10px] font-medium text-stone-400 mt-0.5">กำลังเปิดใช้งานเร็วๆ นี้</div>
                </div>
                <div className="px-3 py-2.5 rounded-xl bg-stone-100 border border-stone-200 text-stone-500 text-xs font-bold text-center">
                  ส่งสลิปชำระเงิน
                  <div className="text-[10px] font-medium text-stone-400 mt-0.5">กำลังเปิดใช้งานเร็วๆ นี้</div>
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* Bank Transfer Box */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center justify-between gap-3">
        <div className="text-xs text-emerald-950">
          <div className="font-bold text-emerald-700 flex items-center gap-1">
            <Receipt className="w-3.5 h-3.5" /> ช่องทางโอนเงินค่าเช่าล็อค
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
