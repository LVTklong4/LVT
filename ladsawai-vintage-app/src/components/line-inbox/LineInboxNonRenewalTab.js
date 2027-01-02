'use client';

import React, { useState } from 'react';
import { Phone, AlertTriangle, CheckCircle2, XCircle, Loader2, Copy, Check, ExternalLink } from 'lucide-react';

function fmtMoney(v) {
  const n = Math.round(Number(v || 0) * 100) / 100;
  const hasFrac = Math.abs(n % 1) > 0.0001;
  return n.toLocaleString('th-TH', {
    minimumFractionDigits: hasFrac ? 2 : 0,
    maximumFractionDigits: hasFrac ? 2 : 0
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
  const [copiedId, setCopiedId] = useState('');

  const handleCopyReply = async (id, text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (_) {}
      document.body.removeChild(ta);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 2500);
  };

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
          ยังไม่มีคำร้องแจ้งไม่ต่อล็อคผ่าน LINE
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
                      {req.lineDisplayName && (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-900 border border-emerald-200">
                          LINE: {req.lineDisplayName}
                        </span>
                      )}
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
                          ? `คำเตือน: รายนี้ยังมียอดค้าง ${fmtMoney(req.contractRemaining)} บ. ยืนยันตั้งสถานะ "ไม่ต่อล็อคเดือนถัดไป" หรือไม่? (ขายรอบปัจจุบันต่อจนสิ้นเดือน ไม่ใช่ย้ายออกกลางเดือน)`
                          : 'ยืนยันตั้งสถานะ "ไม่ต่อล็อคเดือนถัดไป"? (ระบบจะไม่ดึงไปต่อรอบเดือนหน้า)'}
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
                          <span>ยืนยันไม่ต่อล็อคเดือนถัดไป</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmingId(req.id)}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>ยืนยันไม่ต่อล็อคเดือนถัดไป</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onCancel(req.id)}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>ยกเลิกคำร้อง (ลูกค้าต่อปกติ)</span>
                      </button>
                    </div>
                  )
                ) : (
                  <div className="pt-1.5 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-extrabold ${
                          req.status === 'confirmed'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {req.status === 'confirmed' ? 'บันทึกไม่ต่อล็อคเดือนถัดไปแล้ว' : 'ยกเลิกคำร้องแล้ว'}
                      </span>
                      <span className="text-[11px] text-stone-500">
                        โดย {req.reviewed_by || '-'} • {fmtDateTime(req.reviewed_at)}
                      </span>
                    </div>
                    {req.copyReplyText && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyReply(req.id, req.copyReplyText)}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === req.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedId === req.id ? 'คัดลอกแล้ว ✓' : 'คัดลอกข้อความแจ้งลูกค้า'}</span>
                        </button>
                        <a
                          href="https://chat.line.biz/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-300 text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span className="hidden sm:inline">LINE OA</span>
                        </a>
                      </div>
                    )}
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
