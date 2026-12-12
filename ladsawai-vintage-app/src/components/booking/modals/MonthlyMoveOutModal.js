'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMonthlyBooking } from '@/context/MonthlyBookingContext';
import { calculateMoveOutProrata, getMonthRangeForMonthlyItem, formatThaiDateShort } from '@/services/monthly/monthlyMoveOutHelper';
import { DoorOpen, Calendar, AlertTriangle, CheckCircle2, X, Loader2, CalendarX, RotateCcw } from 'lucide-react';

export default function MonthlyMoveOutModal() {
  const {
    showMoveOutModal,
    setShowMoveOutModal,
    moveOutTargetItem,
    handleConfirmMoveOut,
    handleToggleNonRenewal,
    handleOpenNewMonthlyFromExisting,
    stalls,
    cleanStallName,
    loadingMonthly
  } = useMonthlyBooking();

  const monthRange = useMemo(() => getMonthRangeForMonthlyItem(moveOutTargetItem), [moveOutTargetItem]);

  const [mode, setMode] = useState('mid_month'); // 'end_of_month' | 'mid_month'
  const [moveOutDate, setMoveOutDate] = useState('');
  const [moveOutNote, setMoveOutNote] = useState('');
  const [checkedItems, setCheckedItems] = useState({
    wed: true,
    fri: true,
    sat: true,
    sun: true,
    elec: true,
    storage: true
  });

  const isMovedOut = Boolean(
    moveOutTargetItem?.move_out_date ||
    (moveOutTargetItem?.note || '').includes('[MOVE_OUT:')
  );
  const isNonRenewalOnly = !isMovedOut && moveOutTargetItem?.renewal_status === 'ไม่ต่อสัญญา';

  useEffect(() => {
    if (showMoveOutModal && moveOutTargetItem && monthRange) {
      if (isMovedOut) {
        setMode('mid_month');
        const mDate = moveOutTargetItem.move_out_date
          ? String(moveOutTargetItem.move_out_date).split('T')[0]
          : ((moveOutTargetItem.note || '').match(/\[MOVE_OUT:(\d{4}-\d{2}-\d{2})\]/)?.[1] || monthRange.firstDayStr);
        setMoveOutDate(mDate);
      } else if (isNonRenewalOnly) {
        setMode('end_of_month');
      } else {
        setMode('mid_month');
        const nowStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
        if (nowStr >= monthRange.firstDayStr && nowStr <= monthRange.lastDayStr) {
          setMoveOutDate(nowStr);
        } else {
          setMoveOutDate(monthRange.firstDayStr);
        }
      }
      setMoveOutNote('');
    }
  }, [showMoveOutModal, moveOutTargetItem, monthRange, isMovedOut, isNonRenewalOnly]);

  const prorata = useMemo(() => {
    if (!moveOutTargetItem || !moveOutDate) return null;
    return calculateMoveOutProrata(moveOutTargetItem, stalls, moveOutDate);
  }, [moveOutTargetItem, stalls, moveOutDate]);

  const settledSummary = useMemo(() => {
    if (!prorata) return null;
    let rentSum = 0;
    let selectedDaysCount = 0;
    if (prorata.dayCards && prorata.dayCards.length > 0) {
      prorata.dayCards.forEach(c => {
        if (checkedItems[c.key]) {
          rentSum += c.amount;
          selectedDaysCount += c.count;
        }
      });
    } else {
      rentSum = prorata.proRataRent;
      selectedDaysCount = prorata.activeDaysCount;
    }

    const elecSum = checkedItems.elec ? prorata.elecPrice : 0;
    const storageSum = checkedItems.storage ? prorata.storageFee : 0;
    const newTotal = Math.max(0, rentSum + elecSum + storageSum - prorata.discount);
    const balanceDiff = newTotal - prorata.paidAmount;

    return {
      rentSum,
      selectedDaysCount,
      elecSum,
      storageSum,
      newTotal,
      balanceDiff
    };
  }, [prorata, checkedItems]);

  if (!showMoveOutModal || !moveOutTargetItem) return null;

  const displayStalls = cleanStallName(moveOutTargetItem.stalls) || '-';

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 animate-fade-in">
      <div className="bg-[#FFFDF9] rounded-2xl shadow-2xl w-full max-w-md border-2 border-[#8B4513] overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="bg-[#5D4037] text-white px-4 py-3 flex justify-between items-center border-b-2 border-[#8B4513] shrink-0">
          <div className="flex items-center gap-2">
            <CalendarX className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-extrabold text-sm">แจ้งไม่ต่อสัญญา / ย้ายออก</h3>
              <p className="text-[11px] text-amber-200 font-bold">
                ล็อค {displayStalls} · {moveOutTargetItem.booker_name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowMoveOutModal(false)}
            className="p-1 rounded-full hover:bg-white/15 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (mode === 'end_of_month') {
              setShowMoveOutModal(false);
              if (moveOutTargetItem.renewal_status !== 'ไม่ต่อสัญญา') {
                await handleToggleNonRenewal(moveOutTargetItem);
              }
              return;
            }
            if (!moveOutDate) return;
            handleConfirmMoveOut({
              item: moveOutTargetItem,
              moveOutDate,
              moveOutNote,
              newTotalPrice: settledSummary?.newTotal,
              newElecPrice: settledSummary?.elecSum,
              newStorageFee: settledSummary?.storageSum
            });
          }}
          className="p-4 overflow-y-auto space-y-3.5 text-xs text-gray-800"
        >
          {/* Mode Selector */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isMovedOut}
              onClick={() => setMode('end_of_month')}
              className={`p-2.5 rounded-xl border-2 text-left transition-all ${
                isMovedOut
                  ? 'border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed opacity-60'
                  : mode === 'end_of_month'
                    ? 'border-red-600 bg-red-50 text-red-900 shadow-xs cursor-pointer'
                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50 cursor-pointer'
              }`}
            >
              <div className="font-extrabold text-xs flex items-center gap-1">
                <CalendarX className="w-3.5 h-3.5" /> ไม่ต่อสัญญาเดือนหน้า
              </div>
              <div className="text-[10px] mt-0.5 opacity-85">
                {isMovedOut ? 'ต้องยกเลิกสถานะย้ายออกก่อน' : 'ยังขายครบถึงสิ้นเดือนนี้ปกติ'}
              </div>
            </button>
            <button
              type="button"
              disabled={isNonRenewalOnly}
              onClick={() => setMode('mid_month')}
              className={`p-2.5 rounded-xl border-2 text-left transition-all ${
                isNonRenewalOnly
                  ? 'border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed opacity-60'
                  : mode === 'mid_month'
                    ? 'border-[#8B4513] bg-amber-50 text-[#5D4037] shadow-xs cursor-pointer'
                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50 cursor-pointer'
              }`}
            >
              <div className="font-extrabold text-xs flex items-center gap-1">
                <DoorOpen className="w-3.5 h-3.5" /> ย้ายออกกลางเดือน
              </div>
              <div className="text-[10px] mt-0.5 opacity-85">
                {isNonRenewalOnly ? 'ต้องยกเลิกสถานะไม่ต่อสัญญาก่อน' : 'ระบุวันออก & เคลียร์ผังขายต่อ'}
              </div>
            </button>
          </div>

          {mode === 'end_of_month' ? (
            <div className="bg-red-50/70 border border-red-200 rounded-xl p-3.5 space-y-2 text-red-950">
              <div className="font-extrabold text-xs">
                ตั้งค่า "ไม่ต่อสัญญา" สำหรับรอบเดือนถัดไป
              </div>
              <p className="text-[11px] leading-relaxed">
                • ผังสีม่วงในเดือนปัจจุบันจะยังคงอยู่ครบจนถึงสิ้นเดือน<br />
                • ระบบจะไม่นำลูกค้ารายนี้เข้าสู่รอบต่อสัญญาแบบกลุ่มในเดือนถัดไป
              </p>
              {moveOutTargetItem.renewal_status === 'ไม่ต่อสัญญา' && (
                <button
                  type="button"
                  onClick={async () => {
                    setShowMoveOutModal(false);
                    await handleToggleNonRenewal(moveOutTargetItem);
                  }}
                  className="w-full mt-2 py-2 bg-white border border-red-300 hover:bg-red-100 text-red-700 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>ยกเลิกสถานะไม่ต่อสัญญา (กลับมาต่อสัญญาปกติ)</span>
                </button>
              )}
            </div>
          ) : (
            <>
          {/* Pick last selling date */}
          <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3 space-y-2">
            <label className="font-extrabold text-[#5D4037] flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-amber-700" />
              ระบุวันสุดท้ายที่ลงขาย (หลังวันนี้จะเคลียร์ผังเป็นว่างทันที)
            </label>
            <input
              type="date"
              required
              disabled={isMovedOut}
              min={monthRange?.firstDayStr}
              max={monthRange?.lastDayStr}
              value={moveOutDate}
              onChange={(e) => setMoveOutDate(e.target.value)}
              className="w-full p-2.5 border border-[#8B4513]/40 rounded-lg bg-white font-bold text-sm text-[#4A3B32] focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:bg-gray-100 disabled:text-gray-500 disabled:cursor-not-allowed"
            />
            <p className="text-[11px] text-amber-900/90 leading-relaxed">
              • ระบบจะลบผังรายวัน (สีม่วง) ตั้งแต่วันถัดจาก <strong>{formatThaiDateShort(moveOutDate)}</strong> จนถึงสิ้นเดือน<br />
              • ล็อค <strong>{displayStalls}</strong> จะกลับมาให้จองรายเดือนใหม่ได้ทันทีหลังวันดังกล่าว
            </p>
          </div>

          {/* Pro-rata Settlement Summary (Card Style with Checkboxes) */}
          {prorata && settledSummary && (
            <div className="bg-[#FFFDF9] border border-[#D7CCC8] rounded-xl p-3.5 space-y-2.5 shadow-2xs">
              <div className="font-extrabold text-[#4A3B32] border-b border-dashed border-[#8B4513]/40 pb-1.5 flex justify-between items-center">
                <span>สรุปรายละเอียดราคา (ถึง {formatThaiDateShort(moveOutDate)})</span>
                <span className="text-[10px] text-gray-500 font-semibold">ติ๊กเลือกยอดที่คิดเงิน</span>
              </div>

              {/* Day Cards */}
              <div className="space-y-2">
                {prorata.dayCards && prorata.dayCards.map(card => (
                  <label
                    key={card.key}
                    className={`flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                      checkedItems[card.key]
                        ? 'bg-purple-50/60 border-purple-200 text-purple-950'
                        : 'bg-gray-50 border-gray-200 text-gray-400 opacity-70'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        disabled={isMovedOut}
                        checked={Boolean(checkedItems[card.key])}
                        onChange={(e) => setCheckedItems(prev => ({ ...prev, [card.key]: e.target.checked }))}
                        className="w-4 h-4 mt-0.5 accent-purple-700 rounded cursor-pointer shrink-0 disabled:cursor-not-allowed"
                      />
                      <div>
                        <div className="font-extrabold text-xs flex items-center gap-1.5">
                          <span>{card.label}:</span>
                          <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">
                            ล็อค {card.stallsText}
                          </span>
                        </div>
                        <div className="text-[11px] text-gray-600 mt-0.5">
                          {card.count} วัน x {card.pricePerDay.toLocaleString()}.-
                        </div>
                      </div>
                    </div>
                    <span className="font-black text-sm text-purple-950">
                      {card.amount.toLocaleString()}.-
                    </span>
                  </label>
                ))}

                {/* Electricity Card */}
                {prorata.elecPrice > 0 && (
                  <label
                    className={`flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                      checkedItems.elec
                        ? 'bg-amber-50/80 border-amber-300 text-amber-950'
                        : 'bg-gray-50 border-gray-200 text-gray-400 opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        disabled={isMovedOut}
                        checked={Boolean(checkedItems.elec)}
                        onChange={(e) => setCheckedItems(prev => ({ ...prev, elec: e.target.checked }))}
                        className="w-4 h-4 accent-amber-700 rounded cursor-pointer shrink-0 disabled:cursor-not-allowed"
                      />
                      <span className="font-bold text-xs">
                        ⚡ ค่าไฟ: {prorata.activeDaysCount} วัน {prorata.elecUnit > 0 ? `x (${prorata.elecUnit} หน่วย x 10บ.)` : '(เฉลี่ยตามวันขาย)'}
                      </span>
                    </div>
                    <span className="font-black text-sm text-amber-900">
                      {prorata.elecPrice.toLocaleString()}.-
                    </span>
                  </label>
                )}

                {/* Storage Card */}
                {prorata.storageFee > 0 && (
                  <label
                    className={`flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                      checkedItems.storage
                        ? 'bg-blue-50/70 border-blue-200 text-blue-950'
                        : 'bg-gray-50 border-gray-200 text-gray-400 opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        disabled={isMovedOut}
                        checked={Boolean(checkedItems.storage)}
                        onChange={(e) => setCheckedItems(prev => ({ ...prev, storage: e.target.checked }))}
                        className="w-4 h-4 accent-blue-700 rounded cursor-pointer shrink-0 disabled:cursor-not-allowed"
                      />
                      <span className="font-bold text-xs">📦 ค่าบริการฝากของประจำเดือน</span>
                    </div>
                    <span className="font-black text-sm text-blue-900">
                      {prorata.storageFee.toLocaleString()}.-
                    </span>
                  </label>
                )}
              </div>

              <div className="border-t border-dashed border-[#8B4513]/30 pt-2 space-y-1">
                <div className="flex justify-between text-xs font-bold text-gray-700">
                  <span>จำนวนวันลงขายรวม:</span>
                  <span>{settledSummary.selectedDaysCount} นัด (ครั้ง)</span>
                </div>
                {prorata.discount > 0 && (
                  <div className="flex justify-between text-xs font-bold text-emerald-700">
                    <span>หักส่วนลดเดิม:</span>
                    <span>-{prorata.discount.toLocaleString()} บาท</span>
                  </div>
                )}
                <div className="flex justify-between items-center border-t border-dashed border-[#8B4513]/30 pt-1.5">
                  <span className="font-extrabold text-sm text-[#4A3B32]">ยอดรวมที่ต้องชำระใหม่</span>
                  <span className="font-black text-lg text-[#8B4513]">{settledSummary.newTotal.toLocaleString()} บาท</span>
                </div>
                <div className="flex justify-between text-xs font-bold text-emerald-700">
                  <span>ชำระแล้วในระบบ:</span>
                  <span>{prorata.paidAmount.toLocaleString()} บาท</span>
                </div>
              </div>

              <div className={`p-2.5 rounded-lg border font-extrabold flex justify-between items-center ${
                settledSummary.balanceDiff > 0
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : settledSummary.balanceDiff < 0
                    ? 'bg-blue-50 border-blue-200 text-blue-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}>
                <span className="flex items-center gap-1.5">
                  {settledSummary.balanceDiff === 0 ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  {settledSummary.balanceDiff > 0
                    ? 'ยอดค้างชำระคงเหลือ:'
                    : settledSummary.balanceDiff < 0
                      ? 'ชำระเกินไว้ (กรณีคืน/ปรับยอด):'
                      : 'ชำระครบพอดี:'}
                </span>
                <span className="text-sm">{Math.abs(settledSummary.balanceDiff).toLocaleString()} บาท</span>
              </div>
            </div>
          )}

          {/* Note */}
          <div className="space-y-1">
            <label className="font-bold text-gray-700">หมายเหตุเพิ่มเติม (แสดงใต้ประวัติการชำระและในบิล)</label>
            <input
              type="text"
              disabled={isMovedOut}
              value={moveOutNote}
              onChange={(e) => setMoveOutNote(e.target.value)}
              placeholder="เช่น ย้ายออกกลางเดือน ปิดจบยอดเรียบร้อย"
              className="w-full p-2.5 border border-gray-300 rounded-lg bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:bg-gray-100 disabled:text-gray-500 disabled:cursor-not-allowed"
            />
          </div>

          {isMovedOut && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  const baseDateStr = moveOutDate || String(moveOutTargetItem.move_out_date || '').split('T')[0];
                  let nextDayStr = baseDateStr;
                  if (baseDateStr) {
                    const d = new Date(`${baseDateStr}T00:00:00`);
                    d.setDate(d.getDate() + 1);
                    const y = d.getFullYear();
                    const m = String(d.getMonth() + 1).padStart(2, '0');
                    const day = String(d.getDate()).padStart(2, '0');
                    nextDayStr = `${y}-${m}-${day}`;
                  }
                  const origStorageMatch = String(moveOutTargetItem.note || '').match(/\[ORIG_STORAGE:(\d+(?:\.\d+)?)\]/);
                  const origStorageFromNote = origStorageMatch ? (parseFloat(origStorageMatch[1]) || 0) : 0;
                  const carryStorage = origStorageFromNote > 0
                    ? origStorageFromNote
                    : (!checkedItems.storage ? (prorata?.storageFee || parseFloat(moveOutTargetItem.storage_fee) || 0) : 0);
                  setShowMoveOutModal(false);
                  handleOpenNewMonthlyFromExisting(moveOutTargetItem, nextDayStr, carryStorage);
                }}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-extrabold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <span>➕ จองล็อคใหม่ให้ลูกค้ารายนี้ต่อ (Auto-fill ข้อมูลเดิม)</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowMoveOutModal(false);
                  await handleToggleNonRenewal(moveOutTargetItem);
                }}
                className="w-full py-2 bg-white border border-red-300 hover:bg-red-50 text-red-700 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ยกเลิกสถานะย้ายออก (กลับมาขายปกติ)</span>
              </button>
            </div>
          )}
          </>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowMoveOutModal(false)}
              className="flex-1 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-xl font-bold cursor-pointer"
            >
              {isMovedOut ? 'ปิดหน้าต่าง' : 'ยกเลิก'}
            </button>
            {!(mode === 'mid_month' && isMovedOut) && (
              <button
                type="submit"
                disabled={loadingMonthly || (mode === 'mid_month' && !moveOutDate)}
                className={`flex-1 py-2.5 text-white rounded-xl font-black shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  mode === 'end_of_month' ? 'bg-red-600 hover:bg-red-700' : 'bg-[#8B4513] hover:bg-[#5D4037]'
                }`}
              >
                {loadingMonthly ? <Loader2 className="w-4 h-4 animate-spin" /> : mode === 'end_of_month' ? <CalendarX className="w-4 h-4" /> : <DoorOpen className="w-4 h-4" />}
                <span>{mode === 'end_of_month' ? 'ยืนยันไม่ต่อสัญญา' : 'ยืนยันแจ้งย้ายออก'}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
