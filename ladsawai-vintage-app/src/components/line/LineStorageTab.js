'use client';

import React from 'react';
import { Package, Calendar } from 'lucide-react';

export default function LineStorageTab({ storage = [] }) {
  if (storage.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center text-stone-500 text-sm">
        ไม่พบรายการฝากของที่เปิดใช้งานอยู่
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {storage.map((item) => {
        const isOverdue = typeof item.daysLeft === 'number' && item.daysLeft < 0;
        const isExpiringSoon = typeof item.daysLeft === 'number' && item.daysLeft >= 0 && item.daysLeft <= 2;

        return (
          <div
            key={item.id}
            className={`bg-white rounded-2xl border shadow-xs overflow-hidden ${
              isOverdue ? 'border-red-300' : isExpiringSoon ? 'border-amber-300' : 'border-orange-200'
            }`}
          >
            <div className="bg-orange-50 px-4 py-3 border-b border-orange-200/70 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-extrabold text-sm text-orange-950">ฝากของ ล็อค {item.stallName}</div>
                  <div className="text-[11px] text-orange-700 font-semibold">{item.ownerName || '-'}</div>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                  isOverdue
                    ? 'bg-red-100 text-red-800 border border-red-200'
                    : isExpiringSoon
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                }`}
              >
                {isOverdue
                  ? `เกินกำหนด ${Math.abs(item.daysLeft)} วัน`
                  : typeof item.daysLeft === 'number'
                    ? `เหลือ ${item.daysLeft} วัน`
                    : item.status}
              </span>
            </div>

            <div className="p-4 flex flex-col gap-2 text-xs text-stone-700">
              <div className="flex items-center justify-between">
                <span className="text-stone-500 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> ระยะเวลาฝาก
                </span>
                <span className="font-bold text-stone-900">
                  {item.startDate || '-'} ถึง {item.endDate || '-'}
                </span>
              </div>
              {item.note && (
                <div className="text-[11px] text-stone-500 bg-stone-50 rounded-lg p-2 border border-stone-100">
                  หมายเหตุ: {item.note}
                </div>
              )}
              <div className="px-3 py-2.5 mt-1 rounded-xl bg-stone-100 border border-stone-200 text-stone-500 text-xs font-bold text-center">
                ต่ออายุ / ส่งสลิปฝากของผ่าน LINE
                <div className="text-[10px] font-medium text-stone-400 mt-0.5">กำลังเปิดใช้งานในขั้นตอนถัดไป</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
