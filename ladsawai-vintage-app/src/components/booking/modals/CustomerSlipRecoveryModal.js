'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useLineFriendship } from '@/context/LineFriendshipContext';
import { 
  X, Search, Phone, FileText, CheckCircle2, AlertCircle, 
  Clock, Copy, Upload, ArrowLeft, MessageCircle, Ticket, 
  RefreshCw, Store, Shirt, Utensils
} from 'lucide-react';
import { cleanStallName, parseNumber } from '@/utils/numberHelper';
import { getModalDateFormat } from '@/utils/thaiDateHelper';

export default function CustomerSlipRecoveryModal({
  isOpen,
  onClose,
  selectedDate,
  onSlipSubmittedSuccess
}) {
  const { lineUserId } = useLineFriendship();

  const [step, setStep] = useState('searching'); // 'searching' | 'phone_prompt' | 'found_payment' | 'not_found' | 'success'
  const [phone, setPhone] = useState('');
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [foundBooking, setFoundBooking] = useState(null);

  // Slip upload state
  const [slipFile, setSlipFile] = useState(null);
  const [slipPreview, setSlipPreview] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedBank, setCopiedBank] = useState(false);
  const [timeLeft, setTimeLeft] = useState('15:00');
  const fileInputRef = useRef(null);

  // Auto-search by lineUserId on open
  useEffect(() => {
    if (!isOpen) {
      setStep('searching');
      setError('');
      setFoundBooking(null);
      setSlipFile(null);
      if (slipPreview) URL.revokeObjectURL(slipPreview);
      setSlipPreview('');
      return;
    }

    const autoCheckLine = async () => {
      if (lineUserId && lineUserId !== '-') {
        setSearching(true);
        try {
          const res = await fetch(`/api/booking/daily-hold?date=${selectedDate || ''}&line_user_id=${lineUserId}`);
          const data = await res.json();

          // 1. Check if already approved
          if (data.success && Array.isArray(data.approvedBookings) && data.approvedBookings.length > 0) {
            setFoundBooking(data.approvedBookings[0]);
            setStep('approved_pass');
            return;
          }

          // 2. Check if hold is active
          if (data.success && Array.isArray(data.activeHolds) && data.activeHolds.length > 0) {
            const hold = data.activeHolds[0];
            setFoundBooking(hold);
            if (hold.slip_url || (hold.note && hold.note.includes('SLIP_SUBMITTED'))) {
              setStep('waiting_review');
            } else {
              setStep('found_payment');
            }
            return;
          }
        } catch (e) {
          console.warn('[SlipRecovery] Auto-check LINE error:', e);
        } finally {
          setSearching(false);
        }
      }
      // If no LINE ID or not found, prompt for phone
      setStep('phone_prompt');
    };

    autoCheckLine();
  }, [isOpen, lineUserId, selectedDate]);

  // Countdown timer for found booking
  useEffect(() => {
    if (!foundBooking?.deadline || step !== 'found_payment') return;
    const interval = setInterval(() => {
      const diff = Math.max(0, Math.ceil((foundBooking.deadline - Date.now()) / 1000));
      const min = Math.floor(diff / 60);
      const sec = diff % 60;
      setTimeLeft(`${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`);
    }, 1000);
    return () => clearInterval(interval);
  }, [foundBooking, step]);

  // Handle phone search
  const handleSearchByPhone = async (e) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^0\d{8,9}$/.test(cleanPhone)) {
      setError('กรุณากรอกเบอร์โทรศัพท์ 10 หลักให้ถูกต้อง');
      return;
    }

    setError('');
    setSearching(true);

    try {
      const res = await fetch(`/api/booking/daily-hold?date=${selectedDate || ''}&phone=${cleanPhone}`);
      const data = await res.json();

      // 1. Check if already approved
      if (data.success && Array.isArray(data.approvedBookings) && data.approvedBookings.length > 0) {
        setFoundBooking(data.approvedBookings[0]);
        setStep('approved_pass');
      } else if (data.success && Array.isArray(data.activeHolds) && data.activeHolds.length > 0) {
        const hold = data.activeHolds[0];
        setFoundBooking(hold);
        if (hold.slip_url || (hold.note && hold.note.includes('SLIP_SUBMITTED'))) {
          setStep('waiting_review');
        } else {
          setStep('found_payment');
        }
      } else {
        setStep('not_found');
      }
    } catch (err) {
      console.error('[SlipRecovery] Search phone error:', err);
      setError('เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSearching(false);
    }
  };

  // Handle Slip Selection
  const handleSelectSlip = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('กรุณาเลือกไฟล์ภาพ JPG, PNG หรือ WebP ขนาดไม่เกิน 5 MB');
      return;
    }
    if (slipPreview) URL.revokeObjectURL(slipPreview);
    const url = URL.createObjectURL(file);
    setSlipFile(file);
    setSlipPreview(url);
    setError('');
  };

  // Handle Slip Submission
  const handleSubmitSlip = async () => {
    if (!slipFile && !slipPreview) {
      setError('กรุณาแนบภาพสลิปการโอนเงินก่อนกดยืนยันครับ');
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      let slipDataUrl = slipPreview;
      if (slipFile) {
        slipDataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => resolve(slipPreview);
          reader.readAsDataURL(slipFile);
        });
      }

      const res = await fetch('/api/booking/daily-hold', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: foundBooking?.id,
          action: 'submit_slip',
          slip_url: slipDataUrl
        })
      });

      const data = await res.json();
      if (!data.success) {
        setError(data.error || 'เกิดข้อผิดพลาดในการส่งสลิป กรุณาลองใหม่อีกครั้ง');
        return;
      }

      setFoundBooking(prev => ({
        ...(prev || {}),
        slip_url: slipDataUrl
      }));
      setStep('waiting_review');
      onSlipSubmittedSuccess?.();
    } catch (err) {
      console.error('[SlipRecovery] Submit slip error:', err);
      setError('เกิดข้อผิดพลาดในการส่งสลิป กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyBankAccount = () => {
    navigator.clipboard?.writeText('012-3-45678-9');
    setCopiedBank(true);
    setTimeout(() => setCopiedBank(false), 2000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 animate-fade-in">
      <div className="bg-[#FAF6EE] rounded-2xl shadow-2xl w-full max-w-md border-2 border-[#8B4513] overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <header className="bg-[#FAEBD7] border-b-2 border-[#8B4513] px-4 py-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#8B4513] flex items-center justify-center text-amber-100 shadow-xs">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-extrabold text-sm text-[#4A3B32] leading-tight">
                แนบสลิปโอนเงิน / ติดตามการจอง
              </h2>
              <p className="text-[10px] text-[#8B4513]/70 font-semibold">
                วันที่ทำการค้า: {getModalDateFormat(selectedDate)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-black/10 transition-colors cursor-pointer"
            aria-label="ปิด"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Content Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 text-xs text-stone-800 custom-scrollbar">

          {/* 1. Step: Phone Prompt Search */}
          {step === 'phone_prompt' && (
            <div className="flex flex-col gap-4 text-center">
              <div className="w-12 h-12 rounded-full bg-amber-100 text-[#8B4513] flex items-center justify-center mx-auto shadow-xs">
                <Phone className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm text-[#4A3B32]">
                  ค้นหารายการจองของคุณ
                </h3>
                <p className="text-stone-600 mt-1 leading-relaxed">
                  กรุณากรอกเบอร์โทรศัพท์ที่ใช้ตอนทำรายการ เพื่อดึงข้อมูลบิลและแนบสลิปครับ
                </p>
              </div>

              {error && (
                <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs font-bold border border-red-200">
                  {error}
                </div>
              )}

              <form onSubmit={handleSearchByPhone} className="flex flex-col gap-3">
                <input
                  type="tel"
                  inputMode="tel"
                  required
                  autoFocus
                  maxLength={10}
                  value={phone}
                  onChange={e => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="เบอร์โทรศัพท์ 10 หลัก (เช่น 0812345678)"
                  className="w-full p-3 rounded-xl border-2 border-[#8B4513]/30 bg-white font-mono font-black text-center text-base focus:outline-none focus:ring-2 focus:ring-amber-500 text-[#4A3B32]"
                />

                <button
                  type="submit"
                  disabled={searching || !phone.trim()}
                  className="w-full py-3 px-4 bg-[#8B4513] hover:bg-[#5D4037] text-white rounded-xl font-extrabold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Search className="w-4 h-4" />
                  <span>{searching ? 'กำลังค้นหา...' : 'ค้นหาบิลจองเพื่อแนบสลิป'}</span>
                </button>
              </form>
            </div>
          )}

          {/* 2. Step: Found Payment & Slip Upload View */}
          {step === 'found_payment' && foundBooking && (
            <div className="flex flex-col gap-3 text-left animate-fade-in">
              <div className="bg-amber-100/70 border border-amber-300 rounded-xl p-3 flex justify-between items-center">
                <div>
                  <span className="text-[10px] text-stone-500 font-bold block">ล็อคของคุณ</span>
                  <span className="text-lg font-black text-[#4A3B32]">
                    ล็อค {cleanStallName(foundBooking.stall_name)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-stone-500 font-bold block">เวลากันล็อค</span>
                  <span className="font-mono text-sm font-black text-amber-900 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-amber-700" />
                    {timeLeft}
                  </span>
                </div>
              </div>

              {/* Bank Account Info Card */}
              <div className="bg-white rounded-xl border border-stone-200 p-3 shadow-2xs space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-stone-600">ยอดที่ต้องชำระทั้งสิ้น:</span>
                  <span className="text-base font-black text-[#8B4513]">
                    {parseNumber(foundBooking.total_price).toLocaleString('th-TH')} บาท
                  </span>
                </div>

                <div className="border-t border-dashed border-stone-200 pt-2 flex items-center justify-between bg-stone-50 p-2.5 rounded-lg">
                  <div>
                    <span className="text-[10px] text-stone-500 font-bold block">ธนาคารกสิกรไทย (KBANK)</span>
                    <span className="font-mono font-extrabold text-xs text-stone-800">012-3-45678-9</span>
                    <span className="text-[10px] text-stone-500 block">ตลาดนัดลาดสวายวินเทจ</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyBankAccount}
                    className="px-2 py-1 bg-white hover:bg-stone-100 text-stone-700 border border-stone-300 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedBank ? <CheckCircle2 className="w-3 h-3 text-green-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedBank ? 'ก๊อปปี้แล้ว' : 'คัดลอก'}</span>
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs font-bold border border-red-200">
                  {error}
                </div>
              )}

              {/* Slip Attachment Box */}
              <div className="bg-white rounded-xl border border-stone-200 p-3 shadow-2xs flex flex-col gap-2">
                <span className="font-extrabold text-stone-700 text-xs">
                  แนบภาพสลิปการโอนเงิน <span className="text-red-500">*</span>
                </span>

                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleSelectSlip}
                  className="hidden"
                />

                {slipPreview ? (
                  <div className="relative rounded-lg overflow-hidden border border-stone-200 bg-stone-100 text-center">
                    <img src={slipPreview} alt="Slip Preview" className="max-h-48 mx-auto object-contain p-1" />
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(slipPreview);
                        setSlipPreview('');
                        setSlipFile(null);
                      }}
                      className="absolute top-1.5 right-1.5 p-1 bg-black/60 text-white rounded-full hover:bg-black/80 cursor-pointer"
                      title="ลบภาพ"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-4 border-2 border-dashed border-[#8B4513]/30 hover:border-[#8B4513] rounded-xl flex flex-col items-center justify-center gap-1.5 text-stone-500 hover:text-[#8B4513] bg-stone-50/50 hover:bg-amber-50/30 transition-all cursor-pointer"
                  >
                    <Upload className="w-6 h-6 text-[#8B4513]" />
                    <span className="font-bold text-xs">แตะเพื่อเลือกรูปภาพสลิป</span>
                    <span className="text-[10px] text-stone-400">JPG, PNG หรือ WebP ขนาดไม่เกิน 5 MB</span>
                  </button>
                )}
              </div>

              {/* Submit Slip Button */}
              <button
                type="button"
                disabled={isSubmitting || (!slipFile && !slipPreview)}
                onClick={handleSubmitSlip}
                className="w-full py-3 px-4 bg-[#8B4513] hover:bg-[#5D4037] text-white rounded-xl font-black text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isSubmitting ? 'กำลังส่งสลิป...' : 'ยืนยันการแนบสลิป'}</span>
              </button>
            </div>
          )}

          {/* 2.1 Step: Waiting for Staff Review (Already Submitted Slip) */}
          {step === 'waiting_review' && foundBooking && (
            <div className="flex flex-col gap-3 text-left animate-fade-in">
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-amber-900 font-extrabold text-sm">
                  <Clock className="w-5 h-5 text-amber-700 animate-pulse" />
                  <span>สลิปส่งเรียบร้อยแล้ว · รอเจ้าหน้าที่ตรวจสอบ</span>
                </div>
                <p className="text-stone-600 leading-relaxed text-xs">
                  ระบบได้รับสลิปการโอนเงินของล็อค <strong>{cleanStallName(foundBooking.stall_name)}</strong> เรียบร้อยแล้ว ขณะนี้เจ้าหน้าที่กำลังตรวจสอบรายการ เมื่ออนุมัติแล้ว ล็อคจะเปลี่ยนเป็นสีแดง และเจ้าหน้าที่จะส่งตั๋วให้ทางไลน์ครับ
                </p>
              </div>

              <div className="bg-white rounded-xl border border-stone-200 p-3 shadow-2xs space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-stone-600">ล็อคที่จอง:</span>
                  <span className="font-black text-sm text-[#4A3B32]">
                    ล็อค {cleanStallName(foundBooking.stall_name)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-stone-600">ผู้จอง:</span>
                  <span className="font-bold text-stone-800">
                    {foundBooking.customer_name || foundBooking.booker_name || '-'}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs border-t border-stone-100 pt-1.5">
                  <span className="font-bold text-stone-600">ยอดเงินในสลิป:</span>
                  <span className="font-black text-base text-[#8B4513]">
                    {parseNumber(foundBooking.total_price).toLocaleString('th-TH')} บาท
                  </span>
                </div>
              </div>

              {foundBooking.slip_url && (
                <div className="bg-stone-50 rounded-xl border border-stone-200 p-2 text-center">
                  <span className="text-[10px] text-stone-500 font-bold block mb-1">ภาพสลิปที่แนบไว้</span>
                  <img src={foundBooking.slip_url} alt="สลิปที่แนบ" className="max-h-40 mx-auto object-contain rounded border border-stone-300" />
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-3 bg-[#8B4513] hover:bg-[#5D4037] text-white rounded-xl font-bold text-xs shadow-xs cursor-pointer transition-colors"
              >
                ตกลง / ปิดหน้าต่าง
              </button>
            </div>
          )}

          {/* 2.2 Step: Approved Digital Ticket Pass */}
          {step === 'approved_pass' && foundBooking && (
            <div className="flex flex-col gap-3 text-left animate-pop-in">
              <div className="bg-gradient-to-br from-emerald-50 to-teal-50 border-2 border-emerald-500 rounded-2xl p-4 shadow-sm flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-emerald-200 pb-2">
                  <div className="flex items-center gap-1.5 text-emerald-800 font-black text-sm">
                    <Ticket className="w-5 h-5 text-emerald-600" />
                    <span>ตั๋วเข้าขายประจำวัน (Digital Pass)</span>
                  </div>
                  <span className="bg-emerald-600 text-white font-extrabold text-[10px] px-2.5 py-0.5 rounded-full shadow-2xs">
                    ชำระแล้ว
                  </span>
                </div>

                <div className="text-center py-2 bg-white/80 rounded-xl border border-emerald-100">
                  <span className="text-[10px] text-stone-500 font-bold uppercase block">หมายเลขล็อค</span>
                  <span className="text-3xl font-black text-emerald-950">
                    {cleanStallName(foundBooking.stall_name)}
                  </span>
                  <span className="text-[11px] text-emerald-800 font-bold block mt-0.5">
                    {foundBooking.stall_name?.startsWith('F') ? 'โซนอาหาร' : 'โซนทั่วไป'}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs text-stone-700 bg-white/60 p-2.5 rounded-xl border border-emerald-100">
                  <div className="flex justify-between">
                    <span className="text-stone-500 font-medium">วันที่ทำการค้า:</span>
                    <span className="font-bold">{getModalDateFormat(foundBooking.date || selectedDate)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500 font-medium">ชื่อผู้จอง:</span>
                    <span className="font-bold">{foundBooking.customer_name || foundBooking.booker_name || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500 font-medium">สินค้าที่ขาย:</span>
                    <span className="font-bold">{foundBooking.product || 'ทั่วไป'}</span>
                  </div>
                  <div className="flex justify-between border-t border-dashed border-emerald-200 pt-1 font-black">
                    <span className="text-emerald-900">ยอดชำระทั้งสิ้น:</span>
                    <span className="text-emerald-900 text-sm">
                      {parseNumber(foundBooking.total_price).toLocaleString('th-TH')} บาท
                    </span>
                  </div>
                </div>

                <p className="text-[10.5px] text-stone-500 text-center font-medium leading-relaxed">
                  * กรุณาแคปเจอร์ภาพหน้าจอนี้ไว้ เพื่อแสดงต่อเจ้าหน้าที่ตรวจตลาดในวันทำการค้าครับ
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-3 bg-[#8B4513] hover:bg-[#5D4037] text-white rounded-xl font-bold text-xs shadow-xs cursor-pointer transition-colors"
              >
                เรียบร้อย / ปิดหน้าต่าง
              </button>
            </div>
          )}

          {/* 3. Step: Not Found Fallback */}
          {step === 'not_found' && (
            <div className="flex flex-col gap-4 text-center py-4">
              <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm text-[#4A3B32]">
                  ไม่พบรายการจองที่ค้างชำระ
                </h3>
                <p className="text-stone-600 mt-1 leading-relaxed">
                  ไม่พบบิลรอโอนเงินของเบอร์โทรนี้สำหรับวันนี้ครับ อาจเกิดจากกรอกเบอร์ไม่ตรง หรือหมดเวลากันล็อค 15 นาทีแล้ว
                </p>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setStep('phone_prompt'); setError(''); }}
                  className="w-full py-2.5 px-3 bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-xl font-bold text-xs transition-colors cursor-pointer"
                >
                  ลองกรอกเบอร์ใหม่อีกครั้ง
                </button>

                <a
                  href={`https://line.me/R/oaMessage/@ladsawaivintage/?${encodeURIComponent(`แจ้งปัญหาแนบสลิปไม่พบข้อมูล\nเบอร์ที่กรอก: ${phone}\nวันค้าขาย: ${selectedDate}\nรบกวนเจ้าหน้าที่ตรวจสอบให้ด้วยครับ`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-3 bg-[#06C755] hover:bg-[#05b34c] text-white rounded-xl font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>ติดต่อส่งสลิปให้เจ้าหน้าที่ทาง LINE</span>
                </a>
              </div>
            </div>
          )}

          {/* 4. Step: Success Confirmation */}
          {step === 'success' && (
            <div className="flex flex-col items-center gap-3 text-center py-4 animate-fade-in">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shadow-xs">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="font-black text-base text-[#4A3B32]">
                ส่งสลิปเรียบร้อยแล้ว!
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed max-w-xs">
                ระบบได้ส่งสลิปการโอนเงินของล็อค <strong>{cleanStallName(foundBooking?.stall_name)}</strong> เข้าสู่ระบบแล้ว เจ้าหน้าที่จะทำการตรวจสอบและอนุมัติล็อคให้ท่านในไม่กี่นาทีครับ
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full mt-2 py-2.5 px-4 bg-[#8B4513] hover:bg-[#5D4037] text-white rounded-xl font-bold text-xs shadow-xs cursor-pointer"
              >
                เสร็จสิ้น
              </button>
            </div>
          )}

        </div>

        {/* Footer */}
        <footer className="bg-[#FAEBD7] border-t border-[#8B4513]/20 px-4 py-2 flex justify-between items-center text-[10px] text-stone-500 shrink-0">
          <span>ตลาดนัดลาดสวายวินเทจ LVMS</span>
          <button type="button" onClick={onClose} className="font-bold hover:underline cursor-pointer">
            ปิด
          </button>
        </footer>

      </div>
    </div>
  );
}
