'use client';

import React, { useState, useEffect, useMemo, useId } from 'react';
import CustomerDailyBookingOptions from './CustomerDailyBookingOptions';
import { cleanStallName, parseNumber } from '@/utils/numberHelper';
import { getBookingLineDateFormat } from '@/utils/thaiDateHelper';
import {
  Store, X, Utensils, Shirt, CheckCircle, AlertCircle, Clock3,
  Plus, Search
} from 'lucide-react';

const foodStyle = { backgroundColor: '#DCEDC8', borderColor: '#AED581', color: '#33691E' };
const generalStyle = { backgroundColor: '#B3E5FC', borderColor: '#81D4FA', color: '#01579B' };

export default function KioskStallDetailModal({
  showModal,
  setShowModal,
  selectedStall,
  selectedBooking,
  selectedDate,
  stalls = [],
  bookings = [],
  getStallStatus,
  onBookingSuccess
}) {
  const [selectedStallsList, setSelectedStallsList] = useState([]);
  const [showPicker, setShowPicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [bookingStep, setBookingStep] = useState('choice'); // 'choice' | 'form' | 'payment' | 'submitted'
  const pickerId = useId();

  // Zone of initial clicked stall
  const isInitialFood = Boolean(
    (selectedStall?.type || '').includes('อาหาร') || 
    (selectedStall?.name || '').startsWith('F')
  );

  // 1. ALL HOOKS CALLED AT TOP LEVEL BEFORE ANY CONDITIONAL RETURN

  // Pre-calculate vacant stalls on this date, strictly isolated to the same zone (1 bill cannot cross zones)
  const availableVacantStalls = useMemo(() => {
    if (!stalls || stalls.length === 0 || !selectedDate || !selectedStall) return [];
    
    const bookedStallsSet = new Set();
    (bookings || []).forEach(b => {
      if (b.status === 'ลา') return; // ล็อคลา = ว่าง ปล่อยเช่ารายวันได้
      const names = String(b.stall_name || '').split(',').map(s => cleanStallName(s));
      names.forEach(n => { if (n) bookedStallsSet.add(n); });
    });

    const dateObj = new Date(selectedDate);
    const day = dateObj.getDay();

    return stalls
      .filter(s => {
        // Exclude walkways, other utility types, or permanent monthly stall structures
        if (s.type === 'ทางเดิน' || s.type === 'อื่นๆ' || (s.type || '').includes('รายเดือน')) return false;
        const clean = cleanStallName(s.name);
        if (bookedStallsSet.has(clean)) return false;

        // Strict Zone Isolation: 1 bill cannot mix Food and General zones!
        const isStallFood = (s.type || '').includes('อาหาร') || (s.name || '').startsWith('F');
        if (isInitialFood && !isStallFood) return false;
        if (!isInitialFood && isStallFood) return false;

        return true;
      })
      .map(s => {
        let p = s.price_wed || 300;
        if (day === 6) p = s.price_sat || 300;
        if (day === 0) p = s.price_sun || 300;
        if (day === 5) p = s.price_fri !== undefined && s.price_fri !== null ? s.price_fri : 0;
        return { stall: s, price: p };
      });
  }, [stalls, bookings, selectedDate, selectedStall, isInitialFood]);

  // Reset selected stalls list when selectedStall or date changes
  useEffect(() => {
    if (selectedStall) {
      const initialStatus = typeof getStallStatus === 'function' 
        ? getStallStatus(selectedStall, selectedBooking) 
        : { isVacant: !selectedBooking, price: selectedStall.price_sat || 300 };
      
      setSelectedStallsList([{
        stall: selectedStall,
        price: initialStatus.price || 300
      }]);
      setShowPicker(false);
      setSearchQuery('');
      setBookingStep('choice');
    }
  }, [selectedStall, selectedBooking, selectedDate]);

  // 2. CONDITIONAL RETURN (Safe now because all hooks are registered unconditionally above)
  if (!showModal || !selectedStall) return null;

  const statusInfo = typeof getStallStatus === 'function' 
    ? getStallStatus(selectedStall, selectedBooking) 
    : { isVacant: !selectedBooking, price: selectedStall.price_sat || 300, product: selectedBooking?.product || '' };

  const formattedDateStr = typeof getBookingLineDateFormat === 'function' ? getBookingLineDateFormat(selectedDate) : selectedDate;

  // Single stall non-vacant states
  const isMonthly = !statusInfo.isVacant && (
    selectedBooking?.type === 'รายเดือน' || 
    (selectedStall?.type || '').includes('รายเดือน') ||
    (statusInfo.label && statusInfo.label.includes('รายเดือน'))
  );
  const isUnpaid = !statusInfo.isVacant && !isMonthly && (
    selectedBooking?.status === 'ค้างชำระ' || 
    (statusInfo.label && statusInfo.label.includes('ค้างชำระ'))
  );
  const isOccupied = !statusInfo.isVacant && !isMonthly && !isUnpaid;

  // Zone title strictly matches the clicked stall zone
  const zoneTitle = isInitialFood ? 'โซนอาหาร' : 'โซนทั่วไป';

  // Dynamic theme matching stall types / status on the map grid
  let themeStyles = {
    modalBorder: 'border-[#81D4FA]',
    headerBg: 'bg-[#B3E5FC]',
    headerBorder: 'border-[#81D4FA]',
    headerText: 'text-[#01579B]',
    iconColor: 'text-[#01579B]'
  };

  if (isMonthly) {
    // Purple theme for Monthly stalls
    themeStyles = {
      modalBorder: 'border-[#BA68C8]',
      headerBg: 'bg-[#E1BEE7]',
      headerBorder: 'border-[#BA68C8]',
      headerText: 'text-[#4A148C]',
      iconColor: 'text-[#4A148C]'
    };
  } else if (isOccupied) {
    // Red theme for Occupied / Paid stalls
    themeStyles = {
      modalBorder: 'border-[#E57373]',
      headerBg: 'bg-[#FFCDD2]',
      headerBorder: 'border-[#E57373]',
      headerText: 'text-[#B71C1C]',
      iconColor: 'text-[#B71C1C]'
    };
  } else if (isUnpaid) {
    // Orange theme for Hold / Waiting for payment
    themeStyles = {
      modalBorder: 'border-[#FFB74D]',
      headerBg: 'bg-[#FFE0B2]',
      headerBorder: 'border-[#FFB74D]',
      headerText: 'text-[#E65100]',
      iconColor: 'text-[#E65100]'
    };
  } else if (isInitialFood) {
    // Green theme for Food stalls
    themeStyles = {
      modalBorder: 'border-[#AED581]',
      headerBg: 'bg-[#DCEDC8]',
      headerBorder: 'border-[#AED581]',
      headerText: 'text-[#33691E]',
      iconColor: 'text-[#33691E]'
    };
  }

  // Filter vacant stalls by search input & exclude already selected stalls
  const selectedStallNames = new Set(selectedStallsList.map(item => cleanStallName(item.stall.name)));
  const filteredAvailableStalls = availableVacantStalls.filter(item => {
    const clean = cleanStallName(item.stall.name);
    if (selectedStallNames.has(clean)) return false;
    if (!searchQuery.trim()) return true;
    return clean.toLowerCase().includes(searchQuery.trim().toLowerCase());
  });

  const handleAddStall = (stallToAdd, stallPrice) => {
    setSelectedStallsList(prev => [...prev, { stall: stallToAdd, price: stallPrice }]);
    setSearchQuery('');
    setShowPicker(false);
  };

  const handleRemoveStall = (stallNameToRemove) => {
    if (selectedStallsList.length <= 1) return;
    setSelectedStallsList(prev => prev.filter(item => cleanStallName(item.stall.name) !== cleanStallName(stallNameToRemove)));
  };

  const totalRent = selectedStallsList.reduce((sum, item) => sum + Math.max(0, parseNumber(item.price)), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto animate-fade-in">
      <div className={`bg-[#FFFDF9] rounded-2xl shadow-2xl w-full max-w-md border-2 ${themeStyles.modalBorder} overflow-hidden animate-pop-in max-h-[90dvh] flex flex-col`}>
        
        {/* Dynamic Modal Header: บอกโซน และเอาวันที่ไปไว้ต่อท้าย */}
        <header className={`${themeStyles.headerBg} border-b-2 ${themeStyles.headerBorder} ${themeStyles.headerText} px-4 py-3 flex justify-between items-center shrink-0`}>
          <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
            <Store className={`w-5 h-5 shrink-0 ${themeStyles.iconColor}`} />
            <h2 className="font-extrabold text-sm sm:text-base flex items-center flex-wrap gap-x-2 gap-y-0.5 truncate">
              <span>{isMonthly ? `${zoneTitle} (รายเดือน)` : zoneTitle}</span>
              <span className="font-bold text-xs sm:text-sm border-l border-current/30 pl-2">
                {formattedDateStr}
              </span>
            </h2>
          </div>
          <button 
            type="button"
            aria-label="ปิดข้อมูลล็อค"
            onClick={() => setShowModal(false)} 
            className="p-1 rounded-full text-stone-600 hover:text-stone-900 hover:bg-black/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Modal Body */}
        <div className="p-4 gap-3 flex flex-col text-center overflow-y-auto min-h-0">

          {statusInfo.isVacant ? (
            <>
              {/* Selected Stalls Badge Row + ปุ่มเพิ่มล็อค */}
              <div className="flex items-start justify-between gap-2 text-left bg-stone-50/80 p-2.5 rounded-xl border border-stone-200">
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-bold text-gray-500 block mb-1.5">
                    ล็อคที่เลือก ({selectedStallsList.length} ล็อค):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedStallsList.map(item => {
                      const isItemFood = (item.stall.type || '').includes('อาหาร') || (item.stall.name || '').startsWith('F');
                      const pillStyle = isItemFood ? foodStyle : generalStyle;
                      return (
                        <span
                          key={item.stall.name}
                          style={pillStyle}
                          className="border rounded-lg inline-flex items-center gap-1 font-black text-sm px-2.5 py-1 shadow-xs"
                        >
                          {isItemFood ? <Utensils className="w-3.5 h-3.5 shrink-0" /> : <Shirt className="w-3.5 h-3.5 shrink-0" />}
                          <span>{cleanStallName(item.stall.name)}</span>
                          {selectedStallsList.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveStall(item.stall.name)}
                              aria-label={`ลบล็อค ${cleanStallName(item.stall.name)}`}
                              className="ml-1 p-0.5 hover:bg-black/10 rounded-full cursor-pointer text-current"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* ปุ่มเพิ่มล็อค */}
                <button
                  type="button"
                  onClick={() => { setShowPicker(!showPicker); setSearchQuery(''); }}
                  aria-expanded={showPicker}
                  aria-controls={pickerId}
                  className="shrink-0 flex items-center gap-1 rounded-lg border border-[#8B4513]/30 bg-[#FAEBD7] hover:bg-amber-100 text-[#8B4513] px-3 py-2 font-bold text-xs cursor-pointer shadow-xs transition-colors self-start mt-0.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>เพิ่มล็อค</span>
                </button>
              </div>

              {/* ดรอปดาวน์เซิจ เป็นตัวกรองล็อคว่าง (เฉพาะในโซนเดียวกัน) */}
              {showPicker && (
                <section id={pickerId} aria-label={`เลือกล็อคว่างเพิ่มใน${zoneTitle}`} className="rounded-xl border border-[#8B4513]/30 bg-white shadow-md overflow-hidden text-left animate-fade-in">
                  <div className="p-2 border-b border-stone-200 flex items-center gap-2 bg-[#FFFDF9]">
                    <Search className="w-4 h-4 text-[#8B4513] shrink-0" />
                    <input
                      autoFocus
                      aria-label="ค้นหาเลขล็อคว่าง"
                      placeholder={`ค้นหาเลขล็อคใน${zoneTitle} เช่น ${isInitialFood ? 'F1, 74/8' : 'L1, 23/1'}`}
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Escape') setShowPicker(false); }}
                      className="min-w-0 flex-1 py-1 text-sm text-[#4A3B32] outline-none bg-transparent"
                    />
                    <button
                      type="button"
                      aria-label="ปิดตัวเลือกล็อค"
                      onClick={() => setShowPicker(false)}
                      className="p-1 text-gray-500 hover:text-stone-800 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="px-3 py-1.5 text-[11px] text-amber-900 bg-amber-50/70 border-b border-amber-100 font-medium">
                    เฉพาะล็อคว่างใน{zoneTitle} วันที่ {formattedDateStr} · แตะเพื่อเพิ่ม
                  </p>
                  <div className="min-h-[120px] max-h-56 overflow-y-auto overscroll-contain divide-y divide-gray-100 custom-scrollbar">
                    {filteredAvailableStalls.length > 0 ? (
                      filteredAvailableStalls.map(item => {
                        const isFoodStall = (item.stall.type || '').includes('อาหาร') || (item.stall.name || '').startsWith('F');
                        return (
                          <button
                            key={item.stall.name}
                            type="button"
                            onClick={() => handleAddStall(item.stall, item.price)}
                            className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-amber-50 cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                style={isFoodStall ? foodStyle : generalStyle}
                                className="border rounded-md px-2 py-0.5 font-bold text-xs shadow-2xs"
                              >
                                {cleanStallName(item.stall.name)}
                              </span>
                              <span className="text-[11px] text-gray-500 font-medium">
                                โซน{item.stall.type || (isFoodStall ? 'อาหาร' : 'ทั่วไป')}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-[#5D4037]">
                                {item.price.toLocaleString('th-TH')} บาท
                              </span>
                              <Plus className="w-4 h-4 text-[#8B4513]" />
                            </div>
                          </button>
                        );
                      })
                    ) : (
                      <p className="p-3 text-xs text-gray-500 text-center">
                        {searchQuery.trim() ? `ไม่พบล็อคว่างใน${zoneTitle}ที่ตรงกับการค้นหา` : `ไม่มีล็อคว่างเพิ่มเติมใน${zoneTitle}สำหรับวันนี้`}
                      </p>
                    )}
                  </div>
                </section>
              )}

              {/* Status & Price Bar (แสดงเฉพาะขั้นตอนเลือกวิธีจอง; ซ่อนเมื่อกดกรอกจองเองเพื่อประหยัดพื้นที่และไม่สับสนกับสรุปยอดรวมด้านล่าง) */}
              {bookingStep === 'choice' && (
                <div 
                  style={isInitialFood ? foodStyle : generalStyle}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border shadow-xs animate-fade-in"
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold">
                    <CheckCircle className="w-4 h-4 shrink-0" />
                    ว่างพร้อมจอง ({selectedStallsList.length} ล็อค)
                  </span>
                  <span className="text-xl font-black">
                    {totalRent.toLocaleString('th-TH')}
                    <span className="ml-1 text-[11px] font-normal">บาท/วัน</span>
                  </span>
                </div>
              )}

              {/* 4-Step Direct Booking / LINE Booking Options */}
              <CustomerDailyBookingOptions 
                key={`${selectedDate}:${selectedStall?.name || ''}`} 
                selectedStall={selectedStallsList[0]?.stall || selectedStall} 
                selectedDate={selectedDate} 
                price={totalRent}
                bookingItems={selectedStallsList.map(item => ({ name: item.stall.name, price: item.price }))}
                onHoldSuccess={onBookingSuccess}
                onStepChange={setBookingStep}
                onClose={() => setShowModal(false)}
              />
            </>
          ) : isMonthly ? (
            /* Monthly Purple Stall Card */
            <div className="flex flex-col items-center gap-2 p-4 bg-purple-50/90 border-2 border-dashed border-[#BA68C8] rounded-xl text-center">
              <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center text-purple-700 shadow-xs">
                <Store className="w-5 h-5" />
              </div>
              <span className="text-xs text-purple-900 font-extrabold">สถานะ: ล็อคไม่ว่าง (สัญญารายเดือน)</span>
              <p className="text-xs text-purple-950 font-medium leading-relaxed">
                ล็อค {cleanStallName(selectedStall.name)} เป็นล็อคสัญญาเช่ารายเดือน มีผู้ค้าประจำจองแล้วครับ
              </p>
              {statusInfo.product && (
                <div className="mt-1 border-t border-dashed border-purple-200 pt-2 w-full text-center">
                  <span className="text-[10px] text-gray-500 font-bold uppercase block mb-0.5">ประเภทสินค้า</span>
                  <span className="text-xs font-extrabold text-purple-900 bg-white px-3 py-1 rounded-lg border border-purple-200 inline-block">
                    {statusInfo.product}
                  </span>
                </div>
              )}
            </div>
          ) : isUnpaid ? (
            /* Orange Waiting for Payment / Hold Card */
            <div className="flex flex-col items-center gap-2 p-4 bg-orange-50/90 border-2 border-dashed border-[#FFB74D] rounded-xl text-center">
              <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center text-orange-600 shadow-xs">
                <Clock3 className="w-5 h-5 animate-pulse" />
              </div>
              <span className="text-xs text-orange-900 font-extrabold">สถานะ: ล็อคไม่ว่าง · กำลังรอโอนเงิน</span>
              <p className="text-xs text-orange-950 font-medium leading-relaxed">
                ล็อค {cleanStallName(selectedStall.name)} มีผู้ทำรายการจองและกำลังอยู่ในช่วงเวลา 15 นาทีเพื่อโอนเงิน
              </p>
              <span className="text-[11px] text-gray-600 bg-white/90 px-3 py-1 rounded-md border border-orange-200">
                (หากผู้จองไม่ชำระเงินตามเวลา ระบบจะปลดล็อคให้ว่างใหม่อัตโนมัติ หรือท่านสามารถเลือกล็อคอื่นที่ว่างได้ทันทีครับ)
              </span>
              {statusInfo.product && (
                <div className="mt-1 border-t border-dashed border-orange-200 pt-2 w-full text-center">
                  <span className="text-[10px] text-gray-500 font-bold uppercase block mb-0.5">ประเภทสินค้า</span>
                  <span className="text-xs font-extrabold text-gray-800 bg-white px-3 py-1 rounded-lg border border-orange-200 inline-block">
                    {statusInfo.product}
                  </span>
                </div>
              )}
            </div>
          ) : (
            /* Red Daily Paid / Occupied Card */
            <div className="flex flex-col items-center gap-2 p-4 bg-red-50/80 border-2 border-dashed border-[#E57373] rounded-xl text-center">
              <div className="w-9 h-9 rounded-full bg-red-100 flex items-center justify-center text-red-700">
                <AlertCircle className="w-5 h-5" />
              </div>
              <span className="text-xs text-red-800 font-extrabold">สถานะ: ล็อคไม่ว่าง (มีผู้จองแล้ว)</span>
              
              {statusInfo.product && (
                <div className="mt-1 border-t border-dashed border-red-200 pt-2 w-full text-center">
                  <span className="text-[10px] text-gray-500 font-bold uppercase block mb-0.5">ประเภทสินค้า</span>
                  <span className="text-xs font-extrabold text-gray-800 bg-white px-3 py-1 rounded-lg border border-red-100 inline-block">
                    {statusInfo.product}
                  </span>
                </div>
              )}
            </div>
          )}

        </div>

      </div>
    </div>
  );
}
