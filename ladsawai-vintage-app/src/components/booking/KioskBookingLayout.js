"use client";

import React, { useState, useEffect } from "react";
import { useBooking } from "@/context/BookingContext";
import StallMapGrid from "@/components/booking/StallMapGrid";
import KioskStallDetailModal from "@/components/booking/modals/KioskStallDetailModal";
import CustomerSlipRecoveryModal from "@/components/booking/modals/CustomerSlipRecoveryModal";
import { getKioskMarketDates, getBookingLineDateFormat } from "@/utils/thaiDateHelper";
import { cleanStallName, parseNumber } from "@/utils/numberHelper";
import { BROADCAST_CHANNEL_NAME } from "@/utils/broadcastSync";
import { 
  CalendarDays, Search, RefreshCw,
  Sparkles, Leaf, ShoppingBag, Sun, MessageCircle, FileText
} from "lucide-react";

export default function KioskBookingLayout() {
  const {
    stalls,
    bookings,
    selectedDate,
    setSelectedDate,
    searchQuery,
    searchResults,
    handleSearch,
    selectSearchResult,
    fetchBookingsAndStorage,
    loading,
    showBookingModal,
    setShowBookingModal,
    selectedStall,
    setSelectedStall,
    selectedBooking,
    setSelectedBooking,
    getStallStatus
  } = useBooking();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [kioskDates, setKioskDates] = useState(() => getKioskMarketDates());
  const [lastSyncedTime, setLastSyncedTime] = useState(() => new Date());
  const [isSyncPulse, setIsSyncPulse] = useState(false);
  const [showSlipRecoveryModal, setShowSlipRecoveryModal] = useState(false);

  function changeKioskDate(date) {
    setSelectedDate(date);
  }

  // Intercept stall click for Kiosk display (opens KioskStallDetailModal for all stalls including monthly & occupied)
  const handleCustomerStallClick = (stall) => {
    if (stall.type === 'ทางเดิน' || stall.type === 'อื่นๆ') return true;

    const matchedBookings = (bookings || []).filter(b => 
      b.stall_name === stall.name || 
      (b.stall_name && b.stall_name.split(',').map(s => s.trim()).includes(stall.name))
    );

    let booking = matchedBookings.sort((a, b) => {
      if (a.status === 'ลา' && b.status !== 'ลา') return 1;
      if (a.status !== 'ลา' && b.status === 'ลา') return -1;
      const isPaidA = a.status === 'ชำระแล้ว' || a.status === 'จ่ายแล้ว';
      const isPaidB = b.status === 'ชำระแล้ว' || b.status === 'จ่ายแล้ว';
      if (isPaidA && !isPaidB) return -1;
      if (!isPaidA && isPaidB) return 1;
      return 0;
    })[0];

    setSelectedStall(stall);
    setSelectedBooking(booking || null);
    setShowBookingModal(true);
    return true;
  };

  // Trigger brief visual pulse indicator when synced
  const triggerSyncFeedback = () => {
    setLastSyncedTime(new Date());
    setIsSyncPulse(true);
    setTimeout(() => setIsSyncPulse(false), 2000);
  };

  // 1. Cross-tab BroadcastChannel Sync (Instant 0-latency for multi-display cashier setup)
  useEffect(() => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;

    const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    let lastHandled = 0;

    channel.onmessage = async (event) => {
      const data = event.data;
      if (!data) return;
      const now = Date.now();
      if (now - lastHandled < 1000) return;

      if (!data.date || data.date === selectedDate) {
        lastHandled = now;
        try {
          await fetchBookingsAndStorage({ silent: true });
          triggerSyncFeedback();
        } catch (err) {
          console.warn('[Kiosk] Broadcast sync error:', err);
        }
      }
    };

    return () => {
      channel.close();
    };
  }, [selectedDate, fetchBookingsAndStorage]);

  // 2. Smart Silent Polling (18s) with visibility & online guards (zero quota waste)
  useEffect(() => {
    let isPolling = false;
    let lastPollTime = Date.now();

    const doSilentPoll = async () => {
      // Guard 1: Skip if document/screen is not visible (saves 100% quota when inactive)
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      // Guard 2: Skip if device is offline
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return;
      }
      // Guard 3: Skip if updated within last 10s (e.g. from BroadcastChannel or manual refresh)
      if (Date.now() - lastPollTime < 10000) {
        return;
      }
      // Guard 4: Skip if actively loading or customer is viewing stall details
      if (isPolling || loading || showBookingModal) {
        return;
      }

      try {
        isPolling = true;
        await fetchBookingsAndStorage({ silent: true });
        lastPollTime = Date.now();
        triggerSyncFeedback();
      } catch (err) {
        console.warn('[Kiosk] Silent poll error:', err);
      } finally {
        isPolling = false;
      }
    };

    const intervalTimer = setInterval(doSilentPoll, 18000);

    // Refresh immediately when tab becomes visible again after being hidden/asleep
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastPollTime >= 12000) {
        doSilentPoll();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(intervalTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [selectedDate, showBookingModal, loading, fetchBookingsAndStorage]);

  // Periodically re-evaluate kiosk market dates (every 30s) and on tab visibility change
  useEffect(() => {
    const updateDates = () => {
      setKioskDates(getKioskMarketDates());
    };
    const timer = setInterval(updateDates, 30000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        updateDates();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  // Guarantee that selectedDate is strictly one of the active kioskDates
  useEffect(() => {
    if (kioskDates.length > 0) {
      const isAllowed = kioskDates.some(d => d.dateStr === selectedDate);
      if (!isAllowed) {
        setSelectedDate(kioskDates[0].dateStr);
      }
    }
  }, [kioskDates, selectedDate, setSelectedDate]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await fetchBookingsAndStorage({ silent: false });
      triggerSyncFeedback();
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFDF9] flex flex-col justify-between text-stone-800 font-sans selection:bg-amber-200">
      
      {/* 1. Header (Unified Signature Vintage Aesthetic) */}
      <header className="sticky top-0 z-40 bg-[AntiqueWhite] border-b-3 border-[#8B4513] shadow-md py-2 px-3 md:px-6">
        <div className="max-w-[1400px] mx-auto flex flex-col lg:flex-row items-center justify-between gap-2.5">
          
          {/* Logo & Brand Title */}
          <div className="flex items-center justify-between w-full lg:w-auto gap-3">
            <div className="flex items-center gap-2.5">
              <img 
                src="/logo.png" 
                alt="LVT Logo" 
                className="h-10 w-10 md:h-12 md:w-12 object-contain drop-shadow-md transition-transform hover:scale-105" 
              />
              <div className="flex flex-col text-left">
                <div className="flex items-center gap-2">
                  <h1 className="text-base md:text-lg font-black tracking-tight text-[#4A3B32] leading-tight">
                    ตลาดนัดลาดสวายวินเทจ
                  </h1>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold transition-all duration-300 ${
                      isSyncPulse 
                        ? "bg-emerald-200 text-emerald-950 border border-emerald-400 scale-105 shadow-xs" 
                        : "bg-green-100 text-green-800 border border-green-300"
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full bg-green-600 ${isSyncPulse ? "animate-ping" : "animate-pulse"}`}></span>
                      ผังสด Realtime
                    </span>
                    {lastSyncedTime && (
                      <span className="text-[9px] text-[#8B4513]/70 font-semibold hidden sm:inline">
                        • ซิงค์ {lastSyncedTime.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-[10px] md:text-xs text-[#8B4513]/80 font-semibold">
                  ผังตรวจสอบสถานะและจองล็อคตลาดออนไลน์
                </p>
              </div>
            </div>

            {/* Mobile Actions: Recovery Slip, Refresh & LINE */}
            <div className="flex items-center gap-1.5 lg:hidden">
              <button
                type="button"
                onClick={() => setShowSlipRecoveryModal(true)}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-[#8B4513] hover:bg-[#5D4037] text-white rounded-full text-xs font-bold shadow-xs cursor-pointer active:scale-95"
                title="แนบสลิปโอนเงิน / ติดตามการจอง"
              >
                <FileText className="w-3.5 h-3.5 text-amber-200" />
                <span>แนบสลิป</span>
              </button>
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={loading || isRefreshing}
                className="p-2 bg-amber-50 hover:bg-amber-100 active:scale-95 text-[#8B4513] rounded-full border border-amber-300 transition-all cursor-pointer disabled:opacity-50"
                title="รีเฟรชผัง"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing || loading ? "animate-spin text-amber-700" : ""}`} />
              </button>
              <a
                href="https://line.me/R/oaMessage/@ladsawaivintage/?สวัสดีครับ สอบถามข้อมูลตลาดนัดลาดสวายวินเทจ"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 px-2.5 py-1.5 bg-[#06C755] hover:bg-[#05b34c] text-white rounded-full text-xs font-bold shadow-xs cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>LINE</span>
              </a>
            </div>
          </div>

          {/* Quick Date Selector (Wed / Sat / Sun Day-themed Pills - Strictly Current Week Rolling Window) */}
          <div className="flex items-center overflow-x-auto w-full lg:w-auto py-0.5 no-scrollbar justify-center">
            <div className="flex gap-1.5 sm:gap-2">
              {kioskDates.map((d) => {
                const isActive = d.dateStr === selectedDate;
                let btnStyle = "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100";
                let Icon = CalendarDays;
                
                if (d.dayOfWeek === 3) { // Wednesday (Green)
                  btnStyle = isActive 
                    ? "bg-green-700 text-white border-green-800 shadow-md font-black scale-105" 
                    : "bg-green-50/90 text-green-800 border-green-300 hover:bg-green-100";
                  Icon = Leaf;
                } else if (d.dayOfWeek === 5) { // Friday (Blue)
                  btnStyle = isActive 
                    ? "bg-blue-600 text-white border-blue-700 shadow-md font-black scale-105" 
                    : "bg-blue-50/90 text-blue-800 border-blue-300 hover:bg-blue-100";
                  Icon = Sparkles;
                } else if (d.dayOfWeek === 6) { // Saturday (Purple)
                  btnStyle = isActive 
                    ? "bg-purple-700 text-white border-purple-800 shadow-md font-black scale-105" 
                    : "bg-purple-50/90 text-purple-800 border-purple-300 hover:bg-purple-100";
                  Icon = ShoppingBag;
                } else if (d.dayOfWeek === 0) { // Sunday (Red)
                  btnStyle = isActive 
                    ? "bg-red-700 text-white border-red-800 shadow-md font-black scale-105" 
                    : "bg-red-50/90 text-red-800 border-red-300 hover:bg-red-100";
                  Icon = Sun;
                }

                return (
                  <button
                    key={d.dateStr}
                    type="button"
                    onClick={() => changeKioskDate(d.dateStr)}
                    className={`px-2.5 sm:px-3.5 py-1.5 rounded-full text-xs font-bold border flex items-center justify-center gap-1.5 transition-all duration-200 whitespace-nowrap cursor-pointer ${btnStyle}`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{d.formattedLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search Bar & Desktop Actions */}
          <div className="hidden lg:flex items-center gap-2.5">
            {/* Stall Search Input */}
            <div className="relative w-48 xl:w-56">
              <input 
                type="text" 
                placeholder="ค้นหาแผง เช่น 13/2..."
                value={searchQuery}
                onChange={handleSearch}
                className="pl-8 pr-3 py-1.5 w-full rounded-full border border-amber-300 bg-amber-50/60 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white text-gray-800 shadow-inner placeholder:text-gray-400"
              />
              <Search className="w-3.5 h-3.5 text-amber-700 absolute left-2.5 top-1/2 -translate-y-1/2" />
              
              {/* Search dropdown */}
              {searchResults.length > 0 && (
                <div className="absolute top-full right-0 left-0 mt-1 bg-white border-2 border-[#8B4513] rounded-xl shadow-xl z-50 max-h-56 overflow-y-auto divide-y divide-amber-100 animate-fade-in">
                  {searchResults.map((res) => (
                    <button
                      key={res.stall.name}
                      type="button"
                      onClick={() => selectSearchResult(res)}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-amber-50 flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span className="font-extrabold text-[#4A3B32]">แผง {res.stall.name}</span>
                      <span className="text-[10px] text-amber-700 font-bold bg-amber-100 px-1.5 py-0.5 rounded">{res.stall.type}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Customer Slip Recovery Button */}
            <button
              type="button"
              onClick={() => setShowSlipRecoveryModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#8B4513] hover:bg-[#5D4037] active:scale-95 text-white rounded-full text-xs font-black shadow-xs hover:shadow-md transition-all cursor-pointer"
              title="แนบสลิปโอนเงิน / ค้นหาบิลจองของคุณ"
            >
              <FileText className="w-3.5 h-3.5 text-amber-200" />
              <span>แนบสลิป</span>
            </button>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={loading || isRefreshing}
              className="flex items-center gap-1 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 active:scale-95 text-[#8B4513] rounded-full text-xs font-bold border border-amber-300 transition-all cursor-pointer disabled:opacity-50"
              title="รีเฟรชข้อมูลผังล่าสุด"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing || loading ? "animate-spin text-amber-700" : ""}`} />
              <span>{isRefreshing ? "อัปเดต..." : "รีเฟรช"}</span>
            </button>

            {/* LINE Official Contact Button */}
            <a
              href="https://line.me/R/oaMessage/@ladsawaivintage/?สวัสดีครับ สอบถามข้อมูลตลาดนัดลาดสวายวินเทจ"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#06C755] hover:bg-[#05b34c] active:scale-95 text-white rounded-full text-xs font-black shadow-sm hover:shadow-md transition-all cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 fill-white" />
              <span>ติดต่อจอง LINE</span>
            </a>
          </div>

        </div>

        {/* Mobile Search Bar (Appears under date selector on small screens) */}
        <div className="mt-2 lg:hidden relative w-full">
          <input 
            type="text" 
            placeholder="ค้นหาแผงค้า เช่น 13/2, พื้น1..."
            value={searchQuery}
            onChange={handleSearch}
            className="pl-8 pr-3 py-1.5 w-full rounded-full border border-amber-300 bg-amber-50/70 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white text-gray-800 shadow-inner placeholder:text-gray-400"
          />
          <Search className="w-3.5 h-3.5 text-amber-700 absolute left-2.5 top-1/2 -translate-y-1/2" />
          
          {searchResults.length > 0 && (
            <div className="absolute top-full right-0 left-0 mt-1 bg-white border-2 border-[#8B4513] rounded-xl shadow-xl z-50 max-h-48 overflow-y-auto divide-y divide-amber-100 animate-fade-in">
              {searchResults.map((res) => (
                <button
                  key={res.stall.name}
                  type="button"
                  onClick={() => selectSearchResult(res)}
                  className="w-full text-left px-3 py-2 text-xs hover:bg-amber-50 flex items-center justify-between cursor-pointer"
                >
                  <span className="font-extrabold text-[#4A3B32]">แผง {res.stall.name}</span>
                  <span className="text-[10px] text-amber-700 font-bold bg-amber-100 px-1.5 py-0.5 rounded">{res.stall.type}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* 2. Sub-header: Minimalist Legend & Guide Bar */}
      <div className="bg-[#FAEBD7] border-b border-[#8B4513]/30 px-3 py-1.5 text-xs text-[#5D4037]">
        <div className="max-w-[1400px] mx-auto flex flex-wrap items-center justify-between gap-2">
          
          {/* Legend Badges */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[11px] font-bold">
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-[#4CAF50] border border-green-700 inline-block"></span>
              <span>อาหาร (ว่าง)</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-[#00BCD4] border border-cyan-700 inline-block"></span>
              <span>เสื้อผ้า/ทั่วไป (ว่าง)</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-[#FF9800] border border-orange-600 inline-block"></span>
              <span>ขาประจำ</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-[#E53935] border border-red-700 inline-block"></span>
              <span>จองแล้ว</span>
            </span>
          </div>

          {/* Quick Tip for Customers */}
          <div className="flex items-center gap-1 text-[11px] font-semibold text-amber-900">
            <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>แตะที่แผงเพื่อดูราคาและส่งข้อความจองผ่าน LINE ทันที</span>
          </div>

        </div>
      </div>

      {/* 3. Stall Map Grid (Centered Hero Content) */}
      <main className="flex-1 w-full overflow-x-auto p-2 sm:p-4 flex flex-col items-center justify-start my-auto">
        <div className="w-full flex justify-center pb-6">
          <StallMapGrid hideLegend={true} onSelectStall={handleCustomerStallClick} />
        </div>
      </main>

      {/* 4. Footer */}
      <footer className="bg-[#5D4037] text-amber-100 text-center py-2.5 px-4 text-xs border-t-2 border-[#8B4513]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px]">
          <p className="font-bold">ตลาดนัดลาดสวายวินเทจ • เปิดทุกวันพุธ ศุกร์ เสาร์ อาทิตย์</p>
          <p className="text-amber-200/80 font-medium">LINE Official: <strong className="text-amber-200">@ladsawaivintage</strong></p>
        </div>
      </footer>

      {/* 5. Dedicated Customer Kiosk Modal (100% Staff-Free) */}
      <KioskStallDetailModal
        showModal={showBookingModal}
        setShowModal={setShowBookingModal}
        selectedStall={selectedStall}
        selectedBooking={selectedBooking}
        selectedDate={selectedDate}
        stalls={stalls}
        bookings={bookings}
        getStallStatus={getStallStatus}
        onBookingSuccess={() => fetchBookingsAndStorage({ silent: true })}
      />

      {/* 6. Customer Slip Recovery Modal */}
      <CustomerSlipRecoveryModal 
        isOpen={showSlipRecoveryModal}
        onClose={() => setShowSlipRecoveryModal(false)}
        selectedDate={selectedDate}
        onSlipSubmittedSuccess={() => fetchBookingsAndStorage({ silent: true })}
      />

    </div>
  );
}
