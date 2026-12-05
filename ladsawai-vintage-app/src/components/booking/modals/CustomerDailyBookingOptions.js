'use client';

import { useId, useState, useEffect, useRef } from 'react';
import { 
  ArrowLeft, Check, Clock3, FileText, Info, MessageCircle, 
  User, Zap, Copy, Upload, AlertCircle, CheckCircle2, ShieldCheck, X
} from 'lucide-react';
import { cleanStallName, parseNumber } from '@/utils/numberHelper';
import { getBookingLineDateFormat } from '@/utils/thaiDateHelper';
import { useLineFriendship } from '@/context/LineFriendshipContext';

export default function CustomerDailyBookingOptions({ 
  selectedStall, 
  selectedDate, 
  price, 
  bookingItems, 
  blocked = false,
  onHoldSuccess,
  onStepChange,
  onClose
}) {
  const [step, setStep] = useState('choice'); // 'choice' | 'form' | 'payment' | 'submitted'
  const { lineUserId } = useLineFriendship();

  useEffect(() => {
    onStepChange?.(step);
  }, [step, onStepChange]);
  const [activeTooltip, setActiveTooltip] = useState(null); // 'light' | 'fan' | 'appliance' | null
  const [form, setForm] = useState({ name: '', product: '', phone: '', light: 0, fan: 0, appliance: 0, appliances: '' });
  const [error, setError] = useState('');
  const [isHolding, setIsHolding] = useState(false);
  const [bookingData, setBookingData] = useState(null);
  const [deadline, setDeadline] = useState(null);
  const [timeLeft, setTimeLeft] = useState('15:00');
  const [slipFile, setSlipFile] = useState(null);
  const [slipPreview, setSlipPreview] = useState('');
  const [isSubmittingSlip, setIsSubmittingSlip] = useState(false);
  const [copiedBank, setCopiedBank] = useState(false);

  const id = useId();
  const fileInputRef = useRef(null);

  const items = bookingItems || [{ name: selectedStall?.name || '', price }];
  const stall = items.map(item => cleanStallName(item.name)).join(', ');
  const date = getBookingLineDateFormat(selectedDate);
  const rent = items.reduce((sum, item) => sum + Math.max(0, parseNumber(item.price)), 0);
  const elecPrice = form.light * 10 + form.fan * 10 + form.appliance * 50;
  const total = rent + elecPrice;
  const format = value => Number(value).toLocaleString('th-TH');

  const lineGenericMessage = `สนใจจองล็อควัน ${date}\nล็อค: ${stall}\nรบกวนเจ้าหน้าที่ช่วยจองและสอบถามรายละเอียดครับ/ค่ะ`;
  const lineGenericUrl = `https://line.me/R/oaMessage/@ladsawaivintage/?${encodeURIComponent(lineGenericMessage)}`;

  const fieldClass = 'p-2.5 border border-[#8B4513]/30 rounded-lg bg-white font-bold text-sm w-full focus:outline-none focus:ring-2 focus:ring-amber-500 text-[#4A3B32]';
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));

  // 15-Minute Countdown timer
  useEffect(() => {
    if (!deadline || step !== 'payment') return;
    const interval = setInterval(() => {
      const now = Date.now();
      const diff = Math.max(0, Math.ceil((deadline - now) / 1000));
      const min = Math.floor(diff / 60);
      const sec = diff % 60;
      setTimeLeft(`${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`);

      if (diff <= 0) {
        clearInterval(interval);
        setError('หมดเวลากันล็อค 15 นาทีแล้วครับ ล็อคจะถูกปล่อยว่างเพื่อให้ผู้จองท่านอื่นเลือก');
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [deadline, step]);

  // Clean up slip object URL
  useEffect(() => {
    return () => {
      if (slipPreview) URL.revokeObjectURL(slipPreview);
    };
  }, [slipPreview]);

  // Trigger Hold: Insert as 'ค้างชำระ' (Orange) in Supabase with Concurrency Check
  async function handleStartHold(event) {
    event.preventDefault();
    if (blocked || items.length === 0) {
      setError('กรุณาตรวจสอบล็อคก่อนดำเนินการต่อ');
      return;
    }
    if (!form.name.trim() || !form.product.trim() || !/^0\d{8,9}$/.test(form.phone)) {
      setError('กรุณากรอกชื่อ สินค้า และเบอร์โทรให้ถูกต้องครบถ้วน');
      return;
    }
    if (form.appliance > 0 && !form.appliances.trim()) {
      setError('กรุณาระบุชนิดอุปกรณ์ไฟฟ้าที่ใช้งาน');
      return;
    }

    setError('');
    setIsHolding(true);

    try {
      const res = await fetch('/api/booking/daily-hold', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: selectedDate,
          stall_name: stall,
          customer_name: form.name.trim(),
          product: form.product.trim(),
          phone: form.phone.trim(),
          stall_price: rent,
          total_price: total,
          elec_unit: form.light + form.fan + form.appliance,
          elec_price: elecPrice,
          line_user_id: lineUserId || ''
        })
      });

      const data = await res.json();
      if (!data.success) {
        setError(data.error || 'ไม่สามารถทำการกันล็อคได้ กรุณาลองใหม่อีกครั้ง');
        return;
      }

      setBookingData(data.booking);
      setDeadline(data.deadline || Date.now() + 15 * 60 * 1000);
      setStep('payment');

      // Notify parent to refresh Kiosk live map so it turns Orange immediately
      onHoldSuccess?.();
    } catch (err) {
      console.error('Hold error:', err);
      setError('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsHolding(false);
    }
  }

  // Handle Slip File Selection
  function handleSelectSlip(e) {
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
  }

  // Submit Slip
  async function handleSubmitSlip() {
    if (!slipFile && !slipPreview) {
      setError('กรุณาแนบภาพสลิปการโอนเงินก่อนกดยืนยันครับ');
      return;
    }

    setError('');
    setIsSubmittingSlip(true);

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
          bookingId: bookingData?.id,
          action: 'submit_slip',
          slip_url: slipDataUrl
        })
      });

      const data = await res.json();
      if (!data.success) {
        setError(data.error || 'เกิดข้อผิดพลาดในการส่งสลิป กรุณาลองใหม่อีกครั้ง');
        return;
      }

      setStep('submitted');
      onHoldSuccess?.();
    } catch (err) {
      console.error('Submit slip error:', err);
      setError('เกิดข้อผิดพลาดในการส่งสลิป กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsSubmittingSlip(false);
    }
  }

  const handleCopyBankAccount = () => {
    navigator.clipboard?.writeText('012-3-45678-9');
    setCopiedBank(true);
    setTimeout(() => setCopiedBank(false), 2000);
  };

  const pricing = (
    <div className="bg-[#F5E6D3]/40 p-3 rounded-xl border border-[#D7CCC8] flex flex-col gap-1.5 text-xs">
      <h4 className="font-extrabold text-[#5D4037] text-left border-b border-[#8B4513]/20 pb-1">
        สรุปค่าใช้จ่ายประจำวัน
      </h4>
      {items.map(item => (
        <div key={item.name} className="flex justify-between gap-2">
          <span>ค่าเช่าล็อค {cleanStallName(item.name)}</span>
          <span className="font-bold">{format(Math.max(0, parseNumber(item.price)))} บาท</span>
        </div>
      ))}
      {form.light > 0 && (
        <div className="flex justify-between gap-2 text-gray-700">
          <span>หลอดไฟ {form.light} หลอด × 10</span>
          <span className="font-bold">+{format(form.light * 10)} บาท</span>
        </div>
      )}
      {form.fan > 0 && (
        <div className="flex justify-between gap-2 text-gray-700">
          <span>พัดลม {form.fan} เครื่อง × 10</span>
          <span className="font-bold">+{format(form.fan * 10)} บาท</span>
        </div>
      )}
      {form.appliance > 0 && (
        <div className="flex justify-between gap-2 text-gray-700">
          <span>อุปกรณ์อื่น {form.appliance} เครื่อง × 50</span>
          <span className="font-bold">+{format(form.appliance * 50)} บาท</span>
        </div>
      )}
      <div className="border-t border-dashed border-[#8B4513]/30 pt-2 flex justify-between items-center gap-2">
        <span className="font-black text-[#3E2723]">ยอดรวมที่ต้องชำระทั้งสิ้น</span>
        <span className="font-black text-lg text-amber-900">{format(total)} บาท</span>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-3 text-left">
      {/* 1. Step: Choice */}
      {step === 'choice' && (
        <>
          <h4 className="font-extrabold text-sm text-[#4A3B32] text-center">เลือกวิธีจอง</h4>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="min-w-0 text-center">
              <a
                href={blocked ? undefined : lineGenericUrl}
                aria-disabled={blocked}
                target="_blank"
                rel="noopener noreferrer"
                className={`min-h-[76px] w-full px-2 py-3 bg-[#06C755] hover:bg-[#05b34c] text-white rounded-xl shadow-xs flex flex-col items-center justify-center gap-1 text-xs font-extrabold transition-all cursor-pointer ${
                  blocked ? 'opacity-40 pointer-events-none' : ''
                }`}
              >
                <MessageCircle className="w-5 h-5 shrink-0" />
                <span>จองผ่าน LINE</span>
              </a>
              <p className="text-[11px] text-gray-500 mt-1.5 leading-tight">ให้เจ้าหน้าที่ช่วยจอง</p>
            </div>
            <div className="min-w-0 text-center">
              <button
                type="button"
                disabled={blocked}
                onClick={() => setStep('form')}
                className="min-h-[76px] w-full px-2 py-3 bg-[#8B4513] hover:bg-[#5D4037] text-white rounded-xl shadow-xs flex flex-col items-center justify-center gap-1 text-xs font-extrabold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <FileText className="w-5 h-5 shrink-0" />
                <span>กรอกจองเอง</span>
              </button>
              <p className="text-[11px] text-gray-500 mt-1.5 leading-tight">กันล็อคทันที 15 นาที</p>
            </div>
          </div>
        </>
      )}

      {/* 2. Step: Form */}
      {step === 'form' && (
        <>
          <button
            type="button"
            onClick={() => { setStep('choice'); setError(''); }}
            className="flex items-center gap-1 text-[11px] font-bold text-[#8B4513] cursor-pointer self-start hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>กลับไปเลือกวิธีจอง</span>
          </button>

          <div className="bg-[#5D4037] text-white px-3 py-2 rounded-lg flex items-center gap-1.5 text-xs font-bold">
            <User className="w-4 h-4 text-amber-200" />
            <span>กรอกข้อมูลผู้จองรายวัน</span>
          </div>

          <form onSubmit={handleStartHold} className="flex flex-col gap-2.5 text-xs">
            <div className="bg-[#F5E6D3]/15 p-2.5 rounded-xl border border-[#D7CCC8]/60 flex flex-col gap-2">
              {/* แถวที่ 1: ชื่อผู้จอง (50%) | เบอร์โทรศัพท์ (50%) */}
              <div className="grid grid-cols-2 gap-2">
                <label htmlFor={`${id}-name`} className="flex flex-col gap-1">
                  <span className="font-bold text-gray-700 text-[11px]">ชื่อผู้จอง <span className="text-red-500">*</span></span>
                  <input
                    id={`${id}-name`}
                    required
                    maxLength={80}
                    autoComplete="name"
                    value={form.name}
                    onChange={e => update('name', e.target.value)}
                    className={`${fieldClass} py-2 px-2.5 text-xs`}
                    placeholder="เช่น พี่ป้อม, สมชาย"
                  />
                </label>

                <label htmlFor={`${id}-phone`} className="flex flex-col gap-1">
                  <span className="font-bold text-gray-700 text-[11px]">เบอร์โทรศัพท์ <span className="text-red-500">*</span></span>
                  <input
                    id={`${id}-phone`}
                    required
                    type="tel"
                    inputMode="tel"
                    pattern="0[0-9]{8,9}"
                    maxLength={10}
                    value={form.phone}
                    onChange={e => update('phone', e.target.value.replace(/\D/g, ''))}
                    className={`${fieldClass} py-2 px-2.5 text-xs`}
                    placeholder="เบอร์โทร 10 หลัก"
                  />
                </label>
              </div>

              {/* แถวที่ 2: สินค้าที่ขาย (50%) | ไฟ 3 ช่อง หลอดไฟ พัดลม อุปกรณ์อื่น (50%) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-start">
                {/* ครึ่งซ้าย: สินค้าที่ขาย */}
                <label htmlFor={`${id}-product`} className="flex flex-col gap-1">
                  <span className="font-bold text-gray-700 text-[11px]">สินค้าที่ขาย <span className="text-red-500">*</span></span>
                  <input
                    id={`${id}-product`}
                    required
                    maxLength={150}
                    value={form.product}
                    onChange={e => update('product', e.target.value)}
                    className={`${fieldClass} py-2 px-2.5 text-xs`}
                    placeholder="เช่น ลูกชิ้นทอด, เสื้อผ้า"
                  />
                </label>

                {/* ครึ่งขวา: ช่องกรอกจำนวนไฟ 3 ช่อง พร้อมปุ่มไอคอน (!) แยกแต่ละชนิด */}
                <div className="grid grid-cols-3 gap-1.5">
                  {/* 1. หลอดไฟ */}
                  <label htmlFor={`${id}-light`} className="flex flex-col gap-1">
                    <span className="font-bold text-gray-700 flex items-center justify-between text-[11px]">
                      <span>หลอดไฟ</span>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setActiveTooltip(activeTooltip === 'light' ? null : 'light'); }}
                        className="w-3.5 h-3.5 rounded-full bg-amber-100 hover:bg-amber-200 text-[#8B4513] font-black text-[9.5px] flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
                        title="คลิกดูอัตราค่าไฟหลอดไฟ"
                        aria-label="ดูอัตราค่าไฟหลอดไฟ"
                      >
                        !
                      </button>
                    </span>
                    <input
                      id={`${id}-light`}
                      required
                      type="number"
                      min="0"
                      max="20"
                      step="1"
                      value={form.light}
                      onChange={e => update('light', e.target.value === '' ? '' : Math.min(20, Math.max(0, Math.trunc(Number(e.target.value) || 0))))}
                      className={`${fieldClass} text-center py-2 px-1 text-xs`}
                    />
                    <span className="text-[9.5px] text-gray-400 text-center font-medium">10 บ./ดวง</span>
                  </label>

                  {/* 2. พัดลม */}
                  <label htmlFor={`${id}-fan`} className="flex flex-col gap-1">
                    <span className="font-bold text-gray-700 flex items-center justify-between text-[11px]">
                      <span>พัดลม</span>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setActiveTooltip(activeTooltip === 'fan' ? null : 'fan'); }}
                        className="w-3.5 h-3.5 rounded-full bg-amber-100 hover:bg-amber-200 text-[#8B4513] font-black text-[9.5px] flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
                        title="คลิกดูอัตราค่าไฟพัดลม"
                        aria-label="ดูอัตราค่าไฟพัดลม"
                      >
                        !
                      </button>
                    </span>
                    <input
                      id={`${id}-fan`}
                      required
                      type="number"
                      min="0"
                      max="20"
                      step="1"
                      value={form.fan}
                      onChange={e => update('fan', e.target.value === '' ? '' : Math.min(20, Math.max(0, Math.trunc(Number(e.target.value) || 0))))}
                      className={`${fieldClass} text-center py-2 px-1 text-xs`}
                    />
                    <span className="text-[9.5px] text-gray-400 text-center font-medium">10 บ./ตัว</span>
                  </label>

                  {/* 3. อุปกรณ์อื่น */}
                  <label htmlFor={`${id}-appliance`} className="flex flex-col gap-1">
                    <span className="font-bold text-gray-700 flex items-center justify-between text-[11px]">
                      <span className="truncate">อื่น ๆ</span>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setActiveTooltip(activeTooltip === 'appliance' ? null : 'appliance'); }}
                        className="w-3.5 h-3.5 rounded-full bg-amber-100 hover:bg-amber-200 text-[#8B4513] font-black text-[9.5px] flex items-center justify-center cursor-pointer transition-colors shrink-0 shadow-2xs"
                        title="คลิกดูอัตราค่าไฟอุปกรณ์อื่น"
                        aria-label="ดูอัตราค่าไฟอุปกรณ์อื่น"
                      >
                        !
                      </button>
                    </span>
                    <input
                      id={`${id}-appliance`}
                      required
                      type="number"
                      min="0"
                      max="20"
                      step="1"
                      value={form.appliance}
                      onChange={e => update('appliance', e.target.value === '' ? '' : Math.min(20, Math.max(0, Math.trunc(Number(e.target.value) || 0))))}
                      className={`${fieldClass} text-center py-2 px-1 text-xs`}
                    />
                    <span className="text-[9.5px] text-gray-400 text-center font-medium">50 บ./ชิ้น</span>
                  </label>
                </div>
              </div>

              {/* Tooltip / Popover สำหรับอัตราค่าไฟของแต่ละชนิดเมื่อกดหรือวางเมาส์ที่ไอคอน (!) */}
              {activeTooltip && (
                <div className="p-2.5 rounded-lg bg-[#4A3B32] text-amber-50 text-[11px] leading-relaxed shadow-md border border-amber-500/30 animate-fade-in text-left">
                  <div className="flex justify-between items-center gap-1 mb-1 border-b border-amber-600/30 pb-1">
                    <span className="font-bold text-amber-200 flex items-center gap-1">
                      <Info className="w-3.5 h-3.5 text-amber-300" />
                      {activeTooltip === 'light' && 'เกณฑ์คิดค่าไฟ: หลอดไฟ'}
                      {activeTooltip === 'fan' && 'เกณฑ์คิดค่าไฟ: พัดลม'}
                      {activeTooltip === 'appliance' && 'เกณฑ์คิดค่าไฟ: อุปกรณ์ไฟฟ้าอื่น ๆ'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTooltip(null)}
                      className="text-amber-200 hover:text-white p-0.5 rounded cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="text-[10.5px] text-amber-100/90 space-y-0.5 font-normal">
                    {activeTooltip === 'light' && (
                      <>
                        <p>• หลอดไฟทั่วไป ไม่เกิน 35W = <strong>10 บาท/หลอด</strong></p>
                        <p>• ไฟนีออนยาว / หลอด T8 หรือสปอร์ตไลท์ LED (40–100W) = <strong>20 บาท/หลอด</strong></p>
                        <p>• กรณีเป็นไฟเส้น LED ประดับ ความยาว 2 เมตรขึ้นไป คิดเส้นละ <strong>20 บาท</strong></p>
                      </>
                    )}
                    {activeTooltip === 'fan' && (
                      <>
                        <p>• พัดลมขนาดไม่เกิน 16 นิ้ว = <strong>10 บาท/เครื่อง</strong></p>
                        <p>• พัดลมขนาด 17 นิ้วขึ้นไป = <strong>20 บาท/เครื่อง</strong></p>
                        <p>• ถ้าเป็นพัดลมที่มีลักษณะมอเตอร์อุตสาหกรรม หรือพัดลมไอเย็น คิดตัวละ <strong>50 บาท</strong></p>
                      </>
                    )}
                    {activeTooltip === 'appliance' && (
                      <>
                        <p>• เครื่องใช้ไฟฟ้าทั่วไปเกิน 35W เช่น เตาไฟฟ้า, หม้อทอด, หม้อหุงข้าว, เตาอบ, กาน้ำร้อน คิด <strong>50 บาท/เครื่อง</strong></p>
                        <p className="text-[10px] text-amber-300">* กรุณาระบุชื่อเครื่องใช้ไฟฟ้าในช่องด้านล่างเพื่อคำนวณโหลดไฟของตลาด</p>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* ช่องระบุชนิดอุปกรณ์ไฟฟ้าเพิ่มเติม (แสดงเฉพาะเมื่อกรอกอุปกรณ์อื่น > 0) */}
              {form.appliance > 0 && (
                <label htmlFor={`${id}-appliances`} className="flex flex-col gap-1 animate-fade-in pt-1">
                  <span className="font-bold text-gray-700 text-[11px]">ระบุชนิดอุปกรณ์ไฟฟ้าอื่น ๆ <span className="text-red-500">*</span></span>
                  <input
                    id={`${id}-appliances`}
                    required
                    maxLength={150}
                    value={form.appliances}
                    onChange={e => update('appliances', e.target.value)}
                    className={`${fieldClass} py-2 px-2.5 text-xs`}
                    placeholder="เช่น หม้อทอด 1 เครื่อง, เตาแม่เหล็กไฟฟ้า 1 เตา"
                  />
                </label>
              )}
            </div>

            {pricing}

            {error && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={blocked || isHolding}
              className="w-full py-3 bg-[#8B4513] hover:bg-[#5D4037] text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Clock3 className="w-4 h-4" />
              <span>{isHolding ? 'กำลังตรวจสอบและกันล็อค...' : 'ยืนยันจอง · กันล็อค 15 นาที'}</span>
            </button>
          </form>
        </>
      )}

      {/* 3. Step: Payment & 15-Minute Countdown */}
      {step === 'payment' && (
        <div className="flex flex-col gap-3 text-xs">
          {/* Active Hold Status Banner */}
          <div className="bg-orange-50 border-2 border-orange-300 rounded-xl p-3 flex flex-col gap-1">
            <div className="flex justify-between items-center">
              <span className="text-orange-950 font-bold flex items-center gap-1">
                <Clock3 className="w-4 h-4 text-orange-600 animate-pulse" />
                เวลานับถอยหลังชำระเงิน:
              </span>
              <strong className="font-mono text-2xl font-black text-orange-800">{timeLeft}</strong>
            </div>
            <p className="text-[10px] text-orange-800">
              * ระบบบันทึกล็อคเป็น <span className="font-bold underline">"ค้างชำระ (สีส้ม)"</span> บนผังแล้ว กรุณาโอนเงินและแนบสลิปก่อนหมดเวลา
            </p>
          </div>

          {/* Bank Transfer Details Box */}
          <div className="bg-[#FAEBD7]/70 border border-[#8B4513]/30 rounded-xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between border-b border-[#8B4513]/20 pb-1.5">
              <span className="font-extrabold text-[#5D4037] flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-emerald-700" /> บัญชีรับโอนเงินของตลาด
              </span>
              <span className="text-[10px] bg-green-100 text-green-800 font-bold px-1.5 py-0.5 rounded">
                กสิกรไทย
              </span>
            </div>

            <div className="flex items-center justify-between bg-white p-2 rounded-lg border border-amber-200">
              <div>
                <p className="text-[10px] text-gray-500 font-bold">เลขที่บัญชี</p>
                <p className="font-mono text-base font-black text-gray-800 tracking-wider">012-3-45678-9</p>
                <p className="text-[10px] text-gray-600 font-semibold">ชื่อบัญชี: ตลาดนัดลาดสวายวินเทจ</p>
              </div>
              <button
                type="button"
                onClick={handleCopyBankAccount}
                className="flex items-center gap-1 px-2.5 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg font-bold text-xs cursor-pointer transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedBank ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
              </button>
            </div>

            <div className="flex justify-between items-center pt-1 font-bold">
              <span className="text-[#4A3B32]">ยอดเงินที่ต้องโอน:</span>
              <span className="text-xl font-black text-amber-900">{format(total)} บาท</span>
            </div>
          </div>

          {/* Slip Attachment Box */}
          <div className="bg-white p-3 rounded-xl border border-gray-300 flex flex-col gap-2">
            <span className="font-bold text-gray-800 flex items-center gap-1">
              <Upload className="w-4 h-4 text-[#8B4513]" /> แนบสลิปการโอนเงิน
            </span>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleSelectSlip}
              className="text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-amber-100 file:text-amber-900 hover:file:bg-amber-200 cursor-pointer"
            />

            {slipPreview && (
              <div className="mt-1 relative border border-amber-300 rounded-lg overflow-hidden max-h-36 flex items-center justify-center bg-gray-50">
                <img src={slipPreview} alt="Slip Preview" className="max-h-36 object-contain" />
              </div>
            )}
          </div>

          {error && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={isSubmittingSlip || !slipPreview}
            onClick={handleSubmitSlip}
            className="w-full py-3 bg-[#06C755] hover:bg-[#05b34c] text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Check className="w-4 h-4" />
            <span>{isSubmittingSlip ? 'กำลังส่งสลิป...' : 'ยืนยันส่งสลิปให้เจ้าหน้าที่ตรวจ'}</span>
          </button>
        </div>
      )}

      {/* 4. Step: Submitted / Reviewing */}
      {step === 'submitted' && (
        <div className="flex flex-col gap-3 text-left animate-fade-in text-xs">
          {/* Yellow status card */}
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-amber-900 font-extrabold text-sm">
              <Clock3 className="w-5 h-5 text-amber-700 animate-pulse" />
              <span>สลิปส่งเรียบร้อยแล้ว · รอเจ้าหน้าที่ตรวจสอบ</span>
            </div>
            <p className="text-stone-600 leading-relaxed text-xs">
              ระบบได้รับสลิปการโอนเงินของล็อค <strong>{stall}</strong> เรียบร้อยแล้ว ขณะนี้เจ้าหน้าที่กำลังตรวจสอบรายการ เมื่ออนุมัติแล้ว ล็อคจะเปลี่ยนเป็นสีแดง และเจ้าหน้าที่จะส่งตั๋วให้ทางไลน์ครับ
            </p>
          </div>

          {/* White details card */}
          <div className="bg-white rounded-xl border border-stone-200 p-3 shadow-2xs space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-bold text-stone-600">ล็อคที่จอง:</span>
              <span className="font-black text-sm text-[#4A3B32]">
                ล็อค {stall}
              </span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="font-bold text-stone-600">ผู้จอง:</span>
              <span className="font-bold text-stone-800">
                {form.name || '-'}
              </span>
            </div>
            <div className="flex justify-between items-center text-xs border-t border-stone-100 pt-1.5">
              <span className="font-bold text-stone-600">ยอดเงินในสลิป:</span>
              <span className="font-black text-base text-[#8B4513]">
                {format(total)} บาท
              </span>
            </div>
          </div>

          {/* Slip preview */}
          {slipPreview && (
            <div className="bg-stone-50 rounded-xl border border-stone-200 p-2 text-center">
              <span className="text-[10px] text-stone-500 font-bold block mb-1">ภาพสลิปที่แนบไว้</span>
              <img src={slipPreview} alt="สลิปที่แนบ" className="max-h-40 mx-auto object-contain rounded border border-stone-300" />
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-3 bg-[#8B4513] hover:bg-[#5D4037] text-white rounded-xl font-bold text-xs shadow-xs cursor-pointer transition-colors text-center"
          >
            ตกลง / ปิดหน้าต่าง
          </button>
        </div>
      )}
    </div>
  );
}
