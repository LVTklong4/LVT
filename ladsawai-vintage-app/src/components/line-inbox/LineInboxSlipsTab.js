'use client';

import React, { useState } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Phone, ZoomIn, Loader2, X, Copy, Check, ExternalLink } from 'lucide-react';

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

export default function LineInboxSlipsTab({ slips = [], onApprove, onReject, busyId = '' }) {
  const [statusFilter, setStatusFilter] = useState('pending');
  const [amountEdits, setAmountEdits] = useState({});
  const [rejectingId, setRejectingId] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState('');
  const [copiedId, setCopiedId] = useState('');

  const handleCopyRowReply = async (id, text) => {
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

  const visibleSlips = statusFilter === 'pending'
    ? slips.filter(s => s.status === 'pending')
    : slips;

  const getPurposeBadge = (s) => {
    if (s.submission_purpose === 'renewal_advance') {
      return { label: 'ต่อล็อคล่วงหน้า 25%', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
    }
    if (s.target_type === 'room') {
      return { label: 'ห้องเช่า', cls: 'bg-purple-100 text-purple-900 border-purple-300' };
    }
    if (s.target_type === 'storage') {
      return { label: 'ฝากของ', cls: 'bg-orange-100 text-orange-900 border-orange-300' };
    }
    return { label: 'รายเดือน', cls: 'bg-amber-100 text-amber-900 border-amber-300' };
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Filter Pills */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter('pending')}
          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
            statusFilter === 'pending'
              ? 'bg-[#8B4513] text-white'
              : 'bg-white border border-stone-300 text-stone-700'
          }`}
        >
          รอตรวจสอบ ({slips.filter(s => s.status === 'pending').length})
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
            statusFilter === 'all'
              ? 'bg-[#8B4513] text-white'
              : 'bg-white border border-stone-300 text-stone-700'
          }`}
        >
          ทั้งหมด ({slips.length})
        </button>
      </div>

      {visibleSlips.length === 0 ? (
        <div className="bg-white rounded-xl border border-stone-200 p-10 text-center text-stone-500 text-sm font-semibold">
          ไม่มีรายการสลิปที่รอตรวจสอบในขณะนี้
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visibleSlips.map((sub) => {
            const badge = getPurposeBadge(sub);
            const isBusy = busyId === sub.id;
            const amtVal = amountEdits[sub.id] !== undefined
              ? amountEdits[sub.id]
              : String(sub.declared_amount || '');

            return (
              <div
                key={sub.id}
                className={`bg-white rounded-xl border-2 p-2.5 sm:p-3 shadow-xs flex flex-row items-start gap-3 ${
                  sub.is_duplicate_hash
                    ? 'border-red-400 bg-red-50/20'
                    : sub.status === 'pending'
                      ? 'border-amber-300'
                      : 'border-stone-200'
                }`}
              >
                {/* Compact Slip Thumbnail (tap to enlarge fullscreen) */}
                <div className="w-20 sm:w-24 shrink-0 flex flex-col items-center">
                  {sub.signedUrl ? (
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(sub.signedUrl)}
                      className="relative group w-20 h-24 sm:w-24 sm:h-28 rounded-lg overflow-hidden border border-stone-300 bg-stone-100 cursor-pointer hover:ring-2 hover:ring-[#8B4513] transition-all"
                      title="คลิกเพื่อขยายดูสลิปเต็มจอ"
                    >
                      <img
                        src={sub.signedUrl}
                        alt="สลิปโอนเงิน"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute inset-x-0 bottom-0 py-0.5 bg-black/65 text-white text-[9.5px] font-bold flex items-center justify-center gap-0.5">
                        <ZoomIn className="w-2.5 h-2.5" /> ขยาย
                      </span>
                    </button>
                  ) : (
                    <div className="w-20 h-24 sm:w-24 sm:h-28 rounded-lg border border-dashed border-stone-300 bg-stone-50 flex items-center justify-center text-[10px] text-stone-400 text-center p-1">
                      ไม่มีรูป
                    </div>
                  )}
                </div>

                {/* Details & Staff Approval Controls */}
                <div className="flex-1 flex flex-col justify-between gap-2 min-w-0">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                        {sub.lineDisplayName && (
                          <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-900 border border-emerald-200">
                            LINE: {sub.lineDisplayName}
                          </span>
                        )}
                        {sub.is_duplicate_hash && (
                          <span className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-red-100 text-red-800 border border-red-300 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> พบแฮชสลิปซ้ำ!
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-stone-500 font-medium">{fmtDateTime(sub.created_at)}</span>
                    </div>

                    <div className="font-extrabold text-sm text-stone-900 leading-snug">
                      {sub.customer_name || 'ไม่ระบุชื่อ'} • {sub.target_label}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600">
                      {sub.phone && (
                        <a href={`tel:${sub.phone}`} className="inline-flex items-center gap-1 text-blue-700 font-mono font-bold hover:underline">
                          <Phone className="w-3.5 h-3.5" /> {sub.phone}
                        </a>
                      )}
                      <span>ยอดที่ลูกค้าแจ้ง: <strong className="text-emerald-700">{fmtMoney(sub.declared_amount)} บ.</strong></span>
                      {sub.note && <span className="text-stone-500">• หมายเหตุ: <strong className="text-stone-700">{sub.note}</strong></span>}
                    </div>
                  </div>

                  {sub.status === 'pending' ? (
                    <div className="flex flex-col gap-2 pt-1.5 border-t border-stone-100">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-xs font-bold text-stone-700">ยอดรับจริง:</label>
                        <input
                          type="number"
                          step="0.01"
                          value={amtVal}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setAmountEdits(prev => ({ ...prev, [sub.id]: e.target.value }))}
                          className="w-28 min-h-[38px] px-2.5 py-1 rounded-lg border border-stone-300 text-base sm:text-sm font-extrabold text-stone-900 tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onApprove(sub.id, parseFloat(amtVal) || sub.declared_amount)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                          <span>อนุมัติ 1 คลิก</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRejectingId(prev => (prev === sub.id ? '' : sub.id));
                            setRejectReason('');
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>ปฏิเสธ</span>
                        </button>
                      </div>

                      {rejectingId === sub.id && (
                        <div className="flex flex-wrap gap-2 bg-red-50 border border-red-200 rounded-xl p-2">
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="ระบุเหตุผลที่ปฏิเสธ เช่น สลิปไม่ชัด / ยอดไม่เข้า..."
                            className="flex-1 min-w-[180px] min-h-[38px] px-3 py-1.5 rounded-lg border border-red-300 bg-white text-base sm:text-xs"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              await onReject(sub.id, rejectReason);
                              setRejectingId('');
                              setRejectReason('');
                            }}
                            className="min-h-[38px] px-3.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                          >
                            ยืนยันปฏิเสธ
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="pt-1.5 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-extrabold ${
                            sub.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {sub.status === 'approved' ? '✓ อนุมัติแล้ว' : `✕ ปฏิเสธแล้ว (${sub.reject_reason || '-'})`}
                        </span>
                        <span className="text-[11px] text-stone-500">
                          โดย {sub.reviewed_by || '-'} • {fmtDateTime(sub.reviewed_at)}
                        </span>
                      </div>

                      {sub.copyReplyText && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyRowReply(sub.id, sub.copyReplyText)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedId === sub.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedId === sub.id ? 'คัดลอกแล้ว ✓' : 'คัดลอกข้อความแจ้งลูกค้า'}</span>
                          </button>
                          <a
                            href="https://chat.line.biz/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-300 text-[11px] font-bold inline-flex items-center gap-1"
                            title="เปิดแชท LINE OA"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span className="hidden sm:inline">LINE OA</span>
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Slip Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[260] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl('')}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl('')}
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxUrl}
            alt="ขยายสลิป"
            className="max-w-full max-h-[88dvh] rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
