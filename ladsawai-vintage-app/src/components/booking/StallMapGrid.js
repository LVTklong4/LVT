'use client';

import React, { useMemo, useRef } from 'react';
import { useBooking } from '@/context/BookingContext';
import { Loader2, ClipboardList } from 'lucide-react';

export default function StallMapGrid({ hideLegend = false, selectedStallNames = [], onSelectStall }) {
  const {
    stalls,
    bookings,
    monthlyList,
    loading,
    selectedDate,
    highlightedStall,
    handleStallClick,
    formatBookingMonth,
    getBookingMonthStr,
    fetchBookingsAndStorage,
    standbyList,
    setShowStandbyModal,
    adminUser
  } = useBooking();

  const maxCol = 20;
  const maxRow = 26;

  // Drag to pan refs for smooth PC mouse navigation
  const containerRef = useRef(null);
  const isDraggingRef = useRef(false);
  const startPosRef = useRef({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });
  const hasDraggedRef = useRef(false);

  const handleMouseDown = (e) => {
    if (e.button !== 0) return; // Only drag with left mouse button
    const container = containerRef.current;
    if (!container) return;

    isDraggingRef.current = true;
    hasDraggedRef.current = false;
    startPosRef.current = {
      x: e.pageX,
      y: e.pageY,
      scrollLeft: container.scrollLeft,
      scrollTop: container.scrollTop
    };
  };

  const handleMouseMove = (e) => {
    if (!isDraggingRef.current) return;
    const container = containerRef.current;
    if (!container) return;

    const dx = e.pageX - startPosRef.current.x;
    const dy = e.pageY - startPosRef.current.y;

    if (Math.hypot(dx, dy) > 5) {
      hasDraggedRef.current = true;
    }

    container.scrollLeft = startPosRef.current.scrollLeft - dx;
    container.scrollTop = startPosRef.current.scrollTop - dy;
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
    setTimeout(() => {
      hasDraggedRef.current = false;
    }, 60);
  };

  const handleSafeStallClick = (stall) => {
    if (hasDraggedRef.current) return;
    if (onSelectStall?.(stall)) return;
    handleStallClick(stall);
  };

  // 1. Pre-index stalls by row-col coordinates -> O(1) lookup
  const stallPosMap = useMemo(() => {
    const map = new Map();
    if (!stalls) return map;
    for (let i = 0; i < stalls.length; i++) {
      const s = stalls[i];
      map.set(`${s.row}-${s.col}`, s);
    }
    return map;
  }, [stalls]);

  // 2. Pre-index bookings by clean stall name -> O(1) lookup
  const stallBookingMap = useMemo(() => {
    const map = new Map();
    if (!bookings) return map;
    for (let i = 0; i < bookings.length; i++) {
      const b = bookings[i];
      if (!b.stall_name) continue;
      const rawNames = b.stall_name.split(',');
      for (let j = 0; j < rawNames.length; j++) {
        const cleanName = rawNames[j].replace(/[\[\]]/g, '').trim();
        if (!cleanName) continue;
        const existing = map.get(cleanName);
        if (!existing) {
          map.set(cleanName, b);
        } else if (existing.status === 'ลา' && b.status !== 'ลา') {
          map.set(cleanName, b);
        } else if (existing.status !== 'ชำระแล้ว' && (b.status === 'ชำระแล้ว' || b.status === 'ไม่ว่าง')) {
          map.set(cleanName, b);
        }
      }
    }
    return map;
  }, [bookings]);

  // 3. Pre-index Regular contracts for O(1) membership checks
  const regularMonthlyMasterIds = useMemo(() => {
    const set = new Set();
    if (!monthlyList) return set;
    for (let i = 0; i < monthlyList.length; i++) {
      const m = monthlyList[i];
      if (m.customer_type === 'Regular') {
        set.add(m.id);
      }
    }
    return set;
  }, [monthlyList]);

  const regularMonthStalls = useMemo(() => {
    const set = new Set();
    if (!monthlyList || !selectedDate) return set;
    const currentMonthStr = getBookingMonthStr && formatBookingMonth 
      ? formatBookingMonth(getBookingMonthStr(selectedDate)) 
      : '';
    for (let i = 0; i < monthlyList.length; i++) {
      const m = monthlyList[i];
      if (m.customer_type !== 'Regular') continue;
      const mMonth = formatBookingMonth ? formatBookingMonth(m.booking_month) : m.booking_month;
      if (mMonth === currentMonthStr && m.stalls) {
        m.stalls.split(',').forEach(st => {
          const clean = st.replace(/[\[\]]/g, '').trim();
          if (clean) set.add(clean);
        });
      }
    }
    return set;
  }, [monthlyList, selectedDate, formatBookingMonth, getBookingMonthStr]);

  // 4. Pre-calculate selected day of week once
  const dayOfWeek = useMemo(() => {
    return selectedDate ? new Date(selectedDate).getDay() : new Date().getDay();
  }, [selectedDate]);

  // 5. Calculate standby waitlist counts for selectedDate
  const waitlistCounts = useMemo(() => {
    if (!standbyList || !selectedDate) return { total: 0, summaryText: '' };
    const waitingForDate = standbyList.filter(
      item => item.date === selectedDate && item.status === 'รอคิว'
    );
    let food = 0;
    let general = 0;
    let specific = 0;

    waitingForDate.forEach(item => {
      const zone = (item.preferred_zone || '').trim();
      if (zone === 'เจาะจง' || zone === 'ระบุล็อค' || item.preferred_stall_name) {
        specific++;
      } else if (zone.includes('อาหาร')) {
        food++;
      } else {
        general++;
      }
    });

    const parts = [];
    if (food > 0) parts.push(`อาหาร: ${food}`);
    if (general > 0) parts.push(`ทั่วไป: ${general}`);
    if (specific > 0) parts.push(`เจาะจง: ${specific}`);

    return {
      total: waitingForDate.length,
      food,
      general,
      specific,
      summaryText: parts.length > 0 ? `มีคิว ${parts.join(' / ')} ราย` : `มีคิวรอ ${waitingForDate.length} ราย`
    };
  }, [standbyList, selectedDate]);

  return (
    <div className="flex flex-col items-center w-full">
      {/* Colors Legend */}
      {!hideLegend && (
        <div className="bg-amber-50/80 border border-amber-200/60 rounded-lg p-1.5 mb-2 w-fit max-w-full">
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[9px] md:text-[10px] font-bold justify-center items-center text-gray-700">
            <div className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-[#DCEDC8] border border-[#AED581] rounded-sm"></span>อาหาร (ว่าง)</div>
            <div className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-[#B3E5FC] border border-[#81D4FA] rounded-sm"></span>เสื้อผ้า (ว่าง)</div>
            <div className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-[#FFE0B2] border border-[#FFB74D] rounded-sm"></span>ค้างชำระ</div>
            <div className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-[#FFCDD2] border border-[#E57373] rounded-sm"></span>จองแล้ว</div>
            <div className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-[#D1C4E9] border border-[#B39DDB] rounded-sm"></span>รายเดือน</div>

            {/* Standby Waitlist Notification vs Drag hint */}
            {adminUser && waitlistCounts.total > 0 ? (
              <button
                type="button"
                onClick={() => setShowStandbyModal && setShowStandbyModal(true)}
                className="inline-flex items-center gap-1 text-[9px] md:text-[10px] bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-extrabold px-2 py-0.5 rounded-full shadow-xs cursor-pointer transition-all active:scale-95 border border-amber-300 ml-1 group animate-pulse"
                title="คลิกเพื่อดูและจัดการคิวสำรองวันนี้"
              >
                <ClipboardList className="w-3 h-3 text-amber-200 shrink-0" />
                <span>{waitlistCounts.summaryText}</span>
              </button>
            ) : (
              <span className="hidden md:inline-flex items-center gap-1 text-[9px] text-[#8B4513] font-extrabold bg-[#8B4513]/10 px-1.5 py-0.5 rounded ml-1">
                🖐️ คลิกลากเมาส์เพื่อเลื่อนผัง
              </span>
            )}
          </div>
        </div>
      )}

      {/* The Grid Map Container */}
      <div 
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        className="relative bg-[#D7CCC8] border-4 border-[#5D4037] rounded-lg shadow-2xl p-2 sm:p-4 overflow-auto min-h-[500px] sm:min-h-[600px] max-h-[80vh] custom-scrollbar w-full sm:w-fit mx-auto touch-pan-x touch-pan-y overscroll-contain select-none cursor-grab active:cursor-grabbing"
        style={{ touchAction: 'pan-x pan-y' }}
      >
        {loading && (
          <div className="absolute inset-0 z-30 bg-amber-50/80 flex items-center justify-center backdrop-blur-[1px] transition-all duration-300">
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="w-10 h-10 text-amber-800 animate-spin" />
              <span className="text-xs font-bold text-amber-900">กำลังดาวน์โหลดข้อมูลผังตลาด...</span>
              <button 
                onClick={() => fetchBookingsAndStorage?.()} 
                className="mt-2 px-2.5 py-1 bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-900 rounded text-[11px] font-bold shadow-xs cursor-pointer transition-colors"
              >
                🔄 หากรอนาน คลิกเพื่อโหลดใหม่
              </button>
            </div>
          </div>
        )}

        {stalls.length === 0 && !loading ? (
          <div className="flex items-center justify-center h-96 text-gray-500 font-bold">
            ไม่พบโครงสร้างล็อคในระบบ กรุณาตรวจสอบตาราง stalls
          </div>
        ) : (
          <div 
            className="grid"
            style={{
              gridTemplateColumns: `repeat(${maxCol}, 50px)`,
              gridAutoRows: 'minmax(25px, auto)',
              gap: '3px'
            }}
          >
            {Array.from({ length: maxRow }).map((_, rIdx) => {
              const r = rIdx + 1;
              return Array.from({ length: maxCol }).map((_, cIdx) => {
                const c = cIdx + 1;
                const stall = stallPosMap.get(`${r}-${c}`);
                
                if (!stall) {
                  const isInsideGrocery = r >= 1 && r <= 3 && c >= 13 && c <= 15;
                  const isInsideBathroom = r >= 1 && r <= 3 && c >= 16 && c <= 20;
                  const isInsideWater = r >= 23 && r <= 26 && c >= 2 && c <= 6;
                  const isInsideParking = r >= 1 && r <= 25 && c >= 21 && c <= 24;
                  
                  if (isInsideGrocery || isInsideBathroom || isInsideWater || isInsideParking) {
                    return null;
                  }
                  return <div key={`empty-${r}-${c}`} style={{ gridRow: r, gridColumn: c }} className="invisible" />;
                }

                const stallClean = (stall.name || '').replace(/[\[\]]/g, '').trim();
                const booking = stallBookingMap.get(stallClean);
                
                // Setup classes based on status
                let statusClass = "bg-white";
                let priceText = "";
                let statusText = "";

                let price = stall.price_wed;
                if (dayOfWeek === 6) price = stall.price_sat;
                if (dayOfWeek === 0) price = stall.price_sun;
                if (dayOfWeek === 5) price = stall.price_fri !== undefined && stall.price_fri !== null ? stall.price_fri : 0;
                priceText = `${price}.-`;

                const isFood = stall.type.includes('อาหาร') || stall.name.startsWith('F');

                const isRegularBooking = booking && (
                  booking.type === 'ประจำ' || 
                  booking.type === 'Regular' || 
                  (booking.master_id && regularMonthlyMasterIds.has(booking.master_id)) ||
                  regularMonthStalls.has(stallClean)
                );

                if (stall.type === 'ทางเดิน') {
                  statusClass = "bg-walkway border-gray-600 opacity-60";
                } else if (stall.type === 'อื่นๆ') {
                  statusClass = "bg-other-stall opacity-70";
                } else if (booking) {
                  if (booking.status === 'ลา') {
                    // ล็อคลา = ว่าง ปล่อยเช่ารายวันได้
                    statusClass = isFood ? "bg-food-free text-green-900" : "bg-cloth-free text-blue-900";
                    statusText = priceText;
                  } else if (isRegularBooking) {
                    // ล็อคประจำ (Regular): ถ้าชำระแล้ว = สีแดง, ถ้ายังไม่ชำระ = สีส้มลายทาง
                    if (booking.status === 'ชำระแล้ว' || booking.status === 'ไม่ว่าง') {
                      statusClass = "bg-occupied text-red-900";
                    } else {
                      statusClass = "bg-unpaid text-amber-900";
                    }
                    statusText = booking.product || "ประจำ";
                  } else if (booking.type === 'รายเดือน' || stall.type === 'รายเดือน' || String(stall.type || '').includes('รายเดือน')) {
                    // รายเดือนสัญญาจริง (Standard, VIP, Room) = สีม่วงอ่อนเสมอ
                    statusClass = "bg-monthly-stall";
                    statusText = booking.product || "รายเดือน";
                  } else if (booking.status === 'ชำระแล้ว' || booking.status === 'ไม่ว่าง') {
                    // รายวันชำระแล้ว = สีแดง
                    statusClass = "bg-occupied text-red-900";
                    statusText = booking.product || "จองแล้ว";
                  } else {
                    // รายวันค้างชำระ = สีส้ม
                    statusClass = "bg-unpaid text-amber-900";
                    statusText = booking.product || "ค้างชำระ";
                  }
                } else if (stall.type === 'รายเดือน' || stall.type.includes('รายเดือน')) {
                  // ล็อคประเภทรายเดือน = สีม่วงอ่อน
                  statusClass = "bg-monthly-stall";
                  statusText = "รายเดือน";
                } else {
                  // ล็อครายวันว่าง = สีเขียว/ฟ้า
                  statusClass = isFood ? "bg-food-free text-green-900" : "bg-cloth-free text-blue-900";
                  statusText = priceText;
                }

                const isClickable = stall.type !== 'ทางเดิน' && stall.type !== 'อื่นๆ';
                const isHighlighted = highlightedStall && highlightedStall.replace(/[\[\]]/g, '').trim() === stallClean;
                const displayName = stallClean;

                return (
                  <button
                    key={stall.name}
                    id={`stall-${stall.name}`}
                    style={{ gridRow: r, gridColumn: c }}
                    onClick={() => isClickable && handleSafeStallClick(stall)}
                    disabled={!isClickable}
                    className={`stall-box relative p-0.5 rounded-sm border shadow-sm flex flex-col items-center justify-center transition-all ${statusClass} ${
                      isClickable ? 'clickable cursor-pointer active:scale-95' : 'non-clickable pointer-events-none'
                    } ${isHighlighted ? 'search-highlight' : ''} ${selectedStallNames.includes(stall.name) ? 'ring-2 ring-[#8B4513] ring-offset-1 z-10' : ''}`}
                    aria-label={selectedStallNames.includes(stall.name) ? `ล็อค ${stall.name} เลือกในรายการแล้ว` : undefined}
                  >
                    <span className="text-[11px] font-black leading-none">{displayName}</span>
                    {statusText && (
                      <span 
                        className="text-[8px] font-extrabold leading-none mt-0.5 max-w-full truncate px-0.5 text-center block"
                        title={statusText}
                      >
                        {statusText}
                      </span>
                    )}
                    {statusText === 'ลา' && (
                      <span className="text-[8.5px] font-black text-red-600 leading-none mt-0.5">ลา</span>
                    )}
                  </button>
                );
              });
            })}

            {/* Custom Highlight Zones */}
            <div 
              style={{ 
                gridRow: "1 / span 3", 
                gridColumn: "13 / span 3",
                border: "2.5px dashed #8B4513",
                backgroundColor: "#FAF0E6"
              }}
              className="rounded-md p-1 flex flex-col items-center justify-center z-10 pointer-events-none shadow-sm"
            >
              <span className="text-[#8B4513] font-black text-xs">ร้านชำ</span>
            </div>

            <div 
              style={{ 
                gridRow: "23 / span 4", 
                gridColumn: "2 / span 5",
                border: "2.5px dashed #D97706",
                backgroundColor: "#FEF9C3"
              }}
              className="rounded-md p-1 flex flex-col items-center justify-center z-10 pointer-events-none shadow-sm"
            >
              <span className="text-[#854D0E] font-black text-xs">ร้านน้ำ</span>
            </div>

          </div>
        )}
      </div>
    </div>
  );
}
