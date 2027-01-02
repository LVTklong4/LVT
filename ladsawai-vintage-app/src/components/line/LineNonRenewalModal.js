'use client';

import React, { useState } from 'react';
import { X, AlertTriangle, CheckCircle2, Loader2, FileX } from 'lucide-react';

const QUICK_REASONS = [
  'พักการขายชั่วคราว',
  'ย้ายทำเลค้าขาย',
  'เปลี่ยนแผนธุรกิจ / สินค้า',
  'ติดภารกิจส่วนตัว'
];

export default function LineNonRenewalModal({ contract, authTokens, onClose, onSuccess }) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [doneMsg, setDoneMsg] = useState('');

  if (!contract) return null;

  const remaining = Number(contract.remaining || 0);
  const bearer = authTokens?.idToken || authTokens?.accessToken || '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/line/non-renewal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {})
        },
        body: JSON.stringify({
          contractId: contract.id,
          reason: reason.trim() || 'ผู้ค้าแจ้งความประสงค์ไม่ต่อล็อคเดือนถัดไปผ่าน LINE',
          idToken: authTokens?.idToken || '',
          accessToken: authTokens?.accessToken || ''
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'ส่งคำร้องไม่สำเร็จ');
      setDoneMsg(data.message || 'ส่งคำร้องเรียบร้อยแล้ว');
      onSuccess?.();
    } catch (err) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาดในการส่งคำร้อง');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-[#22130A]/65 flex items-end sm:items-center justify-center p-2 sm:p-4 z-50"
      role="dialog"
      aria-modal="true"
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div className="lvt-vintage-modal w-full max-w-[410px] overflow-hidden text-[#2A190E]">
        <div className="bg-gradient-to-b from-[#7C2D12] to-[#451A03] text-[#FAF3E3] px-4 py-3.5 border-b-[3px] border-[#C89B4B] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileX className="w-5 h-5 text-[#F7E3B5] shrink-0" />
            <div className="min-w-0">
              <div className="font-bold text-sm leading-tight">แจ้งความประสงค์ไม่ต่อล็อคเดือนถัดไป</div>
              <div className="text-[11px] text-[#F7E3B5] truncate">
                ล็อค {contract.stalls} • {contract.bookingMonth}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-lg bg-white/10 text-white flex items-center justify-center cursor-pointer"
            aria-label="ปิด"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3">
          {doneMsg ? (
            <div className="py-4 text-center flex flex-col items-center gap-2.5">
              <CheckCircle2 className="w-12 h-12 text-[#1D5C3B]" />
              <div className="font-bold text-sm text-[#1D5C3B]">{doneMsg}</div>
              <p className="text-xs text-[#6B5747]">
                สถานะจะสมบูรณ์เมื่อเจ้าหน้าที่ตรวจสอบยอดค้างและกดยืนยันปิดกระบวนการเรียบร้อยแล้ว
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[46px] mt-2 rounded-xl bg-[#3A2214] text-[#FAF3E3] font-bold text-sm cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              {remaining > 0 && (
                <div className="p-3 rounded-xl bg-[#FCECE9] border border-[#B93824]/40 text-xs text-[#992c1b] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B93824]" />
                  <div>
                    <div className="font-bold">
                      รอบเดือนนี้ยังมียอดค้างชำระ {remaining.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                    </div>
                    <div className="mt-0.5">
                      ท่านสามารถส่งแจ้งความประสงค์ไว้ได้ แต่เจ้าหน้าที่จะตรวจสอบยอดค้างและติดต่อกลับก่อนยืนยันไม่ต่อล็อคเดือนถัดไป (รอบเดือนปัจจุบันยังขายต่อได้จนสิ้นเดือน)
                    </div>
                  </div>
                </div>
              )}

              <div className="text-xs text-[#6B5747]">
                เลือกหรือระบุเหตุผล (ช่วยให้ตลาดปรับปรุงบริการได้ดีขึ้น):
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReason(r)}
                    className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                      reason === r
                        ? 'bg-[#3A2214] text-[#FAF3E3] border-[#3A2214]'
                        : 'bg-[#F4EDE0] text-[#4A3222] border-[#C7B293]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>

              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="ระบุเหตุผลหรือหมายเหตุเพิ่มเติมถึงเจ้าหน้าที่ (ไม่บังคับ)..."
                className="w-full p-3 rounded-xl border-[1.5px] border-[#4A3222] bg-[#FCF9F2] text-base sm:text-sm text-[#2A190E] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]"
              />

              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-[#FCECE9] border border-[#B93824]/40 text-xs font-bold text-[#B93824]">
                  {errorMsg}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 min-h-[46px] rounded-xl border-[1.5px] border-[#4A3222] bg-[#F4EDE0] text-[#2A190E] font-bold text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#B93824] hover:bg-[#992c1b] text-white font-bold text-sm cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>ส่งคำร้องไม่ต่อล็อค</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
