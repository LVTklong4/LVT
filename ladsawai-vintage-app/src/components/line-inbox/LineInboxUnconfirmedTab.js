'use client';

import React, { useState, useMemo } from 'react';
import { Search, Phone, AlertTriangle, Unlock, Loader2 } from 'lucide-react';

function fmtMoney(v) {
  return Number(v || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export default function LineInboxUnconfirmedTab({
  items = [],
  nextMonthLabel = '',
  onRelease,
  busyId = ''
}) {
  const [search, setSearch] = useState('');
  const [subFilter, setSubFilter] = useState('ALL'); // ALL | PAID_CURRENT | UNPAID_CURRENT
  const [confirmContractId, setConfirmContractId] = useState('');

  const filtered = useMemo(() => {
    let list = items;
    if (subFilter === 'PAID_CURRENT') list = list.filter(i => i.isCurrentPaidFull);
    if (subFilter === 'UNPAID_CURRENT') list = list.filter(i => !i.isCurrentPaidFull);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        i =>
          i.stalls.toLowerCase().includes(q) ||
          i.bookerName.toLowerCase().includes(q) ||
          i.phone.includes(q) ||
          i.product.toLowerCase().includes(q)
      );
    }
    return list;
  }, [items, subFilter, search]);

  return (
    <div className="flex flex-col gap-3">
      {/* Info Banner */}
      <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 leading-relaxed">
        <strong>รายชื่อผู้ค้ารายเดือนที่ยังไม่ยืนยันต่อล็อครอบ {nextMonthLabel || 'เดือนถัดไป'}</strong> (ยอดชำระล่วงหน้ายังไม่ถึง 25%) — เจ้าหน้าที่สามารถรีเช็กแล้วกด <strong>&ldquo;ไม่ต่อล็อค &amp; ปลดเดือนถัดไป&rdquo;</strong> เพื่อตั้งไม่ต่อล็อคและคืนล็อคว่างในเดือนถัดไปได้ทันที
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSubFilter('ALL')}
            className={`min-h-[38px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
              subFilter === 'ALL' ? 'bg-[#8B4513] text-white' : 'bg-white border border-stone-300 text-stone-700'
            }`}
          >
            ทั้งหมด ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setSubFilter('PAID_CURRENT')}
            className={`min-h-[38px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
              subFilter === 'PAID_CURRENT' ? 'bg-emerald-700 text-white' : 'bg-white border border-stone-300 text-stone-700'
            }`}
          >
            เดือนนี้ครบแล้ว ยังไม่ต่อ ({items.filter(i => i.isCurrentPaidFull).length})
          </button>
          <button
            type="button"
            onClick={() => setSubFilter('UNPAID_CURRENT')}
            className={`min-h-[38px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
              subFilter === 'UNPAID_CURRENT' ? 'bg-red-700 text-white' : 'bg-white border border-stone-300 text-stone-700'
            }`}
          >
            ยังค้างเดือนนี้ด้วย ({items.filter(i => !i.isCurrentPaidFull).length})
          </button>
        </div>

        <div className="relative w-full sm:w-60">
          <Search className="w-4 h-4 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาล็อค ชื่อร้าน เบอร์โทร..."
            className="w-full min-h-[40px] pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 bg-white text-base sm:text-xs"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-stone-200 p-10 text-center text-emerald-700 text-sm font-bold">
          ✓ ไม่พบผู้ค้าที่ยังไม่ยืนยันต่อล็อคตามเงื่อนไขที่เลือก
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filtered.map((row) => {
            const isBusy = busyId === row.contractId;
            const isConfirming = confirmContractId === row.contractId;

            return (
              <div
                key={row.contractId}
                className="bg-white rounded-xl border border-stone-200 p-3.5 shadow-xs flex flex-col gap-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 text-[#8B4513] border border-amber-300 text-xs font-black">
                        ล็อค {row.stalls}
                      </span>
                      <span className="font-extrabold text-sm text-stone-900">{row.bookerName}</span>
                      <span className="text-xs text-stone-500">• {row.product}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600 mt-1">
                      {row.phone && (
                        <a href={`tel:${row.phone}`} className="inline-flex items-center gap-1 text-blue-700 font-mono font-bold hover:underline">
                          <Phone className="w-3.5 h-3.5" /> {row.phone}
                        </a>
                      )}
                      <span>
                        รอบ {row.currentMonthLabel}:{' '}
                        {row.isCurrentPaidFull ? (
                          <strong className="text-emerald-700">ชำระครบ 100%</strong>
                        ) : (
                          <strong className="text-red-700">ค้าง {fmtMoney(row.currentRemaining)} บ.</strong>
                        )}
                      </span>
                      <span>
                        รอบ {row.nextMonthLabel}:{' '}
                        <strong className="text-amber-800">
                          {row.nextContractId
                            ? `จ่ายแล้ว ${fmtMoney(row.nextPaid)} / ขั้นต่ำ 25% (${fmtMoney(row.minAdvance25)})`
                            : `ยังไม่สร้างรายการเช่าล็อค (ขั้นต่ำ 25% ≈ ${fmtMoney(row.minAdvance25)})`}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {row.hasPendingRenewalSlip && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        ⏳ มีสลิปต่อล็อครอตรวจในแท็บ 1
                      </span>
                    )}

                    {row.canSafeRelease ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmContractId(isConfirming ? '' : row.contractId)}
                        className="min-h-[42px] px-3.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-800 border border-red-300 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>ไม่ต่อล็อค &amp; ปลดเดือนหน้า</span>
                      </button>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-[11px] font-bold">
                        เดือนหน้ามีรับเงินบางส่วนแล้ว (จัดการที่หน้ารายเดือน)
                      </span>
                    )}
                  </div>
                </div>

                {isConfirming && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-300 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-red-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      ยืนยันตั้งไม่ต่อล็อคเดือนถัดไป ล็อค {row.stalls}
                      {row.nextContractId ? ` และยกเลิกคิวล็อครอบ ${row.nextMonthLabel} คืนเป็นล็อคว่าง?` : '?'}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmContractId('')}
                        className="min-h-[38px] px-3 rounded-lg bg-white border border-stone-300 font-bold cursor-pointer"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          await onRelease(row.contractId, row.nextContractId);
                          setConfirmContractId('');
                        }}
                        className="min-h-[38px] px-3.5 rounded-lg bg-red-700 text-white font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>ยืนยันปลดล็อค</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
