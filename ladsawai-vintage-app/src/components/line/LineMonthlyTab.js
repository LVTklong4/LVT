'use client';

import React, { useState, useEffect } from 'react';
import { Copy, Check, Calendar, CreditCard, ChevronDown, History, Image as ImageIcon, X } from 'lucide-react';

const DAY_LABEL_STYLES = {
  3: 'bg-[#E9F4ED] text-[#1D5C3B] border-[#1D5C3B]/30',
  5: 'bg-[#EBF4FA] text-[#1E4E79] border-[#1E4E79]/30',
  6: 'bg-[#F3ECFA] text-[#4C1D70] border-[#4C1D70]/30',
  0: 'bg-[#FCECE9] text-[#B93824] border-[#B93824]/30'
};

function fmtMoney(v) {
  const num = Math.round(Number(v || 0) * 100) / 100;
  const hasFrac = Math.abs(num % 1) > 0.0001;
  return num.toLocaleString('th-TH', {
    minimumFractionDigits: hasFrac ? 2 : 0,
    maximumFractionDigits: hasFrac ? 2 : 0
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

export default function LineMonthlyTab({ monthly = [], onOpenLeave, onOpenNonRenewal, onOpenSlip }) {
  const [copiedAcc, setCopiedAcc] = useState(false);
  const [slipLightboxUrl, setSlipLightboxUrl] = useState('');
  const [expandedIds, setExpandedIds] = useState(() =>
    monthly.length === 1 && monthly[0]?.id ? { [monthly[0].id]: true } : {}
  );

  useEffect(() => {
    if (monthly.length === 1 && monthly[0]?.id) {
      setExpandedIds({ [monthly[0].id]: true });
    } else {
      setExpandedIds({});
    }
  }, [monthly]);

  const toggleCard = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText('204-1-25235-1');
    } catch (e) {
      const temp = document.createElement('textarea');
      temp.value = '204-1-25235-1';
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      try { document.execCommand('copy'); } catch (_) {}
      document.body.removeChild(temp);
    }
    setCopiedAcc(true);
    setTimeout(() => setCopiedAcc(false), 2000);
  };

  if (monthly.length === 0) {
    return (
      <div className="lvt-ticket-card p-6 text-center text-[#6B5747] text-sm font-semibold">
        ยังไม่มีรายการเช่าล็อครายเดือนที่เปิดใช้งานหรือค้างชำระในขณะนี้
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center gap-2.5 my-0.5">
        <span className="h-[1px] flex-1 bg-[#CBB99B]" />
        <span className="text-xs font-bold text-[#6B5747] tracking-wide">
          รายการค่าเช่าล็อคของคุณ ({monthly.length})
        </span>
        <span className="h-[1px] flex-1 bg-[#CBB99B]" />
      </div>

      {monthly.map((item) => {
        const minDue = item.minDue;
        const isExpanded = Boolean(expandedIds[item.id]);
        const isSettled = item.remaining <= 0;
        const payments = item.payments || [];
        const slipHistory = Array.isArray(item.slipHistory) ? item.slipHistory : [];
        const totalHistoryCount = payments.length + slipHistory.length;
        const dayStalls = Array.isArray(item.dayStalls) ? item.dayStalls : [];
        const hasMultiStallDay = dayStalls.some(d => String(d.stallsText || '').includes(','));

        return (
          <article key={item.id} className="lvt-ticket-card">
            {/* Clickable Vintage Accordion Header */}
            <button
              type="button"
              onClick={() => toggleCard(item.id)}
              aria-expanded={isExpanded}
              className="w-full text-left px-3.5 py-3 bg-gradient-to-b from-[#FFFDF7] to-[#FAF4E8] flex items-start justify-between gap-2.5 cursor-pointer active:bg-[#F4EBD9] transition-colors"
            >
              <div className="min-w-0 flex-1">
                {dayStalls.length > 0 ? (
                  <div className="flex items-center gap-1 flex-nowrap overflow-hidden">
                    {dayStalls.map((ds, idx) => (
                      <React.Fragment key={ds.dayNum}>
                        {idx > 0 && (
                          <span className="text-[#C7B293] text-[11px] font-bold shrink-0 select-none">|</span>
                        )}
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[11.5px] font-extrabold tabular-nums leading-tight min-w-0 truncate ${
                            DAY_LABEL_STYLES[ds.dayNum] || 'bg-[#F4EDE0] text-[#2A190E] border-[#C7B293]'
                          }`}
                          title={`${ds.shortLabel} ${ds.stallsText}`}
                        >
                          <span className="truncate">{ds.shortLabel} {ds.stallsText}</span>
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                ) : (
                  <div className="text-[16px] font-bold text-[#2A190E] leading-tight truncate">
                    ล็อค {item.stalls}
                  </div>
                )}
                <div className="text-xs font-semibold text-[#6B5747] mt-1 truncate">
                  {item.product || 'ทั่วไป'}
                </div>
              </div>

              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <span className="bg-[#F7E3B5] border border-[#8A5A2B] text-[#5C3813] text-[11.5px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap">
                  {item.bookingMonth}
                </span>
                <div className="flex items-center gap-1.5">
                  {!isExpanded && (
                    isSettled ? (
                      <span className="lvt-stamp-settled text-[10px] py-0 px-1.5">ครบแล้ว</span>
                    ) : (
                      <span className="text-[11px] font-bold text-[#B93824] bg-[#FCECE9] border border-[#B93824]/30 px-2 py-0.5 rounded-md tabular-nums">
                        ค้าง {fmtMoney(item.remaining)}
                      </span>
                    )
                  )}
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#6B5747]">
                    <span>{isExpanded ? 'ซ่อน' : 'ดูเพิ่ม'}</span>
                    <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                  </span>
                </div>
              </div>
            </button>

            {/* Expandable Ticket Details */}
            {isExpanded && (
              <div>
                {/* Perforated Ticket Divider */}
                <div className="lvt-ticket-perforation" aria-hidden="true">
                  <div className="lvt-ticket-dashed" />
                </div>

                {/* Full Per-Day Stall List when any day has multiple stalls */}
                {hasMultiStallDay && (
                  <div className="mx-3.5 mb-2.5 px-3 py-2 rounded-[10px] bg-[#FAF4E8] border border-[#DDD0B8] flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {dayStalls.map((ds) => (
                      <span key={ds.dayNum} className="font-bold text-[#2A190E] tabular-nums">
                        <span className="text-[#6B5747]">{ds.shortLabel}</span> {ds.stallsText}
                      </span>
                    ))}
                  </div>
                )}

                {/* 3-Column Financial Ledger Grid */}
                <div className="grid grid-cols-3 mx-3.5 mt-1 mb-3 border-[1.5px] border-[#D8C9B0] rounded-xl bg-[#FCF9F2] overflow-hidden">
                  <div className="py-2.5 px-1.5 text-center flex flex-col items-center justify-center gap-0.5">
                    <span className="text-[11.5px] font-semibold text-[#6B5747]">ยอดรวม</span>
                    <span className="text-[15.5px] font-bold text-[#2A190E] tabular-nums">
                      {fmtMoney(item.totalPrice)}
                    </span>
                  </div>
                  <div className="py-2.5 px-1.5 text-center flex flex-col items-center justify-center gap-0.5 border-l-[1.5px] border-[#D8C9B0] bg-[#E9F4ED]">
                    <span className="text-[11.5px] font-semibold text-[#6B5747]">ชำระแล้ว</span>
                    <span className="text-[15.5px] font-bold text-[#1D5C3B] tabular-nums">
                      {fmtMoney(item.paidAmount)}
                    </span>
                  </div>
                  <div
                    className={`py-2.5 px-1.5 text-center flex flex-col items-center justify-center gap-0.5 border-l-[1.5px] border-[#D8C9B0] ${
                      isSettled ? 'bg-[#E9F4ED]' : 'bg-[#FCECE9]'
                    }`}
                  >
                    <span className="text-[11.5px] font-semibold text-[#6B5747]">คงเหลือ</span>
                    {isSettled ? (
                      <span className="lvt-stamp-settled">ครบแล้ว</span>
                    ) : (
                      <span className="text-[15.5px] font-bold text-[#B93824] tabular-nums">
                        {fmtMoney(item.remaining)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Milestone Minimum Due Condition Box */}
                {minDue && (
                  <div
                    className="mx-3.5 mb-3 px-3 py-2.5 bg-[#F4EDE0] border-[1.5px] border-[#D7C7AC] rounded-[10px] flex flex-col gap-1.5"
                    style={{ borderLeftWidth: '5px', borderLeftColor: minDue.allFulfilled ? '#1D5C3B' : '#B93824' }}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#2A190E]">
                        <Calendar className="w-4 h-4 text-[#3A2214] shrink-0" />
                        ยอดขั้นต่ำ ณ {minDue.dateLabel}
                      </span>
                      <span className="text-[11px] font-bold text-[#5E3A14] bg-[#F6E4B8] border border-[#C89B4B] rounded-full px-2.5 py-0.5">
                        {minDue.badge}
                      </span>
                    </div>

                    {minDue.allFulfilled ? (
                      <div className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#1D5C3B]">
                        <Check className="w-4 h-4 stroke-[2.6]" />
                        ชำระครบตามเงื่อนไขวันนี้แล้ว
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1 pt-1 border-t border-[#D7C7AC] text-xs">
                        {minDue.lines.map((line) => (
                          <div key={line.key} className="flex justify-between items-baseline gap-2">
                            <span className="font-semibold text-[#2A190E]">{line.label}</span>
                            <span
                              className={`font-bold tabular-nums shrink-0 ${
                                line.isFulfilled ? 'text-[#1D5C3B]' : 'text-[#2A190E]'
                              }`}
                            >
                              {line.isFulfilled ? 'ครบแล้ว' : `${fmtMoney(line.amountDue)} บ.`}
                            </span>
                          </div>
                        ))}
                        <div className="flex justify-between items-baseline border-t border-dashed border-[#B7A284] pt-1.5 mt-0.5 font-bold">
                          <span className="text-[#2A190E]">รวมขั้นต่ำที่ต้องชำระวันนี้</span>
                          <span className="text-sm text-[#B93824] tabular-nums">
                            {fmtMoney(minDue.totalMinDueToday)} บ.
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Payment History Ledger (3 Fixed Columns + Pending/Rejected Slips + Tap Amount to View Slip) */}
                <div className="mx-3.5 mb-3 rounded-[10px] border-[1.5px] border-[#DDD0B8] bg-[#FCF9F2] overflow-hidden">
                  <div className="px-3 py-2 bg-[#F4EDE0] border-b border-[#DDD0B8] flex items-center justify-between text-xs font-bold text-[#4A3222]">
                    <span className="inline-flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-[#8A5A2B]" />
                      ประวัติการชำระเงิน
                    </span>
                    <span className="text-[11px] text-[#6B5747]">{totalHistoryCount} รายการ</span>
                  </div>

                  {totalHistoryCount === 0 ? (
                    <div className="px-3 py-2.5 text-xs text-[#8C7866] text-center font-medium">
                      ยังไม่มีประวัติการชำระเงินในรอบเดือนนี้
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E9DFCE]">
                      {/* Pending & Rejected Slip Submissions */}
                      {slipHistory.map((sh) => {
                        const isRejected = sh.status === 'rejected';
                        return (
                          <div
                            key={`sub-${sh.id}`}
                            className={isRejected ? 'bg-[#FCECE9]/65 border-l-[4px] border-l-[#B93824]' : 'bg-[#FFFBEB]/80 border-l-[4px] border-l-[#D97706]'}
                          >
                            <div className="grid grid-cols-[1fr_94px_1fr] items-center px-3 py-2 text-xs gap-2">
                              <span className="font-bold text-[#2A190E] tabular-nums whitespace-nowrap text-left">
                                {fmtThaiPayDate(sh.createdAt)}
                              </span>
                              <div className="flex items-center justify-center px-1 border-x border-[#E2D6C1] min-w-0">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-extrabold truncate ${
                                    isRejected
                                      ? 'bg-[#FCECE9] text-[#B93824] border border-[#B93824]/30'
                                      : 'bg-[#FEF3C7] text-[#92400E] border border-[#D97706]/30'
                                  }`}
                                >
                                  {isRejected ? 'ถูกปฏิเสธ' : 'รอตรวจสอบ'}
                                </span>
                              </div>
                              <span
                                className={`font-bold tabular-nums whitespace-nowrap text-right ${
                                  isRejected ? 'text-[#B93824] line-through opacity-80' : 'text-[#92400E]'
                                }`}
                              >
                                {fmtMoney(sh.amount)} บ.
                              </span>
                            </div>
                            {isRejected && sh.rejectReason && (
                              <div className="px-3 pb-2 -mt-0.5 text-[11px] font-bold text-[#991B1B] leading-snug">
                                ↳ เหตุผลจากเจ้าหน้าที่: {sh.rejectReason}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Approved / Recorded Payments (Tap Amount to View Slip if Available) */}
                      {payments.map((p) => (
                        <div
                          key={p.id}
                          className="grid grid-cols-[1fr_94px_1fr] items-center px-3 py-2 text-xs gap-2"
                        >
                          <span className="font-bold text-[#2A190E] tabular-nums whitespace-nowrap text-left">
                            {fmtThaiPayDate(p.paidAt || p.date)}
                          </span>
                          <div className="flex items-center justify-center px-1 border-x border-[#E2D6C1] min-w-0">
                            <span className="px-2 py-0.5 rounded-md bg-[#F4EDE0] text-[11px] font-semibold text-[#5C3813] truncate">
                              {p.method}
                            </span>
                          </div>
                          {p.slipSignedUrl ? (
                            <button
                              type="button"
                              onClick={() => setSlipLightboxUrl(p.slipSignedUrl)}
                              className="inline-flex items-center justify-end gap-1 font-bold text-[#1D5C3B] tabular-nums whitespace-nowrap underline decoration-dotted underline-offset-2 cursor-pointer hover:text-[#16442C]"
                              title="แตะเพื่อดูรูปสลิปที่แนบ"
                            >
                              <ImageIcon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                              <span>{fmtMoney(p.amount)} บ.</span>
                            </button>
                          ) : (
                            <span className="font-bold text-[#1D5C3B] tabular-nums whitespace-nowrap text-right">
                              {fmtMoney(p.amount)} บ.
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Full-Width Non-Renewal Request / Status Banner */}
                {item.renewalInfo?.hasPendingNonRenewal && (
                  <div className="mx-3.5 mb-3 px-3 py-2.5 rounded-[10px] bg-[#FCECE9] border border-[#B93824]/45 text-xs text-[#991B1B] font-bold flex flex-col gap-0.5">
                    <span>📋 แจ้งความประสงค์ไม่ต่อล็อคเดือนถัดไปแล้ว (รอเจ้าหน้าที่ตรวจสอบ)</span>
                    {item.renewalInfo.pendingNonRenewalReason && (
                      <span className="text-[11px] font-medium text-[#7F1D1D]">
                        เหตุผล: {item.renewalInfo.pendingNonRenewalReason}
                      </span>
                    )}
                  </div>
                )}

                {item.renewalInfo?.isNonRenewing && !item.renewalInfo?.hasPendingNonRenewal && (
                  <div className="mx-3.5 mb-3 px-3 py-2.5 rounded-[10px] bg-[#FCECE9] border border-[#B93824]/45 text-xs text-[#991B1B] font-bold">
                    ✓ บันทึกสถานะไม่ต่อล็อคเดือนถัดไปเรียบร้อยแล้ว
                  </div>
                )}

                {/* Action Buttons */}
                <div className="px-3.5 pb-3 flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenLeave?.(item)}
                      className="lvt-vintage-btn min-h-[48px] py-2 px-2 text-center cursor-pointer flex flex-col items-center justify-center"
                    >
                      <span className="text-[13.5px] font-bold text-[#2A190E]">แจ้งลาหยุด</span>
                      <span className="text-[10.5px] font-medium text-[#6B5747]">ก่อน 12:00 น. วันตลาด</span>
                    </button>

                    {!isSettled ? (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenSlip?.({
                            targetType: 'monthly',
                            targetId: item.id,
                            sourceContractId: item.id,
                            targetMonth: item.bookingMonth,
                            submissionPurpose: 'payment',
                            title: `ส่งสลิปค่าเช่าล็อค ${item.stalls}`,
                            subtitle: `${item.bookingMonth} • คงเหลือ ${fmtMoney(item.remaining)} บ.`,
                            suggestedAmount: item.minDue?.totalMinDueToday > 0
                              ? Math.min(item.remaining, item.minDue.totalMinDueToday)
                              : item.remaining
                          })
                        }
                        className="min-h-[48px] py-2 px-2 rounded-[10px] border-[1.5px] border-[#28160C] bg-[#3A2214] text-[#FAF3E3] shadow-[0_2px_0_#28160C] text-center cursor-pointer flex flex-col items-center justify-center active:translate-y-px"
                      >
                        <span className="text-[13.5px] font-bold">ส่งสลิปชำระเงิน</span>
                        <span className="text-[10.5px] text-[#F7E3B5]">แนบสลิปรอตรวจ</span>
                      </button>
                    ) : item.renewalInfo?.canShowRenewButton ? (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenSlip?.({
                            targetType: 'monthly',
                            targetId: item.renewalInfo.nextContractId || item.id,
                            sourceContractId: item.id,
                            targetMonth: item.renewalInfo.nextMonthLabel,
                            submissionPurpose: 'renewal_advance',
                            title: `ต่อล็อคเดือนถัดไป (${item.renewalInfo.nextMonthLabel})`,
                            subtitle: `ล็อค ${item.stalls} • ขั้นต่ำ 25% = ${fmtMoney(item.renewalInfo.advanceShortfall)} บ.`,
                            suggestedAmount: item.renewalInfo.advanceShortfall,
                            minRequiredAmount: item.renewalInfo.advanceShortfall,
                            nextTotal: item.renewalInfo.nextTotal
                          })
                        }
                        className="min-h-[48px] py-2 px-2 rounded-[10px] border-[1.5px] border-[#103220] bg-[#1D5C3B] text-white shadow-[0_2px_0_#103220] text-center cursor-pointer flex flex-col items-center justify-center active:translate-y-px"
                      >
                        <span className="text-[13.5px] font-bold">ต่อล็อคเดือนถัดไป</span>
                        <span className="text-[10.5px] text-[#CBE4D4]">
                          ขั้นต่ำ 25% ({fmtMoney(item.renewalInfo.advanceShortfall)} บ.)
                        </span>
                      </button>
                    ) : item.renewalInfo?.hasPendingRenewalSlip ? (
                      <div className="min-h-[48px] py-2 px-2 rounded-[10px] border border-[#C89B4B] bg-[#F7E3B5]/70 text-[#4D3012] text-center flex flex-col items-center justify-center">
                        <span className="text-xs font-bold">ส่งหลักฐานต่อล็อคแล้ว</span>
                        <span className="text-[10.5px]">รอเจ้าหน้าที่ตรวจสอบ</span>
                      </div>
                    ) : item.renewalInfo?.isConfirmed ? (
                      <div className="min-h-[48px] py-2 px-2 rounded-[10px] border border-[#1D5C3B]/40 bg-[#E9F4ED] text-[#1D5C3B] text-center flex flex-col items-center justify-center">
                        <span className="text-xs font-bold">✓ ยืนยันต่อล็อคแล้ว</span>
                        <span className="text-[10.5px]">{item.renewalInfo.nextMonthLabel}</span>
                      </div>
                    ) : (
                      <div className="min-h-[48px] py-2 px-2 rounded-[10px] border border-[#1D5C3B]/40 bg-[#E9F4ED] text-[#1D5C3B] text-center flex flex-col items-center justify-center">
                        <span className="text-xs font-bold">✓ ชำระครบแล้ว</span>
                      </div>
                    )}
                  </div>

                  {/* Secondary Non-Renewal Request Link */}
                  {!item.renewalInfo?.isNonRenewing &&
                    !item.renewalInfo?.hasPendingNonRenewal &&
                    !item.renewalInfo?.isConfirmed && (
                      <button
                        type="button"
                        onClick={() => onOpenNonRenewal?.(item)}
                        className="w-full py-1.5 text-[11.5px] font-bold text-[#8C7866] hover:text-[#B93824] underline underline-offset-2 text-center cursor-pointer"
                      >
                        แจ้งความประสงค์ไม่ต่อล็อคเดือนถัดไป
                      </button>
                    )}
                </div>
              </div>
            )}
          </article>
        );
      })}

      {/* Forest Green Bank Transfer Channel Card */}
      <section className="lvt-bank-card flex items-center justify-between gap-3 mt-1" aria-label="ช่องทางโอนเงินค่าเช่าล็อค">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#CBE4D4]">
            <CreditCard className="w-4 h-4 shrink-0" />
            <span>ช่องทางโอนเงินค่าเช่าล็อค (กสิกรไทย)</span>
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
      {/* Approved Slip Lightbox Viewer */}
      {slipLightboxUrl && (
        <div
          className="fixed inset-0 z-[260] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setSlipLightboxUrl('')}
        >
          <button
            type="button"
            onClick={() => setSlipLightboxUrl('')}
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/20 text-white flex items-center justify-center cursor-pointer"
            aria-label="ปิดรูปสลิป"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={slipLightboxUrl}
            alt="หลักฐานการโอนเงิน"
            className="max-w-full max-h-[85dvh] rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
