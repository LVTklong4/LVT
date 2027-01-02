'use client';

import React from 'react';
import { X, Calendar, CreditCard, Store, Home, Package, ChevronRight } from 'lucide-react';

function fmtMoney(v) {
  const num = Math.round(Number(v || 0) * 100) / 100;
  const hasFrac = Math.abs(num % 1) > 0.0001;
  return num.toLocaleString('th-TH', {
    minimumFractionDigits: hasFrac ? 2 : 0,
    maximumFractionDigits: hasFrac ? 2 : 0
  });
}

function getCurrentBangkokMonthKey() {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit'
    }).formatToParts(new Date());
    const y = parts.find(p => p.type === 'year')?.value;
    const m = parts.find(p => p.type === 'month')?.value;
    if (y && m) return `${y}-${m}`;
  } catch (_) {}
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Returns monthly contracts eligible for leave requests (current or upcoming month).
 */
export function getEligibleLeaveContracts(monthly = []) {
  const curKey = getCurrentBangkokMonthKey();
  const active = (monthly || []).filter(m => !m.monthKey || m.monthKey >= curKey);
  return active.length > 0 ? active : (monthly || []);
}

/**
 * Collects all payable items across Monthly (remaining or renewal advance), Room, and Storage.
 */
export function buildPayableItems(portfolio) {
  const items = [];
  const monthly = portfolio?.monthly || [];
  const rooms = portfolio?.rooms || [];
  const storage = portfolio?.storage || [];

  monthly.forEach((m) => {
    if (m.remaining > 0) {
      items.push({
        key: `monthly-pay-${m.id}`,
        badge: 'ล็อครายเดือน',
        badgeColor: 'bg-[#3A2214] text-[#FAF3E3]',
        icon: Store,
        title: `ล็อค ${m.stalls} (${m.bookingMonth})`,
        subtitle: `${m.product || '-'} • คงเหลือ ${fmtMoney(m.remaining)} บ.`,
        amountText: `${fmtMoney(m.remaining)} บ.`,
        slipConfig: {
          targetType: 'monthly',
          targetId: m.id,
          sourceContractId: m.id,
          targetMonth: m.bookingMonth,
          submissionPurpose: 'payment',
          title: `ส่งสลิปค่าเช่าล็อค ${m.stalls}`,
          subtitle: `${m.bookingMonth} • คงเหลือ ${fmtMoney(m.remaining)} บ.`,
          suggestedAmount: m.minDue?.totalMinDueToday > 0
            ? Math.min(m.remaining, m.minDue.totalMinDueToday)
            : m.remaining
        }
      });
    } else if (m.renewalInfo?.canShowRenewButton) {
      items.push({
        key: `monthly-renew-${m.id}`,
        badge: 'ต่อล็อคเดือนหน้า',
        badgeColor: 'bg-[#1D5C3B] text-white',
        icon: Store,
        title: `ต่อล็อค ${m.stalls} (${m.renewalInfo.nextMonthLabel})`,
        subtitle: `ชำระล่วงหน้าขั้นต่ำ 25% = ${fmtMoney(m.renewalInfo.advanceShortfall)} บ.`,
        amountText: `${fmtMoney(m.renewalInfo.advanceShortfall)} บ.`,
        slipConfig: {
          targetType: 'monthly',
          targetId: m.renewalInfo.nextContractId || m.id,
          sourceContractId: m.id,
          targetMonth: m.renewalInfo.nextMonthLabel,
          submissionPurpose: 'renewal_advance',
          title: `ต่อล็อคเดือนถัดไป (${m.renewalInfo.nextMonthLabel})`,
          subtitle: `ล็อค ${m.stalls} • ขั้นต่ำ 25% = ${fmtMoney(m.renewalInfo.advanceShortfall)} บ.`,
          suggestedAmount: m.renewalInfo.advanceShortfall,
          minRequiredAmount: m.renewalInfo.advanceShortfall,
          nextTotal: m.renewalInfo.nextTotal
        }
      });
    }
  });

  rooms.forEach((rm) => {
    (rm.invoices || []).forEach((inv) => {
      if (inv.remaining > 0) {
        items.push({
          key: `room-pay-${inv.id}`,
          badge: 'ห้องเช่า',
          badgeColor: 'bg-[#4C1D70] text-[#FAF3E3]',
          icon: Home,
          title: `ห้อง ${rm.roomNo} (งวด ${inv.billingMonth})`,
          subtitle: `คงเหลือ ${fmtMoney(inv.remaining)} บ.`,
          amountText: `${fmtMoney(inv.remaining)} บ.`,
          slipConfig: {
            targetType: 'room',
            targetId: inv.id,
            targetMonth: inv.billingMonth,
            submissionPurpose: 'payment',
            title: `ส่งสลิปค่าเช่าห้อง ${rm.roomNo}`,
            subtitle: `งวด ${inv.billingMonth} • คงเหลือ ${fmtMoney(inv.remaining)} บ.`,
            suggestedAmount: inv.remaining
          }
        });
      }
    });
  });

  storage.forEach((st) => {
    items.push({
      key: `storage-pay-${st.id}`,
      badge: 'ฝากของ',
      badgeColor: 'bg-[#8A4212] text-[#FAF3E3]',
      icon: Package,
      title: `ฝากของ ล็อค ${st.stallName}`,
      subtitle: `${st.ownerName || '-'} • ครบกำหนด ${st.endDate || '-'}`,
      amountText: 'แนบสลิป',
      slipConfig: {
        targetType: 'storage',
        targetId: st.id,
        targetMonth: st.endDate || '',
        submissionPurpose: 'payment',
        title: `ส่งสลิปค่าฝากของ ล็อค ${st.stallName}`,
        subtitle: `${st.ownerName || '-'} • ครบกำหนด ${st.endDate || '-'}`,
        suggestedAmount: ''
      }
    });
  });

  return items;
}

export default function LineQuickActionPickerModal({ mode, options = [], onSelect, onClose }) {
  if (!mode || !options.length) return null;

  const isLeave = mode === 'leave';

  return (
    <div
      className="fixed inset-0 bg-[#22130A]/65 flex items-end sm:items-center justify-center p-3 z-50"
      role="dialog"
      aria-modal="true"
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div className="lvt-vintage-modal w-full max-w-[420px] max-h-[82dvh] flex flex-col overflow-hidden">
        <div className="bg-gradient-to-b from-[#3A2214] to-[#28160C] text-[#FAF3E3] px-4 py-3.5 border-b-[3px] border-[#C89B4B] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {isLeave ? <Calendar className="w-5 h-5 text-[#F7E3B5] shrink-0" /> : <CreditCard className="w-5 h-5 text-[#F7E3B5] shrink-0" />}
            <div className="min-w-0">
              <h2 className="text-base font-bold leading-tight truncate">
                {isLeave ? 'เลือกล็อคที่ต้องการแจ้งลาหยุด' : 'เลือกรายการที่ต้องการส่งสลิป'}
              </h2>
              <p className="text-[11.5px] text-[#E3D3BA]">
                {isLeave ? 'แตะเลือกล็อคเพื่อดูรายการวันลงขายทั้งหมด' : 'พบหลายรายการ กรุณาเลือกรายการให้ตรงก่อนโอน'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-white/10 text-[#FAF3E3] flex items-center justify-center cursor-pointer shrink-0"
            aria-label="ปิด"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3.5 overflow-y-auto flex flex-col gap-2.5 bg-[#FFFDF7]">
          {options.map((opt) => {
            const Icon = opt.icon || Store;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => onSelect?.(opt)}
                className="w-full min-h-[60px] p-3 rounded-xl border-[1.5px] border-[#4A3222] bg-[#FAF4E8] hover:bg-[#F4E7CE] text-left flex items-center justify-between gap-2.5 shadow-[0_2px_0_#CDBBA0] cursor-pointer active:translate-y-px transition-all"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-[#3A2214] text-[#F7E3B5] flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    {opt.badge && (
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold mb-0.5 ${opt.badgeColor || 'bg-[#3A2214] text-white'}`}>
                        {opt.badge}
                      </span>
                    )}
                    <div className="text-[14px] font-bold text-[#2A190E] leading-snug truncate">
                      {opt.title}
                    </div>
                    <div className="text-[11.5px] font-medium text-[#6B5747] truncate">
                      {opt.subtitle}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {opt.amountText && (
                    <span className="text-xs font-extrabold text-[#B93824] tabular-nums">
                      {opt.amountText}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-[#8A5A2B]" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
