'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  X, Check, AlertCircle, Clock, Copy, ExternalLink, 
  Phone, Utensils, Shirt, Store, CheckCircle, RefreshCw, 
  MessageCircle, ArrowLeft, Image as ImageIcon, ShieldCheck
} from 'lucide-react';
import { cleanStallName, parseNumber } from '@/utils/numberHelper';
import { getModalDateFormat } from '@/utils/thaiDateHelper';

export default function DailyPendingApprovalsModal({
  isOpen,
  onClose,
  selectedDate,
  onApprovalSuccess,
  bookings = []
}) {
  const [activeHolds, setActiveHolds] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [inspectingHold, setInspectingHold] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [copiedPhoneId, setCopiedPhoneId] = useState(null);
  const [toastMessage, setToastMessage] = useState('');
  const [currentTime, setCurrentTime] = useState(Date.now());

  // Update clock every second for countdowns
  useEffect(() => {
    if (!isOpen) return;
    const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

  // Fetch active pending holds from API
  const fetchPendingHolds = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/booking/daily-hold?date=${selectedDate || ''}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.activeHolds)) {
        setActiveHolds(data.activeHolds);
        // If currently inspecting a hold, update its reference
        if (inspectingHold) {
          const updated = data.activeHolds.find(h => h.id === inspectingHold.id);
          if (updated) setInspectingHold(updated);
        }
      }
    } catch (err) {
      console.error('Failed fetching pending holds:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchPendingHolds();
      const interval = setInterval(fetchPendingHolds, 6000);
      return () => clearInterval(interval);
    } else {
      setInspectingHold(null);
      setToastMessage('');
    }
  }, [isOpen, selectedDate]);

  // Merge holds from API with bookings from props that are 'ค้างชำระ'
  const mergedList = useMemo(() => {
    const list = [...activeHolds];
    const seenIds = new Set(list.map(h => h.id));

    (bookings || []).forEach(b => {
      if (b.status === 'ค้างชำระ' && !seenIds.has(b.id)) {
        let deadline = null;
        if (b.note && b.note.includes('HOLD:')) {
          const match = b.note.match(/HOLD:([^\s|]+)/);
          if (match && match[1]) deadline = new Date(match[1]).getTime();
        }
        if (!deadline && b.created_at) {
          deadline = new Date(b.created_at).getTime() + 15 * 60 * 1000;
        }

        // Extract phone from note if not in top level
        let tel = b.phone || '';
        if (!tel && b.note && b.note.includes('TEL:')) {
          const m = b.note.match(/TEL:([^\s|]+)/);
          if (m && m[1] && m[1] !== '-') tel = m[1];
        }

        // Extract slip_url from note if not in top level
        let slipUrl = b.slip_url || '';
        if (!slipUrl && b.note && b.note.includes('SLIP_URL:')) {
          const m = b.note.match(/SLIP_URL:([^\s|]+)/);
          if (m && m[1]) slipUrl = m[1];
        }

        list.push({
          ...b,
          phone: tel,
          slip_url: slipUrl,
          deadline: deadline || (Date.now() + 15 * 60 * 1000)
        });
        seenIds.add(b.id);
      }
    });

    return list;
  }, [activeHolds, bookings]);

  if (!isOpen) return null;

  // Helper: Format countdown timer (when reaches 0, stays at 00:00 - NO "หมดเวลาแล้ว")
  const getCountdownDisplay = (deadline) => {
    if (!deadline) return { text: '00:00', isZero: true };
    const diffSec = Math.max(0, Math.ceil((deadline - currentTime) / 1000));
    const min = Math.floor(diffSec / 60);
    const sec = diffSec % 60;
    return {
      text: `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`,
      isZero: diffSec === 0
    };
  };

  const handleCopyPhone = (phone, id) => {
    if (!phone) return;
    navigator.clipboard?.writeText(phone);
    setCopiedPhoneId(id);
    setTimeout(() => setCopiedPhoneId(null), 2000);
  };

  // 1. Action: Approve booking
  const handleApprove = async (hold) => {
    if (!hold?.id) return;
    setActionLoading(true);
    try {
      const res = await fetch('/api/booking/daily-hold', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: hold.id,
          action: 'approve',
          staffNote: 'อนุมัติผ่านระบบตรวจสลิป'
        })
      });
      const data = await res.json();
      if (data.success) {
        setToastMessage(`✅ อนุมัติการจองล็อค ${hold.stall_name} เรียบร้อยแล้ว`);
        setInspectingHold(null);
        await fetchPendingHolds();
        onApprovalSuccess?.();
      } else {
        alert(data.error || 'เกิดข้อผิดพลาดในการอนุมัติ');
      }
    } catch (err) {
      console.error('Approve error:', err);
      alert('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
    } finally {
      setActionLoading(false);
    }
  };

  // 2. Action: Release / Cancel hold
  const handleRelease = async (hold) => {
    if (!hold?.id) return;
    const confirmCancel = window.confirm(`ต้องการยกเลิกและปล่อยล็อค "${hold.stall_name}" ให้กลับมาว่างใช่หรือไม่?`);
    if (!confirmCancel) return;

    setActionLoading(true);
    try {
      const res = await fetch('/api/booking/daily-hold', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: hold.id,
          action: 'release'
        })
      });
      const data = await res.json();
      if (data.success) {
        setToastMessage(`ปล่อยล็อค ${hold.stall_name} ให้ว่างเรียบร้อยแล้ว`);
        setInspectingHold(null);
        await fetchPendingHolds();
        onApprovalSuccess?.();
      } else {
        alert(data.error || 'เกิดข้อผิดพลาดในการปล่อยล็อค');
      }
    } catch (err) {
      console.error('Release error:', err);
      alert('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
    } finally {
      setActionLoading(false);
    }
  };

  // 3. Action: Copy Slip & Open LINE Chat
  const handleCopySlipAndGoToChat = async (hold) => {
    const slipUrl = hold?.slip_url;
    let copied = false;

    if (slipUrl) {
      try {
        if (slipUrl.startsWith('data:image/')) {
          // Convert base64 data URL to blob
          const res = await fetch(slipUrl);
          const blob = await res.blob();
          await navigator.clipboard.write([
            new ClipboardItem({ [blob.type]: blob })
          ]);
          copied = true;
        } else {
          // Normal URL
          const imgRes = await fetch(slipUrl);
          const blob = await imgRes.blob();
          await navigator.clipboard.write([
            new ClipboardItem({ [blob.type || 'image/png']: blob })
          ]);
          copied = true;
        }
      } catch (err) {
        console.warn('Clipboard image write failed, falling back to text copy:', err);
        try {
          const summaryText = `[แจ้งตรวจสอบยอดสลิป ตลาดนัดลาดสวายวินเทจ]\nล็อค: ${hold.stall_name}\nผู้จอง: ${hold.customer_name || hold.booker_name}\nเบอร์โทร: ${hold.phone || '-'}\nยอดรวมในระบบ: ${hold.total_price} บาท`;
          await navigator.clipboard.writeText(summaryText);
          copied = true;
        } catch (e) {}
      }
    }

    setToastMessage('📋 ก๊อปปี้รูปสลิปแล้ว! กำลังเปิดหน้าต่างแชท... กรุณากดวาง (Ctrl+V) ในแชทได้ทันที');

    // Open LINE OA Chat Manager or custom chat URL
    const lineChatUrl = process.env.NEXT_PUBLIC_LINE_CHAT_URL || 'https://chat.line.biz/';
    setTimeout(() => {
      window.open(lineChatUrl, '_blank', 'noopener,noreferrer');
    }, 350);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4 animate-fade-in">
      <div className="bg-[#FAF6EE] rounded-2xl shadow-2xl w-full max-w-4xl border-2 border-[#8B4513] overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Modal Header */}
        <header className="bg-[#FAEBD7] border-b-2 border-[#8B4513] px-4 py-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#8B4513] flex items-center justify-center text-amber-100 shadow-xs">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-extrabold text-sm sm:text-base text-[#4A3B32] leading-tight flex items-center gap-2">
                <span>จัดการรายการจองรอตรวจสอบ</span>
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-[#8B4513] text-white">
                  {mergedList.length} รายการ
                </span>
              </h2>
              <p className="text-[11px] text-[#8B4513]/70 font-semibold">
                วันที่ทำการค้า: {getModalDateFormat(selectedDate)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchPendingHolds}
              disabled={isLoading}
              className="p-1.5 rounded-lg border border-[#8B4513]/30 bg-white hover:bg-amber-50 text-[#8B4513] transition-colors cursor-pointer"
              title="รีเฟรชข้อมูล"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-black/10 transition-colors cursor-pointer"
              aria-label="ปิด"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Toast Notification Banner */}
        {toastMessage && (
          <div className="bg-emerald-700 text-white px-4 py-2 text-xs font-bold flex justify-between items-center shadow-inner animate-fade-in">
            <span>{toastMessage}</span>
            <button type="button" onClick={() => setToastMessage('')} className="text-white hover:text-emerald-200 cursor-pointer">
              ✕
            </button>
          </div>
        )}

        {/* Modal Content */}
        <div className="p-3 sm:p-5 overflow-y-auto flex-1 min-h-0 custom-scrollbar">

          {/* VIEW 1: Detail & Slip Inspection Sub-View */}
          {inspectingHold ? (
            <div className="flex flex-col gap-4 animate-fade-in">
              <button
                type="button"
                onClick={() => setInspectingHold(null)}
                className="flex items-center gap-1.5 text-xs font-bold text-[#8B4513] hover:underline self-start cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>กลับไปหน้ารายการรอตรวจสอบ</span>
              </button>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Left: Slip Image Box */}
                <div className="bg-stone-900/5 rounded-xl border border-stone-300 p-3 flex flex-col items-center justify-center min-h-[300px] max-h-[460px] relative overflow-hidden bg-white">
                  {inspectingHold.slip_url ? (
                    <img
                      src={inspectingHold.slip_url}
                      alt="สลิปโอนเงิน"
                      className="max-h-[420px] max-w-full object-contain rounded-lg shadow-sm border border-stone-200"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-stone-400 p-8 text-center">
                      <ImageIcon className="w-12 h-12 stroke-[1.5]" />
                      <p className="font-bold text-xs text-stone-600">ยังไม่มีการแนบภาพสลิป</p>
                      <p className="text-[11px] text-stone-400">ลูกค้าอาจอยู่ในขั้นตอนดำเนินการโอนเงิน</p>
                    </div>
                  )}
                </div>

                {/* Right: Booking Summary Info & Actions */}
                <div className="flex flex-col justify-between gap-3 bg-white p-4 rounded-xl border border-[#8B4513]/20 shadow-xs">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                      <div>
                        <span className="text-[10px] text-stone-500 font-bold uppercase block">ล็อคที่จอง</span>
                        <span className="text-xl font-black text-[#4A3B32]">
                          {cleanStallName(inspectingHold.stall_name)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-stone-500 font-bold uppercase block">เวลากันล็อค</span>
                        <span className="font-mono text-base font-black px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {getCountdownDisplay(inspectingHold.deadline).text}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-[#FAF6EE] p-2.5 rounded-lg border border-[#8B4513]/10">
                        <span className="text-[10px] text-stone-500 font-bold block mb-0.5">ผู้จอง</span>
                        <span className="font-extrabold text-stone-800">
                          {inspectingHold.customer_name || inspectingHold.booker_name || '-'}
                        </span>
                      </div>
                      <div className="bg-[#FAF6EE] p-2.5 rounded-lg border border-[#8B4513]/10 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] text-stone-500 font-bold block mb-0.5">เบอร์โทรศัพท์</span>
                          <span className="font-mono font-extrabold text-stone-800">
                            {inspectingHold.phone || '-'}
                          </span>
                        </div>
                        {inspectingHold.phone && (
                          <button
                            type="button"
                            onClick={() => handleCopyPhone(inspectingHold.phone, inspectingHold.id)}
                            className="p-1 rounded hover:bg-stone-200 text-stone-600 transition-colors cursor-pointer"
                            title="คัดลอกเบอร์โทร"
                          >
                            {copiedPhoneId === inspectingHold.id ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="bg-[#FAF6EE] p-2.5 rounded-lg border border-[#8B4513]/10 text-xs">
                      <span className="text-[10px] text-stone-500 font-bold block mb-0.5">สินค้าที่ขาย</span>
                      <span className="font-bold text-stone-800">
                        {inspectingHold.product || 'ทั่วไป'}
                      </span>
                    </div>

                    {/* Price Breakdown Highlight */}
                    <div className="bg-amber-50/70 border border-amber-200 p-3 rounded-xl flex flex-col gap-1.5 text-xs">
                      <div className="flex justify-between text-stone-600 font-medium">
                        <span>ค่าเช่าล็อค</span>
                        <span>{parseNumber(inspectingHold.stall_price).toLocaleString('th-TH')} บาท</span>
                      </div>
                      {parseNumber(inspectingHold.elec_price) > 0 && (
                        <div className="flex justify-between text-stone-600 font-medium">
                          <span>ค่าไฟฟ้า ({inspectingHold.elec_unit || 0} หน่วย)</span>
                          <span>+{parseNumber(inspectingHold.elec_price).toLocaleString('th-TH')} บาท</span>
                        </div>
                      )}
                      <div className="border-t border-dashed border-amber-300 pt-1.5 flex justify-between items-center font-black">
                        <span className="text-[#4A3B32]">ยอดรวมที่ต้องชำระในสลิป</span>
                        <span className="text-xl text-[#8B4513]">
                          {parseNumber(inspectingHold.total_price).toLocaleString('th-TH')} บาท
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 3 Core Action Buttons: Approve / Chat / Release */}
                  <div className="flex flex-col gap-2 pt-2 border-t border-stone-100">
                    {/* 1. Approve Button */}
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleApprove(inspectingHold)}
                      className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold text-sm shadow-sm hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle className="w-4 h-4" />
                      <span>อนุมัติ (รับเงินแล้ว)</span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      {/* 2. Go to Chat Button (Copies Slip & Opens LINE) */}
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => handleCopySlipAndGoToChat(inspectingHold)}
                        className="py-2 px-3 bg-[#06C755] hover:bg-[#05b34c] text-white rounded-xl font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        title="ก๊อปปี้รูปสลิปแล้วเปิดแชท LINE เพื่อวางส่งและแจ้งลูกค้าทันที"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>ไปที่แชท (แจ้งสลิป)</span>
                      </button>

                      {/* 3. Release / Cancel Button */}
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => handleRelease(inspectingHold)}
                        className="py-2 px-3 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <X className="w-4 h-4" />
                        <span>ปล่อยล็อค / ยกเลิก</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* VIEW 2: List of all Pending Holds */
            <div className="flex flex-col gap-3">
              {mergedList.length === 0 ? (
                <div className="text-center py-12 px-4 bg-white rounded-2xl border border-stone-200/80 shadow-xs">
                  <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-3">
                    <CheckCircle className="w-6 h-6" />
                  </div>
                  <h3 className="font-extrabold text-stone-700 text-sm">ไม่มีรายการจองรอตรวจสอบ</h3>
                  <p className="text-xs text-stone-500 mt-1">
                    ขณะนี้ไม่มีรายการจองรอโอนเงินหรือรอตรวจสลิปสำหรับวันนี้ครับ
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {mergedList.map(hold => {
                    const timer = getCountdownDisplay(hold.deadline);
                    const hasSlip = Boolean(hold.slip_url);
                    const isFood = (hold.stall_name || '').startsWith('F') || (hold.product || '').includes('อาหาร');

                    return (
                      <div
                        key={hold.id}
                        className="bg-white rounded-xl border border-[#8B4513]/20 shadow-xs hover:shadow-md transition-shadow p-3.5 flex flex-col justify-between gap-3 text-left"
                      >
                        <div>
                          {/* Top Row: Stall Name & Countdown */}
                          <div className="flex items-start justify-between gap-2 border-b border-stone-100 pb-2 mb-2">
                            <div className="flex items-center gap-1.5">
                              <span className={`p-1 rounded-lg ${isFood ? 'bg-amber-100 text-amber-900' : 'bg-blue-100 text-blue-900'}`}>
                                {isFood ? <Utensils className="w-3.5 h-3.5" /> : <Store className="w-3.5 h-3.5" />}
                              </span>
                              <span className="font-black text-base text-[#4A3B32]">
                                ล็อค {cleanStallName(hold.stall_name)}
                              </span>
                            </div>

                            {/* Countdown Timer: stays at 00:00 when reaches 0 */}
                            <div className="flex items-center gap-1 font-mono text-xs font-bold px-2 py-0.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200">
                              <Clock className="w-3 h-3 text-amber-700" />
                              <span>{timer.text}</span>
                            </div>
                          </div>

                          {/* Customer & Product Details */}
                          <div className="space-y-1 text-xs">
                            <div className="flex justify-between items-center text-stone-700">
                              <span className="font-semibold text-stone-500">ผู้จอง:</span>
                              <span className="font-bold">{hold.customer_name || hold.booker_name || '-'}</span>
                            </div>

                            <div className="flex justify-between items-center text-stone-700">
                              <span className="font-semibold text-stone-500">เบอร์โทร:</span>
                              <div className="flex items-center gap-1 font-mono font-bold">
                                <span>{hold.phone || '-'}</span>
                                {hold.phone && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopyPhone(hold.phone, hold.id)}
                                    className="p-0.5 rounded hover:bg-stone-100 text-stone-500 cursor-pointer"
                                    title="คัดลอกเบอร์โทร"
                                  >
                                    {copiedPhoneId === hold.id ? <Check className="w-3 h-3 text-green-600" /> : <Copy className="w-3 h-3" />}
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="flex justify-between items-center text-stone-700">
                              <span className="font-semibold text-stone-500">สินค้า:</span>
                              <span className="font-medium text-stone-800 truncate max-w-[160px]">{hold.product || 'ทั่วไป'}</span>
                            </div>
                          </div>

                          {/* Price & Slip Status */}
                          <div className="mt-2.5 pt-2 border-t border-dashed border-stone-200 flex justify-between items-center">
                            <div>
                              <span className="text-[10px] text-stone-500 font-bold block">ยอดรวมที่ต้องชำระ</span>
                              <span className="text-base font-black text-[#8B4513]">
                                {parseNumber(hold.total_price).toLocaleString('th-TH')} บาท
                              </span>
                            </div>

                            <div>
                              {hasSlip ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                  <ImageIcon className="w-3 h-3" /> แนบสลิปแล้ว
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                  <Clock className="w-3 h-3" /> รอลูกค้าแนบสลิป
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Card Main Action Button: Opens Slip Review (Forces staff to view slip first) */}
                        <button
                          type="button"
                          onClick={() => setInspectingHold(hold)}
                          className="w-full mt-1 py-2 px-3 bg-[#8B4513] hover:bg-[#5D4037] text-white rounded-xl font-bold text-xs shadow-xs hover:shadow transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ImageIcon className="w-4 h-4 text-amber-200" />
                          <span>ตรวจสอบสลิปและดำเนินการ</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <footer className="bg-[#FAEBD7] border-t border-[#8B4513]/20 px-4 py-2.5 flex justify-between items-center text-xs text-stone-600 shrink-0">
          <span className="text-[11px] font-semibold">
            * เมื่อนับเวลาถึง 00:00 ระบบจะไม่ตัดสิทธิ์อัตโนมัติ เพื่อให้เจ้าหน้าที่ตรวจสอบความถูกต้องก่อน
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-lg font-bold cursor-pointer transition-colors"
          >
            ปิดหน้าต่าง
          </button>
        </footer>

      </div>
    </div>
  );
}
