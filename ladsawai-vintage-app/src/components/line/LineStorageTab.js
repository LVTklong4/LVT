'use client';

import React, { useState, useEffect } from 'react';
import { Package, Calendar, ChevronDown } from 'lucide-react';

export default function LineStorageTab({ storage = [], onOpenSlip }) {
  const [expandedIds, setExpandedIds] = useState(() =>
    storage.length === 1 && storage[0]?.id ? { [storage[0].id]: true } : {}
  );

  useEffect(() => {
    if (storage.length === 1 && storage[0]?.id) {
      setExpandedIds({ [storage[0].id]: true });
    } else {
      setExpandedIds({});
    }
  }, [storage]);

  const toggleCard = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (storage.length === 0) {
    return (
      <div className="lvt-ticket-card p-6 text-center text-[#6B5747] text-sm font-semibold">
        ไม่พบรายการฝากของที่เปิดใช้งานอยู่
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center gap-2.5 my-0.5">
        <span className="h-[1px] flex-1 bg-[#CBB99B]" />
        <span className="text-xs font-bold text-[#6B5747] tracking-wide">
          รายการฝากของของคุณ ({storage.length})
        </span>
        <span className="h-[1px] flex-1 bg-[#CBB99B]" />
      </div>

      {storage.map((item) => {
        const isExpanded = Boolean(expandedIds[item.id]);
        const isOverdue = typeof item.daysLeft === 'number' && item.daysLeft < 0;
        const isExpiringSoon = typeof item.daysLeft === 'number' && item.daysLeft >= 0 && item.daysLeft <= 2;

        return (
          <article key={item.id} className="lvt-ticket-card">
            <button
              type="button"
              onClick={() => toggleCard(item.id)}
              aria-expanded={isExpanded}
              className="w-full text-left px-4 py-3.5 bg-gradient-to-b from-[#FFFDF7] to-[#FAF4E8] flex items-center justify-between gap-2.5 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#8A4212] border-2 border-[#C89B4B] text-[#F7E3B5] flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[17px] font-bold text-[#2A190E] leading-tight truncate">
                    ฝากของ ล็อค {item.stallName}
                  </div>
                  <div className="text-xs font-medium text-[#6B5747] mt-0.5 truncate">
                    {item.ownerName || '-'}
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-bold border whitespace-nowrap ${
                    isOverdue
                      ? 'bg-[#FCECE9] text-[#B93824] border-[#B93824]/40'
                      : isExpiringSoon
                        ? 'bg-[#F7E3B5] text-[#5C3813] border-[#8A5A2B]'
                        : 'bg-[#E9F4ED] text-[#1D5C3B] border-[#1D5C3B]/40'
                  }`}
                >
                  {isOverdue
                    ? `เกินกำหนด ${Math.abs(item.daysLeft)} วัน`
                    : typeof item.daysLeft === 'number'
                      ? `เหลือ ${item.daysLeft} วัน`
                      : item.status}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#6B5747]">
                  <span>{isExpanded ? 'ซ่อน' : 'ดูรายละเอียด'}</span>
                  <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                </span>
              </div>
            </button>

            {isExpanded && (
              <div>
                <div className="lvt-ticket-perforation" aria-hidden="true">
                  <div className="lvt-ticket-dashed" />
                </div>

                <div className="px-3.5 pb-3.5 flex flex-col gap-2.5 text-xs text-[#2A190E]">
                  <div className="px-3 py-2.5 rounded-[10px] bg-[#F4EDE0] border border-[#D7C7AC] flex items-center justify-between gap-2">
                    <span className="text-[#6B5747] font-semibold inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#3A2214]" /> ระยะเวลาฝาก
                    </span>
                    <span className="font-bold tabular-nums">
                      {item.startDate || '-'} ถึง {item.endDate || '-'}
                    </span>
                  </div>
                  {item.note && (
                    <div className="text-xs text-[#6B5747] bg-[#FCF9F2] rounded-[10px] p-2.5 border border-[#DDD0B8]">
                      หมายเหตุ: {item.note}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onOpenSlip?.({
                        targetType: 'storage',
                        targetId: item.id,
                        targetMonth: item.endDate || '',
                        submissionPurpose: 'payment',
                        title: `ส่งสลิปค่าฝากของ ล็อค ${item.stallName}`,
                        subtitle: `${item.ownerName || '-'} • ครบกำหนด ${item.endDate || '-'}`,
                        suggestedAmount: ''
                      })
                    }
                    className="min-h-[48px] py-2.5 px-3 rounded-[10px] border-[1.5px] border-[#5C2A09] bg-[#8A4212] text-[#FAF3E3] shadow-[0_2px_0_#4A2006] text-center cursor-pointer flex flex-col items-center justify-center active:translate-y-px"
                  >
                    <span className="text-[13.5px] font-bold">ส่งสลิปชำระค่าฝากของ</span>
                    <span className="text-[10.5px] text-[#FDE68A]">คัดลอกเลขบัญชีและแนบสลิป</span>
                  </button>
                </div>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
