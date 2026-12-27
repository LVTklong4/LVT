'use client';

import React, { useState } from 'react';
import { Phone, AlertTriangle, CheckCircle2, XCircle, Loader2 } from 'lucide-react';

function fmtMoney(v) {
  return Number(v || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function fmtDateTime(iso) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Bangkok'
    });
  } catch (e) {
    return iso;
  }
}

export default function LineInboxNonRenewalTab({ requests = [], onConfirm, onCancel, busyId = '' }) {
  const [filter, setFilter] = useState('pending');
  const [confirmingId, setConfirmingId] = useState('');

  const visible = filter === 'pending'
    ? requests.filter(r => r.status === 'pending')
    : requests;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter('pending')}
          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
            filter === 'pending' ? 'bg-[#8B4513] text-white' : 'bg-white border border-stone-300 text-stone-700'
          }`}
        >
          รอเจ้าหน้าที่ปิดเรื่อง ({requests.filter(r => r.status === 'pending').length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
            filter === 'all' ? 'bg-[#8B4513] text-white' : 'bg-white border border-stone-300 text-stone-700'
          }`}
        >
          ทั้งหมด ({requests.length})
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="bg-white rounded-xl border border-stone-200 p-10 text-center text-stone-500 text-sm font-semibold">
          ยังไม่มีคำร้องแจ้งไม่ต่อสัญญาผ่าน LINE
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visible.map((req) => {
            const hasDebt = Number(req.contractRemaining || 0) > 0;
            const isBusy = busyId === req.id;

            return (
              <div
                key={req.id}
                className={`bg-white rounded-xl border-2 p-4 shadow-xs flex flex-col gap-2.5 ${
                  req.status === 'pending' ? 'border-amber-300' : 'border-stone-200 opacity-85'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 text-[#8B4513] border border-amber-300 text-xs font-black">
                        ล็อค {req.stalls}
                      </span>
                      <span className="font-extrabold text-sm text-stone-900">{req.customer_name || 'ไม่ระบุชื่อ'}</span>
                      <span className="text-xs font-bold text-stone-500">({req.booking_month})</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600 mt-1">
                      {req.phone && (
                        <a href={`tel:${req.phone}`} className="inline-flex items-center gap-1 text-blue-700 font-mono font-bold hover:underline">
                          <Phone className="w-3.5 h-3.5" /> {req.phone}
                        </a>
                      )}
                      <span>แจ้งเมื่อ {fmtDateTime(req.created_at)}</span>
                    </div>
                  </div>

                  {hasDebt ? (
                    <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-red-100 text-red-800 border border-red-300 inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      ค้างชำระ {fmtMoney(req.contractRemaining)} บ.
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      ✓ เดือนปัจจุบันชำระครบแล้ว
                    </span>
                  )}
                </div>

                <div className="text-xs bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-stone-700">
                  <strong>เหตุผลที่แจ้ง:</strong> {req.reason || '-'}
                </div>

                {req.status === 'pending' ? (
                  confirmingId === req.id ? (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-red-900">
                        {hasDebt
                          ? `คำเตือน: รายนี้ยังมียอดค้าง ${fmtMoney(req.contractRemaining)} บ. ยืนยันปิดเป็นไม่ต่อสัญญาหรือไม่?`
                          : 'ยืนยันตั้งสถานะ "ไม่ต่อสัญญา" และแจ้งกลับลูกค้าทาง LINE?'}
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmingId('')}
                          className="min-h-[38px] px-3 rounded-lg bg-white border border-stone-300 font-bold cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            await onConfirm(req.id);
                            setConfirmingId('');
                          }}
                          className="min-h-[38px] px-3.5 rounded-lg bg-red-700 text-white font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>ยืนยันปิดไม่ต่อสัญญา</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmingId(req.id)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>ยืนยันปิดการไม่ต่อสัญญา</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onCancel(req.id)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>ยกเลิกคำร้อง (ลูกค้าต่อปกติ)</span>
                      </button>
                    </div>
                  )
                ) : (
                  <div className="pt-1 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span
                      className={`px-2.5 py-1 rounded-full font-extrabold ${
                        req.status === 'confirmed'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      {req.status === 'confirmed' ? 'ปิดเป็นไม่ต่อสัญญาแล้ว' : 'ยกเลิกคำร้องแล้ว'}
                    </span>
                    <span className="text-stone-500">
                      โดย {req.reviewed_by || '-'} • {fmtDateTime(req.reviewed_at)}
                    </span>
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
