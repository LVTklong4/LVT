'use client';

import React, { useState, useRef } from 'react';
import { X, Copy, Check, Upload, CreditCard, CheckCircle2, AlertCircle, Loader2, Sparkles } from 'lucide-react';
import { compressSlipImageToWebP, computeFileSha256 } from '@/services/storage/slipUploadService';

function fmtMoney(v) {
  return Number(v || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/**
 * Unified Vintage Slip Submission Modal (handles BOTH regular payments & next-month 25% renewal advance).
 * Includes 1-tap pure-digit bank account copy so vendors can switch to their banking app and return to attach slip.
 */
export default function LineSlipSubmitModal({
  config,
  authTokens,
  onClose,
  onSuccess
}) {
  const [amount, setAmount] = useState(() =>
    config?.suggestedAmount ? String(Math.round(config.suggestedAmount * 100) / 100) : ''
  );
  const [note, setNote] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [copiedAcc, setCopiedAcc] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [doneMsg, setDoneMsg] = useState('');
  const fileInputRef = useRef(null);

  if (!config) return null;

  const isRenewal = config.submissionPurpose === 'renewal_advance';
  const minRequired = Number(config.minRequiredAmount || 0);
  const bearer = authTokens?.idToken || authTokens?.accessToken || '';

  const handleCopyDigits = async () => {
    const digitsOnly = '2041252351';
    try {
      await navigator.clipboard.writeText(digitsOnly);
    } catch (e) {
      const temp = document.createElement('textarea');
      temp.value = digitsOnly;
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      try { document.execCommand('copy'); } catch (_) {}
      document.body.removeChild(temp);
    }
    setCopiedAcc(true);
    setTimeout(() => setCopiedAcc(false), 2500);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    if (!file.type.startsWith('image/')) {
      setErrorMsg('กรุณาเลือกไฟล์รูปภาพสลิปเท่านั้น');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const numericAmt = parseFloat(String(amount || '').replace(/,/g, ''));
    if (!numericAmt || numericAmt <= 0) {
      setErrorMsg('กรุณากรอกยอดเงินที่โอนให้ถูกต้อง');
      return;
    }
    if (isRenewal && minRequired > 0 && numericAmt < minRequired) {
      setErrorMsg(`ยอดต่อล็อคขั้นต่ำ 25% คือ ${fmtMoney(minRequired)} บาท กรุณาโอนให้ครบตามเงื่อนไข`);
      return;
    }
    if (!selectedFile) {
      setErrorMsg('กรุณาแนบรูปสลิปการโอนเงินก่อนส่ง');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const slipHash = await computeFileSha256(selectedFile);
      const compressed = await compressSlipImageToWebP(selectedFile);

      const fd = new FormData();
      fd.append('file', compressed);
      fd.append('idToken', authTokens?.idToken || '');
      fd.append('accessToken', authTokens?.accessToken || '');
      fd.append('targetType', config.targetType || 'monthly');
      fd.append('targetId', config.targetId || '');
      fd.append('sourceContractId', config.sourceContractId || '');
      fd.append('targetMonth', config.targetMonth || '');
      fd.append('submissionPurpose', config.submissionPurpose || 'payment');
      fd.append('declaredAmount', String(numericAmt));
      fd.append('slipHash', slipHash);
      fd.append('note', note.trim());

      const res = await fetch('/api/line/submit-slip', {
        method: 'POST',
        headers: bearer ? { Authorization: `Bearer ${bearer}` } : undefined,
        body: fd
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'ส่งสลิปไม่สำเร็จ');

      try {
        sessionStorage.removeItem('lvt_line_open_slip_modal');
      } catch (_) {}

      setDoneMsg(data.message || 'ส่งสลิปเรียบร้อยแล้ว');
      onSuccess?.();
    } catch (err) {
      setErrorMsg(err.message || 'ไม่สามารถส่งสลิปได้ กรุณาลองใหม่');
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
      <div className="lvt-vintage-modal w-full max-w-[430px] max-h-[92dvh] flex flex-col overflow-hidden text-[#2A190E]">
        {/* Header */}
        <div
          className={`px-4 py-3.5 border-b-[3px] border-[#C89B4B] text-[#FAF3E3] flex items-center justify-between gap-2 shrink-0 ${
            isRenewal
              ? 'bg-gradient-to-b from-[#1D5C3B] to-[#123B26]'
              : 'bg-gradient-to-b from-[#3A2214] to-[#28160C]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {isRenewal ? (
              <Sparkles className="w-5 h-5 text-[#F7E3B5] shrink-0" />
            ) : (
              <Upload className="w-5 h-5 text-[#F7E3B5] shrink-0" />
            )}
            <div className="min-w-0">
              <div className="font-bold text-sm leading-tight truncate">
                {config.title || (isRenewal ? 'ชำระเงินต่อล็อคเดือนถัดไป' : 'ส่งสลิปชำระเงิน')}
              </div>
              <div className="text-[11px] text-[#F7E3B5] truncate">{config.subtitle}</div>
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

        {/* Body */}
        <div className="p-4 overflow-y-auto flex-1 flex flex-col gap-3">
          {doneMsg ? (
            <div className="py-5 text-center flex flex-col items-center gap-2.5">
              <CheckCircle2 className="w-14 h-14 text-[#1D5C3B]" />
              <div className="font-bold text-base text-[#1D5C3B]">{doneMsg}</div>
              <p className="text-xs text-[#6B5747] leading-relaxed">
                เมื่อเจ้าหน้าที่ตรวจสอบและกดอนุมัติแล้ว ยอดจะเข้าในประวัติการชำระเงินและระบบจะแจ้งยืนยันกลับทาง LINE ให้ทราบทันที
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[48px] mt-2 rounded-xl bg-[#3A2214] text-[#FAF3E3] font-bold text-sm cursor-pointer"
              >
                กลับไปหน้าหลัก
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              {/* Step 1: Bank Account Copy Card */}
              <div className="lvt-bank-card flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-semibold text-[#CBE4D4] flex items-center gap-1">
                      <CreditCard className="w-3.5 h-3.5 shrink-0" />
                      <span>1. โอนเงินเข้าธนาคารกสิกรไทย</span>
                    </div>
                    <div className="text-[20px] font-bold text-white tracking-wide tabular-nums mt-0.5">
                      204-1-25235-1
                    </div>
                    <div className="text-[11.5px] text-[#CBE4D4]">บจก.เดอะเบสพัฒนาและธุรกิจ</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyDigits}
                    className={`min-h-[44px] px-3 py-2 rounded-[10px] border-[1.5px] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                      copiedAcc
                        ? 'bg-white text-[#1D5C3B] border-white'
                        : 'bg-[#F7E3B5] text-[#28160C] border-[#9B712B] shadow-[0_2px_0_#8E6524]'
                    }`}
                  >
                    {copiedAcc ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedAcc ? 'คัดลอกแล้ว' : 'คัดลอกเลข'}</span>
                  </button>
                </div>
                <div className="text-[11px] text-[#E6F4EC] bg-black/20 rounded-lg px-2.5 py-1.5">
                  คัดลอกเฉพาะตัวเลขเพื่อวางในแอปธนาคาร โอนเสร็จแล้วสลับกลับมาแนบสลิปที่หน้านี้ได้เลย
                </div>
              </div>

              {/* Minimum Due / Renewal Hint */}
              {isRenewal && minRequired > 0 && (
                <div className="px-3 py-2.5 rounded-xl bg-[#F7E3B5]/80 border border-[#C89B4B] text-xs text-[#4D3012]">
                  <div className="font-bold">
                    ยอดชำระล่วงหน้าต่อล็อคขั้นต่ำ 25%: <span className="text-[#B93824] text-sm">{fmtMoney(minRequired)} บาท</span>
                  </div>
                  {config.nextTotal > 0 && (
                    <div className="text-[11px] mt-0.5">
                      จากยอดเต็มรอบ {config.targetMonth} จำนวน {fmtMoney(config.nextTotal)} บาท (สามารถโอนมากกว่า 25% ได้)
                    </div>
                  )}
                </div>
              )}

              {/* Step 2: Amount Input */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-[#2A190E]">
                  2. ยอดเงินที่โอน (บาท)
                </label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  required
                  value={amount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="ระบุยอดเงินตามสลิป"
                  className="w-full min-h-[48px] px-3.5 py-2 rounded-xl border-[1.5px] border-[#4A3222] bg-[#FCF9F2] text-base font-bold tabular-nums text-[#2A190E] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]"
                />
              </div>

              {/* Step 3: Attach Slip Image */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-[#2A190E]">
                  3. แนบรูปสลิปการโอนเงิน
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                {previewUrl ? (
                  <div className="rounded-xl border-2 border-[#4A3222] bg-[#FCF9F2] p-2 flex flex-col items-center gap-2">
                    <img
                      src={previewUrl}
                      alt="พรีวิวสลิป"
                      className="max-h-56 w-auto rounded-lg object-contain border border-[#DDD0B8]"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#F4EDE0] border border-[#4A3222] text-xs font-bold text-[#2A190E] cursor-pointer"
                    >
                      เปลี่ยนรูปสลิป
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-[96px] rounded-xl border-2 border-dashed border-[#8A5A2B] bg-[#FAF4E8] hover:bg-[#F4EBD9] flex flex-col items-center justify-center gap-1.5 text-[#4A3222] cursor-pointer"
                  >
                    <Upload className="w-6 h-6 text-[#8A5A2B]" />
                    <span className="text-sm font-bold">แตะเพื่อเลือกรูปสลิปจากเครื่อง</span>
                    <span className="text-[11px] text-[#6B5747]">รองรับรูปภาพจากแอปธนาคาร (บีบอัดให้อัตโนมัติ)</span>
                  </button>
                )}
              </div>

              {/* Optional Note */}
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="หมายเหตุถึงเจ้าหน้าที่ (ไม่บังคับ)"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#C7B293] bg-[#FCF9F2] text-base sm:text-xs text-[#2A190E] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]"
              />

              {errorMsg && (
                <div className="p-2.5 rounded-xl bg-[#FCECE9] border border-[#B93824]/40 text-xs font-bold text-[#B93824] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className={`w-full min-h-[50px] rounded-xl font-bold text-sm text-white shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
                  isRenewal ? 'bg-[#1D5C3B] hover:bg-[#16442C]' : 'bg-[#3A2214] hover:bg-[#28160C]'
                }`}
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {submitting
                    ? 'กำลังอัปโหลดและส่งสลิป...'
                    : isRenewal
                      ? 'ส่งหลักฐานยืนยันต่อล็อค'
                      : 'ส่งสลิปให้เจ้าหน้าที่ตรวจสอบ'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
