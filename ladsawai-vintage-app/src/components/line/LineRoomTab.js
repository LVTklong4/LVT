'use client';

import React, { useState, useEffect } from 'react';
import { Home, Droplets, Zap, Copy, Check, CreditCard, ChevronDown, History } from 'lucide-react';

function fmtMoney(v) {
  return Number(v || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function fmtThaiPayDate(isoOrDate) {
  if (!isoOrDate) return '-';
  try {
    const dt = new Date(isoOrDate);
    if (isNaN(dt.getTime())) return String(isoOrDate).split('T')[0];
    return dt.toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
      timeZone: 'Asia/Bangkok'
    });
  } catch (e) {
    return String(isoOrDate).split('T')[0];
  }
}

export default function LineRoomTab({ rooms = [], onOpenSlip }) {
  const [copiedAcc, setCopiedAcc] = useState(false);
  const [expandedIds, setExpandedIds] = useState(() =>
    rooms.length === 1 && rooms[0]?.contractId ? { [rooms[0].contractId]: true } : {}
  );

  useEffect(() => {
    if (rooms.length === 1 && rooms[0]?.contractId) {
      setExpandedIds({ [rooms[0].contractId]: true });
    } else {
      setExpandedIds({});
    }
  }, [rooms]);

  const toggleCard = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText('204-1-25235-1');
    } catch (e) {}
    setCopiedAcc(true);
    setTimeout(() => setCopiedAcc(false), 2000);
  };

  if (rooms.length === 0) {
    return (
      <div className="lvt-ticket-card p-6 text-center text-[#6B5747] text-sm font-semibold">
        ไม่พบสัญญาห้องเช่าที่ผูกกับเบอร์โทรศัพท์นี้
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center gap-2.5 my-0.5">
        <span className="h-[1px] flex-1 bg-[#CBB99B]" />
        <span className="text-xs font-bold text-[#6B5747] tracking-wide">
          รายการห้องเช่าของคุณ ({rooms.length})
        </span>
        <span className="h-[1px] flex-1 bg-[#CBB99B]" />
      </div>

      {rooms.map((rm) => {
        const isExpanded = Boolean(expandedIds[rm.contractId]);
        const totalRoomDebt = rm.invoices.reduce((sum, inv) => sum + (inv.remaining || 0), 0);
        const latestMonth = rm.invoices[0]?.billingMonth || 'ปกติ';

        return (
          <article key={rm.contractId} className="lvt-ticket-card">
            {/* Clickable Vintage Accordion Header */}
            <button
              type="button"
              onClick={() => toggleCard(rm.contractId)}
              aria-expanded={isExpanded}
              className="w-full text-left px-4 py-3.5 bg-gradient-to-b from-[#FFFDF7] to-[#F7F1FA] flex items-center justify-between gap-2.5 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#4C1D70] border-2 border-[#C89B4B] text-[#F7E3B5] flex items-center justify-center shrink-0">
                  <Home className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[17px] font-bold text-[#2A190E] leading-tight">
                    ห้อง {rm.roomNo}
                  </div>
                  <div className="text-xs font-medium text-[#6B5747] mt-0.5">
                    ค่าเช่า ฿{Number(rm.rentAmount || 0).toLocaleString('th-TH')}/ด. • หมดสัญญา {rm.endDate || '-'}
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <span className="bg-[#F3ECFA] border border-[#4C1D70]/40 text-[#4C1D70] text-[12px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap">
                  {latestMonth}
                </span>
                <div className="flex items-center gap-1.5">
                  {!isExpanded && (
                    totalRoomDebt <= 0 ? (
                      <span className="lvt-stamp-settled text-[10px] py-0 px-1.5">ครบแล้ว</span>
                    ) : (
                      <span className="text-[11px] font-bold text-[#B93824] bg-[#FCECE9] border border-[#B93824]/30 px-2 py-0.5 rounded-md tabular-nums">
                        ค้าง {fmtMoney(totalRoomDebt)}
                      </span>
                    )
                  )}
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#6B5747]">
                    <span>{isExpanded ? 'ซ่อน' : 'ดูรายละเอียด'}</span>
                    <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                  </span>
                </div>
              </div>
            </button>

            {isExpanded && (
              <div>
                <div className="lvt-ticket-perforation" aria-hidden="true">
                  <div className="lvt-ticket-dashed" />
                </div>

                <div className="px-3.5 pb-3.5 flex flex-col gap-3">
                  {rm.invoices.length === 0 ? (
                    <div className="text-xs text-[#1D5C3B] bg-[#E9F4ED] border border-[#1D5C3B]/30 rounded-xl p-3 font-bold text-center">
                      ✓ ยังไม่มีใบแจ้งหนี้ห้องเช่าค้างชำระในงวดนี้
                    </div>
                  ) : (
                    rm.invoices.map((inv) => {
                      const isSettled = inv.remaining <= 0;
                      const payments = inv.payments || [];
                      return (
                        <div
                          key={inv.id}
                          className="rounded-xl border-[1.5px] border-[#D8C9B0] bg-[#FCF9F2] overflow-hidden"
                        >
                          <div className="px-3 py-2 bg-[#F4EDE0] border-b border-[#D8C9B0] flex justify-between items-center text-xs">
                            <span className="font-bold text-[#2A190E]">งวด {inv.billingMonth}</span>
                            {isSettled ? (
                              <span className="lvt-stamp-settled text-[10px]">ครบแล้ว</span>
                            ) : (
                              <span className="font-bold text-[#B93824]">ค้างชำระ</span>
                            )}
                          </div>

                          <div className="p-3 flex flex-col gap-2 text-xs">
                            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-[#6B5747] font-semibold">
                              <span>ค่าเช่า: {fmtMoney(inv.rentAmount)}</span>
                              <span className="inline-flex items-center gap-0.5 text-sky-800">
                                <Droplets className="w-3.5 h-3.5" /> น้ำ: {fmtMoney(inv.waterAmount)}
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-amber-800">
                                <Zap className="w-3.5 h-3.5" /> ไฟ: {fmtMoney(inv.elecAmount)}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 border border-[#D8C9B0] rounded-lg overflow-hidden text-center">
                              <div className="py-1.5 px-1 bg-white">
                                <div className="text-[10.5px] text-[#6B5747]">ยอดรวม</div>
                                <div className="font-bold text-[#2A190E] tabular-nums">{fmtMoney(inv.totalAmount)}</div>
                              </div>
                              <div className="py-1.5 px-1 bg-[#E9F4ED] border-l border-[#D8C9B0]">
                                <div className="text-[10.5px] text-[#6B5747]">ชำระแล้ว</div>
                                <div className="font-bold text-[#1D5C3B] tabular-nums">{fmtMoney(inv.paidAmount)}</div>
                              </div>
                              <div className={`py-1.5 px-1 border-l border-[#D8C9B0] ${isSettled ? 'bg-[#E9F4ED]' : 'bg-[#FCECE9]'}`}>
                                <div className="text-[10.5px] text-[#6B5747]">คงเหลือ</div>
                                <div className={`font-bold tabular-nums ${isSettled ? 'text-[#1D5C3B]' : 'text-[#B93824]'}`}>
                                  {isSettled ? 'ครบแล้ว' : fmtMoney(inv.remaining)}
                                </div>
                              </div>
                            </div>

                            {/* Room Invoice Payment History (3 Fixed Columns) */}
                            <div className="rounded-lg border border-[#DDD0B8] bg-white overflow-hidden mt-0.5">
                              <div className="px-2.5 py-1.5 bg-[#F4EDE0] border-b border-[#DDD0B8] flex items-center justify-between text-[11px] font-bold text-[#4A3222]">
                                <span className="inline-flex items-center gap-1">
                                  <History className="w-3 h-3 text-[#8A5A2B]" />
                                  ประวัติการชำระเงิน
                                </span>
                                <span>{payments.length} รายการ</span>
                              </div>
                              {payments.length === 0 ? (
                                <div className="px-2.5 py-2 text-[11px] text-[#8C7866] text-center">
                                  ยังไม่มีประวัติการชำระเงินในงวดนี้
                                </div>
                              ) : (
                                <div className="divide-y divide-[#E9DFCE]">
                                  {payments.map((p) => (
                                    <div
                                      key={p.id}
                                      className="grid grid-cols-[1fr_84px_1fr] items-center px-2.5 py-1.5 text-[11.5px] gap-2"
                                    >
                                      <span className="font-bold text-[#2A190E] tabular-nums whitespace-nowrap text-left">
                                        {fmtThaiPayDate(p.paidAt)}
                                      </span>
                                      <div className="flex items-center justify-center px-1.5 border-x border-[#E2D6C1] min-w-0">
                                        <span className="px-1.5 py-0.5 rounded bg-[#F4EDE0] text-[10.5px] font-semibold text-[#5C3813] truncate">
                                          {p.method}
                                        </span>
                                      </div>
                                      <span className="font-bold text-[#1D5C3B] tabular-nums whitespace-nowrap text-right">
                                        {fmtMoney(p.amount)} บ.
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {rm.invoices.some(inv => inv.remaining > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        const unpaidInv = rm.invoices.find(inv => inv.remaining > 0);
                        if (!unpaidInv) return;
                        onOpenSlip?.({
                          targetType: 'room',
                          targetId: unpaidInv.id,
                          targetMonth: unpaidInv.billingMonth,
                          submissionPurpose: 'payment',
                          title: `ส่งสลิปค่าเช่าห้อง ${rm.roomNo}`,
                          subtitle: `งวด ${unpaidInv.billingMonth} • คงเหลือ ${fmtMoney(unpaidInv.remaining)} บ.`,
                          suggestedAmount: unpaidInv.remaining
                        });
                      }}
                      className="min-h-[48px] py-2.5 px-3 rounded-[10px] border-[1.5px] border-[#3B0764] bg-[#4C1D70] text-[#FAF3E3] shadow-[0_2px_0_#2E064F] text-center cursor-pointer flex flex-col items-center justify-center active:translate-y-px"
                    >
                      <span className="text-[13.5px] font-bold">ส่งสลิปชำระค่าเช่าห้อง</span>
                      <span className="text-[10.5px] text-[#E9D5FF]">คัดลอกเลขบัญชีและแนบสลิป</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </article>
        );
      })}

      <section className="lvt-bank-card flex items-center justify-between gap-3 mt-1" aria-label="ช่องทางโอนเงินค่าเช่าห้อง">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#CBE4D4]">
            <CreditCard className="w-4 h-4 shrink-0" />
            <span>ช่องทางโอนเงินค่าเช่าห้อง (กสิกรไทย)</span>
          </div>
          <div className="text-[20px] font-bold tracking-wide text-white tabular-nums mt-0.5">
            204-1-25235-1
          </div>
          <div className="text-[11.5px] font-medium text-[#CBE4D4]">
            บจก.เดอะเบสพัฒนาและธุรกิจ
          </div>
        </div>
        <button
          type="button"
          onClick={handleCopyAccount}
          className={`min-h-[44px] px-3.5 py-2 rounded-[10px] border-[1.5px] text-[13.5px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-all ${
            copiedAcc
              ? 'bg-white text-[#1D5C3B] border-white'
              : 'bg-[#F7E3B5] text-[#28160C] border-[#9B712B] shadow-[0_2px_0_#8E6524]'
          }`}
        >
          {copiedAcc ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copiedAcc ? 'คัดลอกแล้ว' : 'คัดลอกเลข'}</span>
        </button>
      </section>
    </div>
  );
}
