'use client';

import React from 'react';
import { useBooking } from '@/context/BookingContext';
import { useMonthlyBooking } from '@/context/MonthlyBookingContext';
import { Search, Settings, CalendarDays, RotateCcw, User, Loader2, Plus, Trash2, CheckCircle, AlertCircle, X, CreditCard, FileText, Phone, Info, Sun, PlusCircle, Printer, Banknote, Check, Tag, CalendarX, Edit, HelpCircle, DoorOpen } from 'lucide-react';

import NewMonthlyModal from './modals/NewMonthlyModal';
import EditMonthlyModal from './modals/EditMonthlyModal';
import MonthlyPaymentModal from './modals/MonthlyPaymentModal';
import SlipPreviewModal from './modals/SlipPreviewModal';
import BulkRenewModal from './modals/BulkRenewModal';
import PreRenewalEditSubModal from './modals/PreRenewalEditSubModal';
import InvoicePreviewModal from './modals/InvoicePreviewModal';
import MonthlyPrintModal from './modals/MonthlyPrintModal';
import MonthlyMoveOutModal from './modals/MonthlyMoveOutModal';
import MonthlyReceiptPreviewModal from './modals/MonthlyReceiptPreviewModal';
import SettingsMgmtModal from './modals/SettingsMgmtModal';
import MonthlyDebtFollowUpModal from './modals/MonthlyDebtFollowUpModal';
import MonthlyTableFooter from './modals/MonthlyTableFooter';
import MonthlyManagerMobile from './mobile/MonthlyManagerMobile';
import { calculateMonthlySummaryStats } from '@/services/monthly/monthlyStatsService';
import {
  monthNamesFull,
  formatBookingMonth,
  sortThaiMonthsDescending,
  formatPhoneDisplay,
  getCustomerTypeConfig,
  getCurrentBookingMonthThai
} from '@/utils/thaiDateHelper';

export default function MonthlyManagerLayout() {
  const {
    activeMonthlyBooking,
    activeMonthlyTransactions,
    addStallDropdownRefSat,
    addStallDropdownRefSun,
    addStallDropdownRefWed,
    adminUser,
    alertInfo,
    setAlertInfo,
    bulkRenewCheckedIds,
    bulkRenewEditData,
    bulkRenewEditingItem,
    bulkRenewFromMonth,
    cleanStallName,
    computeNextMonthThai,
    fetchMonthlyTransactions,
    filteredMonthlyList,
    formatBookingMonth,
    getDayOccurrences,
    getNewMonthlyPricing,
    getOccupiedStallsInRound,
    handleBulkRenewSubmit,
    handleCreateNewMonthlyBooking,
    handleDeleteMonthlyBooking,
    handleMonthlyPaymentSubmit,
    handleOpenMonthlyPaymentModal,
    handleDeleteMonthlyTransaction,
    handleOpenBulkRenewModal,
    handleOpenEditMonthlyModal,
    handleOpenNewMonthlyModal,
    handlePrintMonthlyInvoice,
    handlePrintMonthlyReceipt,
    handlePrintMonthlyReceiptDirect,
    handleShowMonthlyReceiptPreview,
    handleSaveEditedMonthlyBooking,
    handleSlipChange,
    handleSortToggle,
    handleToggleNonRenewal,
    handleOpenMoveOutModal,
    handleUpdateMonthlyItem,
    invoicePreviewItem,
    isEditingMonthlyMode,
    loadingMonthly,
    loadingMonthlyTxns,
    monthlyList,
    monthlyMonthFilter,
    monthlyPaymentForm,
    monthlyPrintItem,
    monthlyPrintMonth,
    monthlyPrintProduct,
    monthlyPrintSatCount,
    monthlyPrintSunCount,
    monthlyPrintWedCount,
    monthlySearchQuery,
    newMonthlyBookerName,
    newMonthlyCustomerType,
    newMonthlyDays,
    newMonthlyElecUnit,
    newMonthlyNote,
    newMonthlyPhone,
    newMonthlyProduct,
    newMonthlyStallsSat,
    newMonthlyStallsSun,
    newMonthlyStallsWed,
    newMonthlyStartDate,
    newMonthlyStorageFee,
    note,
    parseNumber,
    product,
    renderSortArrow,
    selectedMonthlyItem,
    setActiveMonthlyBooking,
    setBulkRenewCheckedIds,
    setBulkRenewEditData,
    setBulkRenewEditingItem,
    setBulkRenewFromMonth,
    setInvoicePreviewItem,
    setMonthlyMonthFilter,
    setMonthlyPaymentForm,
    setMonthlyPrintMonth,
    setMonthlyPrintProduct,
    setMonthlyPrintSatCount,
    setMonthlyPrintSunCount,
    setMonthlyPrintWedCount,
    setMonthlySearchQuery,
    setNewMonthlyBookerName,
    setNewMonthlyCustomerType,
    setNewMonthlyDays,
    setNewMonthlyElecUnit,
    setNewMonthlyNote,
    setNewMonthlyPhone,
    setNewMonthlyProduct,
    setNewMonthlyStallsSat,
    setNewMonthlyStallsSun,
    setNewMonthlyStallsWed,
    setNewMonthlyStartDate,
    setNewMonthlyStorageFee,
    setSelectedMonthlyItem,
    setShowAddStallSelectSat,
    setShowAddStallSelectSun,
    setShowAddStallSelectWed,
    setShowBulkRenewModal,
    setShowMonthlyPaymentModal,
    setShowMonthlyPrintModal,
    setShowNewMonthlyModal,
    setSlipPreviewUrl,
    setFullScreenSlipUrl,
    setStallFilterSat,
    setStallFilterSun,
    setStallFilterWed,
    showAddStallSelectSat,
    showAddStallSelectSun,
    showAddStallSelectWed,
    showBulkRenewModal,
    showMonthlyPaymentModal,
    showMonthlyPrintModal,
    showNewMonthlyModal,
    slipPreviewUrl,
    sortThaiMonthsDescending,
    stallFilterSat,
    stallFilterSun,
    stallFilterWed,
    showCancelled,
    setShowCancelled,
    stalls,
    confirmInfo
  } = useMonthlyBooking();
  const { setShowSettingsMgmtModal } = useBooking();

  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(15);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [monthlyMonthFilter, monthlySearchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredMonthlyList.length / pageSize));

  React.useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const summaryStats = React.useMemo(() => {
    return calculateMonthlySummaryStats(filteredMonthlyList, stalls);
  }, [filteredMonthlyList, stalls]);

  const paginatedList = React.useMemo(() => {
    if (pageSize >= 9999) return filteredMonthlyList;
    const start = (currentPage - 1) * pageSize;
    return filteredMonthlyList.slice(start, start + pageSize);
  }, [filteredMonthlyList, currentPage, pageSize]);

  return (
    <div className="w-full h-screen md:h-screen min-h-screen flex flex-col bg-gray-50 overflow-hidden font-sans">
      {/* Desktop Layout (>= md) */}
      <div className="hidden md:flex flex-col flex-1 h-full min-h-0 overflow-hidden">
        {/* Header bar */}
        <div className="bg-[#5D4037] text-white px-5 py-3 flex justify-between items-center shrink-0 shadow-md border-b-2 border-[#8B4513]">
          <h3 className="font-bold text-sm flex items-center gap-1.5">🗓️ จัดการลูกค้ารายเดือน (Monthly Bookings Manager)</h3>
          <span className="text-xs bg-[#3E2723] px-3 py-1 rounded-full font-bold text-amber-100 border border-amber-900/30">แอดมิน: {adminUser?.name || 'System'}</span>
        </div>

        {/* Top Toolbar Action Bar */}
        <div className="bg-white px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleOpenNewMonthlyModal}
              className="px-3 py-1.5 bg-[#8B5A2B] hover:bg-[#6D4C41] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              จองล็อครายเดือน
            </button>
            <button
              type="button"
              onClick={handleOpenBulkRenewModal}
              className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 bg-purple-700 hover:bg-purple-800 text-white cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              ต่อล็อครายเดือน
            </button>
          </div>

          {/* ค้นหาและตัวกรองรายเดือน */}
          <div className="flex items-center gap-3 flex-wrap">
            {/* ช่องค้นหา */}
            <div className="relative">
              <input
                type="text"
                value={monthlySearchQuery}
                onChange={(e) => setMonthlySearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อ, สินค้า, เลขล็อค..."
                className="w-48 pl-7 pr-7 py-1.5 border border-gray-300 rounded-lg text-xs bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              {monthlySearchQuery && (
                <button
                  type="button"
                  onClick={() => setMonthlySearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 font-extrabold text-[10px]"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 bg-white border border-gray-300 rounded-lg p-1.5 shadow-xs">
              <CalendarDays className="w-4 h-4 text-amber-700" />
              <select
                value={monthlyMonthFilter}
                onChange={(e) => setMonthlyMonthFilter(e.target.value)}
                className="border-0 text-xs bg-white text-gray-700 font-bold focus:outline-none cursor-pointer p-0"
              >
                <option value="ทั้งหมด">ทั้งหมด</option>
                {(() => {
                  const currentMonthYear = getCurrentBookingMonthThai();
                  const monthSet = new Set(monthlyList.map(item => formatBookingMonth(item.booking_month)).filter(m => m !== '-'));
                  monthSet.add(currentMonthYear);
                  return sortThaiMonthsDescending(Array.from(monthSet)).map(month => (
                    <option key={month} value={month}>{month}</option>
                  ));
                })()}
              </select>
            </div>

            <label className="flex items-center gap-1.5 text-xs text-red-700 font-extrabold cursor-pointer border border-red-200 rounded-lg p-1.5 bg-red-50/30 hover:bg-red-50 shadow-xs select-none">
              <input 
                type="checkbox" 
                checked={showCancelled} 
                onChange={(e) => setShowCancelled(e.target.checked)} 
                className="rounded border-red-300 text-red-600 focus:ring-red-500 cursor-pointer w-3.5 h-3.5"
              />
              <span>แสดงประวัติยกเลิก</span>
            </label>

            {loadingMonthly && <Loader2 className="w-4 h-4 text-amber-800 animate-spin" />}
          </div>
        </div>

        {/* Content columns */}
        <div className="p-3 sm:p-4 md:p-5 flex flex-col md:flex-row gap-4 md:gap-5 flex-1 min-h-0 overflow-y-auto md:overflow-hidden">
          {/* Left Side: List panel */}
          <div className="flex-1 flex flex-col min-w-0 min-h-[500px] md:min-h-0 h-auto md:h-full overflow-hidden bg-white border border-gray-200 rounded-xl p-3 sm:p-4 shadow-sm">
            <div className="overflow-y-auto overflow-x-auto border border-gray-200 rounded-lg flex-1 min-h-[380px] md:min-h-0 bg-white">
              <table className="w-full min-w-[760px] text-xs text-left">
                <thead className="bg-[#F5E6D3] text-[#3E2723] border-b font-bold sticky top-0 z-10">
                  <tr>
                    <th 
                      onClick={() => handleSortToggle('booking_month')}
                      className="p-2 cursor-pointer hover:bg-[#EFEBE9]/50 select-none transition-colors whitespace-nowrap"
                    >
                      <div className="inline-flex items-center gap-1">
                        <span>เดือน</span>
                        <span className="text-[10px] text-amber-900/70">{renderSortArrow('booking_month')}</span>
                      </div>
                    </th>
                    <th className="p-2 select-none whitespace-nowrap">ลูกค้า</th>
                    <th className="p-2 select-none whitespace-nowrap">ล็อค</th>
                    <th 
                      onClick={() => handleSortToggle('total_price')}
                      className="p-2 text-center cursor-pointer hover:bg-[#EFEBE9]/50 select-none transition-colors whitespace-nowrap"
                    >
                      <div className="inline-flex items-center justify-center gap-1">
                        <span>ค่าล็อค</span>
                        <span className="text-[10px] text-amber-900/70">{renderSortArrow('total_price')}</span>
                      </div>
                    </th>
                    <th 
                      onClick={() => handleSortToggle('paid_amount')}
                      className="p-2 text-center cursor-pointer hover:bg-[#EFEBE9]/50 select-none transition-colors whitespace-nowrap"
                    >
                      <div className="inline-flex items-center justify-center gap-1">
                        <span>ชำระแล้ว</span>
                        <span className="text-[10px] text-amber-900/70">{renderSortArrow('paid_amount')}</span>
                      </div>
                    </th>
                    <th 
                      onClick={() => handleSortToggle('remaining')}
                      className="p-2 text-center cursor-pointer hover:bg-[#EFEBE9]/50 select-none transition-colors whitespace-nowrap"
                    >
                      <div className="inline-flex items-center justify-center gap-1">
                        <span>คงเหลือ</span>
                        <span className="text-[10px] text-amber-900/70">{renderSortArrow('remaining')}</span>
                      </div>
                    </th>
                    <th className="p-2 text-center select-none whitespace-nowrap">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y bg-white">
                  {loadingMonthly ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-gray-500 font-bold">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Loader2 className="w-6 h-6 text-amber-800 animate-spin" />
                          <span className="text-xs">กำลังโหลดข้อมูลลูกค้ารายเดือน...</span>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-gray-400 font-bold">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <AlertCircle className="w-6 h-6 text-amber-900/40" />
                          <span className="text-xs text-gray-600">ไม่พบข้อมูลลูกค้ารายเดือนในเงื่อนไขที่เลือก</span>
                          <span className="text-[11px] text-gray-400 font-normal">ลองเปลี่ยนตัวกรองเดือน หรือล้างคำค้นหา</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedList.map((item) => {
                    const unpaidBalance = parseNumber(item.total_price) - parseNumber(item.paid_amount || 0);
                    const displayStalls = (() => {
                      const rawStall = item.stalls || item.stall_name;
                      if (rawStall) return cleanStallName(rawStall);
                      if (item.stall_details) {
                        try {
                          const parsed = typeof item.stall_details === 'string' ? JSON.parse(item.stall_details) : item.stall_details;
                          if (Array.isArray(parsed) && parsed.length > 0) {
                            const names = parsed.map(s => cleanStallName(s.name || s.stall_name)).filter(Boolean);
                            if (names.length > 0) return names.join(', ');
                          }
                        } catch (e) {}
                      }
                      return '-';
                    })();

                    const typeConf = getCustomerTypeConfig(item.customer_type);

                    return (
                      <tr 
                        key={item.id} 
                        onClick={() => {
                          setActiveMonthlyBooking(item);
                          fetchMonthlyTransactions(item.id);
                        }}
                        className={`hover:bg-[#F5E6D3]/20 cursor-pointer transition-colors ${
                          activeMonthlyBooking?.id === item.id ? 'bg-[#F5E6D3]/60 hover:bg-[#F5E6D3]/80' : ''
                        }`}
                      >
                        <td className="p-2 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <span className={`px-1.5 py-0.5 rounded text-[11px] font-extrabold border ${typeConf.monthBadge}`}>
                              {formatBookingMonth(item.booking_month)}
                            </span>
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-black border shadow-2xs ${typeConf.badgeClass}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${typeConf.dotClass}`} />
                              {typeConf.label}
                            </span>
                          </div>
                        </td>
                        <td className="p-2">
                          <div className="font-bold text-gray-800">{item.booker_name || item.customer_name}</div>
                          <div className="text-[10px] text-amber-900/90 font-bold">{item.product || '-'}</div>
                        </td>
                        <td className="p-2 font-bold text-[#8B4513] whitespace-nowrap">{displayStalls}</td>
                        <td className="p-2 text-center font-semibold text-gray-800 whitespace-nowrap">
                          {parseNumber(item.total_price).toLocaleString()}.-
                        </td>
                        <td className="p-2 text-center font-semibold text-green-700 whitespace-nowrap">
                          {parseNumber(item.paid_amount || 0).toLocaleString()}.-
                        </td>
                        <td className={`p-2 text-center font-bold whitespace-nowrap ${unpaidBalance > 0 ? 'text-red-600' : 'text-green-700'}`}>
                          {parseNumber(unpaidBalance).toLocaleString()}.-
                        </td>
                        <td className="p-2 text-left pl-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="flex gap-1 justify-start">
                            <button
                              onClick={() => handleOpenMoveOutModal(item)}
                              className={`p-1.5 rounded border transition-all cursor-pointer ${
                                item.renewal_status === 'ไม่ต่อสัญญา' || item.move_out_date
                                  ? 'bg-red-600 text-white border-red-700 hover:bg-red-700 shadow-sm'
                                  : 'bg-gray-50 text-gray-400 border-gray-200 hover:bg-red-50 hover:text-red-500 hover:border-red-200 opacity-60 hover:opacity-100 shadow-xs'
                              }`}
                              title="แจ้งไม่ต่อล็อค / ย้ายออก"
                            >
                              <CalendarX className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              onClick={() => handleOpenEditMonthlyModal(item)}
                              className="px-2 py-1 bg-[#F5E6D3] text-[#8B4513] border border-[#D7CCC8] rounded text-[10px] font-bold hover:bg-[#EFEBE9] flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Edit className="w-3 h-3" /> แก้ไข
                            </button>
                            <button 
                              onClick={() => handleDeleteMonthlyBooking(item)}
                              className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded text-[10px] font-bold hover:bg-red-100 flex items-center gap-0.5 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> ลบ
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }))}
                </tbody>
              </table>
            </div>

            <MonthlyTableFooter
              totalItems={filteredMonthlyList.length}
              currentPage={currentPage}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setCurrentPage(1);
              }}
              stats={summaryStats}
            />
          </div>

          {/* Right Side: Selected Booking History & Details */}
          <div className="w-full md:w-[400px] shrink-0 border border-gray-200 rounded-lg p-4 bg-white shadow-sm flex flex-col min-h-0 h-auto md:h-full overflow-hidden">
            {activeMonthlyBooking ? (
              <div className="flex flex-col gap-3 h-full overflow-hidden min-h-0">
                <div className="border-b pb-2 shrink-0">
                  {/* Current Active Selection Banner */}
                  <div className="bg-amber-100/70 border border-amber-300 rounded-lg px-2.5 py-1.5 mb-2 flex items-center justify-between gap-2 shadow-2xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-black text-amber-900 bg-amber-200/90 px-1.5 py-0.5 rounded shrink-0">
                        กำลังเลือก
                      </span>
                      <span className="font-extrabold text-xs text-gray-900 truncate">
                        {activeMonthlyBooking.customer_type === 'Room' ? 'ห้องเช่า' : `ล็อค ${cleanStallName(activeMonthlyBooking.stalls) || '-'}`} : {activeMonthlyBooking.booker_name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveMonthlyBooking(null)}
                      className="text-[10px] text-gray-500 hover:text-red-700 font-bold px-1.5 py-0.5 rounded hover:bg-white/80 transition-colors cursor-pointer shrink-0"
                      title="ยกเลิกการเลือกนี้"
                    >
                      ✕ ปิด
                    </button>
                  </div>

                  <div className="flex justify-between items-start mb-1">
                    <h4 className="font-bold text-xs text-[#3E2723] flex items-center gap-1.5 mt-1"><Banknote className="w-4 h-4" /> ประวัติการชำระเงิน</h4>
                    {activeMonthlyBooking.customer_type !== 'Regular' && (
                      <div className="flex flex-col gap-1 items-end">
                        <button
                          type="button"
                          disabled={loadingMonthly}
                          onClick={() => {
                            if (loadingMonthly) return;
                            handleOpenMonthlyPaymentModal(activeMonthlyBooking);
                          }}
                          className="px-2.5 py-1 bg-green-600 hover:bg-green-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-sm transition-all cursor-pointer min-w-28 justify-center disabled:opacity-50 disabled:pointer-events-none"
                        >
                          <Plus className="w-3 h-3" /> ชำระเงิน ({cleanStallName(activeMonthlyBooking.stalls) || 'เช่าล็อค'})
                        </button>
                        {parseNumber(activeMonthlyBooking.paid_amount || 0) > 0 || activeMonthlyTransactions.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => handleShowMonthlyReceiptPreview(activeMonthlyBooking)}
                            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-sm transition-all cursor-pointer w-28 justify-center"
                          >
                            <Printer className="w-3 h-3" /> พิมพ์ใบเสร็จ
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handlePrintMonthlyInvoice(activeMonthlyBooking)}
                            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-sm transition-all cursor-pointer w-28 justify-center"
                            title="พิมพ์ใบแจ้งหนี้/เรียกเก็บเงินสำหรับผู้ที่ยังไม่ได้ชำระ"
                          >
                            <FileText className="w-3 h-3" /> ใบแจ้งหนี้
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="text-[11px] text-gray-600 mt-1 font-bold flex items-center gap-1.5 flex-wrap">
                    <span>ผู้เช่า: <span className="text-[#8B4513]">{activeMonthlyBooking.booker_name}</span></span>
                    <span>|</span>
                    {activeMonthlyBooking.customer_type === 'Room' ? (
                      <span className="text-[#8B4513] font-bold">{cleanStallName(activeMonthlyBooking.stalls) || 'ห้องเช่า'}</span>
                    ) : (
                      <span>ล็อค: <span className="text-[#8B4513]">{cleanStallName(activeMonthlyBooking.stalls) || '-'}</span></span>
                    )}
                    {(() => {
                      const typeConf = getCustomerTypeConfig(activeMonthlyBooking.customer_type);
                      return (
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-black border ${typeConf.badgeClass}`}>
                          <span className={`w-1 h-1 rounded-full ${typeConf.dotClass}`} />
                          {typeConf.label}
                        </span>
                      );
                    })()}
                  </div>
                  <div className="text-[10px] text-gray-500 mt-0.5">
                    {activeMonthlyBooking.customer_type === 'Regular' ? (
                      <span className="font-extrabold text-amber-800 bg-amber-50 px-2 py-1 rounded border border-amber-200 block text-center mt-1">
                        📢 ลูกค้าประจำชำระเงินเป็นรายวันผ่านผังตลาด
                      </span>
                    ) : (
                      <>
                        ยอดเช่า: <span className="font-semibold text-gray-700">{parseNumber(activeMonthlyBooking?.total_price).toLocaleString()}.-</span> | ชำระแล้ว: <span className="font-semibold text-green-700">{parseNumber(activeMonthlyBooking?.paid_amount || 0).toLocaleString()}.-</span> | คงเหลือ: <span className="font-semibold text-red-600">{(parseNumber(activeMonthlyBooking?.total_price) - parseNumber(activeMonthlyBooking?.paid_amount || 0)).toLocaleString()}.-</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="overflow-y-auto flex-1 pr-1 min-h-0">
                  {activeMonthlyBooking.customer_type === 'Regular' ? (
                    <div className="text-center text-[#8B4513] py-12 px-4 flex flex-col items-center justify-center gap-2 border border-dashed border-[#8B4513]/25 bg-amber-50/20 rounded-xl">
                      <Banknote className="w-8 h-8 text-amber-600 animate-pulse" />
                      <span className="font-extrabold text-xs">ระบบชำระเงินรายวัน</span>
                      <p className="text-[10px] text-gray-500 font-bold leading-relaxed text-center">
                        ลูกค้าประเภทประจำนี้ จะชำระค่าเช่ารายวันทีละล็อคเมื่อเริ่มขายจริงในแต่ละวัน 
                        โดยจะไม่มีการสรุปยอดชำระแบบเหมาและไม่มีประวัติธุรกรรมรายเดือนที่นี่
                      </p>
                    </div>
                  ) : loadingMonthlyTxns ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="w-5 h-5 text-amber-800 animate-spin" />
                    </div>
                  ) : activeMonthlyTransactions.length > 0 ? (
                    <div className="flex flex-col gap-2">
                      {activeMonthlyTransactions.map((txn, idx) => (
                        <div key={txn.id || idx} className="bg-gray-50 border border-gray-200 rounded p-2.5 text-xs flex flex-col gap-1 shadow-sm">
                          <div className="flex justify-between items-center font-bold text-gray-800">
                            <span>{txn.category || 'ค่าเช่า'}</span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-green-700 text-sm font-extrabold">{txn.total_amount?.toLocaleString() || 0}.-</span>
                              {(() => {
                                const txTime = new Date(txn.timestamp || txn.date).getTime();
                                const diffHours = (new Date().getTime() - txTime) / (1000 * 60 * 60);
                                return diffHours <= 24 && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMonthlyTransaction(txn)}
                                    className="text-red-500 hover:text-red-750 transition-colors p-0.5 cursor-pointer"
                                    title="ยกเลิก/ลบรายการชำระเงิน"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                );
                              })()}
                            </div>
                          </div>
                          <div className="flex justify-between text-[10px] text-gray-500">
                            <span>วันที่: {new Date(txn.timestamp || txn.date).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                            <span className="bg-[#F5E6D3] text-[#8B4513] px-1.5 py-0.5 rounded font-bold">{txn.method || 'โอนจ่าย'}</span>
                          </div>
                          {(parseNumber(txn.stall_amt) > 0 || parseNumber(txn.elec_amt) > 0 || parseNumber(txn.water_amt) > 0) && (
                            <div className="flex flex-wrap gap-1 text-[10px] font-bold mt-0.5">
                              {parseNumber(txn.stall_amt) > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                  🏠 ค่าเช่า: {parseNumber(txn.stall_amt).toLocaleString()}.-
                                </span>
                              )}
                              {parseNumber(txn.elec_amt) > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                  ⚡ ค่าไฟ: {parseNumber(txn.elec_amt).toLocaleString()}.-
                                </span>
                              )}
                              {parseNumber(txn.water_amt) > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-800 border border-cyan-200">
                                  💧 ค่าน้ำ: {parseNumber(txn.water_amt).toLocaleString()}.-
                                </span>
                              )}
                            </div>
                          )}
                          {txn.note && (
                            <div className="text-[10px] text-gray-500 italic bg-white p-1 rounded border border-gray-100 mt-0.5">
                              โน้ต: {txn.note}
                            </div>
                          )}
                          {(() => {
                            const isCashOrDiscount = txn.method === 'เงินสด' || txn.method === 'Cash' || txn.method === 'ส่วนลด';
                            const hasValidSlip = !isCashOrDiscount && txn.slip_url && typeof txn.slip_url === 'string' && (
                              txn.slip_url.startsWith('http://') || 
                              txn.slip_url.startsWith('https://') || 
                              txn.slip_url.startsWith('data:image/') || 
                              txn.slip_url.startsWith('blob:') ||
                              txn.slip_url.startsWith('line/')
                            );

                            if (!hasValidSlip) return null;

                            return (
                              <div className="mt-1.5 flex items-center justify-between bg-blue-50/50 p-1.5 rounded border border-blue-100/50 text-[10px]">
                                <span className="text-blue-900 font-bold flex items-center gap-1">📎 มีหลักฐานการโอนเงิน (สลิป)</span>
                                <button
                                  type="button"
                                  onClick={() => setFullScreenSlipUrl(txn.slip_url)}
                                  className="px-2 py-0.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold cursor-pointer transition-all active:scale-95 text-[9px]"
                                >
                                  ดูรูปภาพสลิป
                                </button>
                              </div>
                            );
                          })()}
                          <div className="text-[9px] text-gray-400 text-right mt-0.5">ผู้ทำรายการ: {txn.officer || '-'}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center text-gray-400 py-12 flex flex-col items-center justify-center gap-1.5">
                      <FileText className="w-8 h-8 text-gray-300" />
                      <span>ไม่มีประวัติธุรกรรมการชำระเงิน</span>
                    </div>
                  )}

                  {(activeMonthlyBooking.move_out_date || activeMonthlyBooking.move_out_note || (activeMonthlyBooking.note || '').includes('[ย้ายออก:')) && (
                    <div className="mt-3 bg-orange-50 border border-orange-300 rounded-lg p-2.5 text-[11px] text-orange-950 font-bold flex items-start gap-2 shadow-2xs">
                      <DoorOpen className="w-4 h-4 text-orange-700 shrink-0 mt-0.5" />
                      <div className="leading-relaxed">
                        <div className="font-extrabold text-orange-900">สถานะการย้ายออก:</div>
                        <div>
                          {activeMonthlyBooking.move_out_note ||
                            (activeMonthlyBooking.note || '').match(/\[ย้ายออก:\s*(.*?)\]/)?.[1] ||
                            `ขายวันสุดท้าย ${activeMonthlyBooking.move_out_date}`}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center text-center h-full text-gray-400 my-auto py-12">
                <Info className="w-8 h-8 text-amber-300 animate-bounce mb-2" />
                <span className="text-xs font-bold text-[#8B4513]">คลิกลิสต์รายชื่อลูกค้ารายเดือนด้านซ้าย เพื่อดูประวัติธุรกรรมการเงิน</span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Taskbar / Status Bar */}
        <div className="bg-[#3E2723] text-white border-t border-[#2d1b18] px-5 py-2.5 flex flex-wrap items-center justify-between gap-4 shrink-0 text-xs shadow-lg">
          {/* Left: Summary Stats */}
          <div className="flex items-center gap-5 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="text-amber-200 font-medium">📋 เช่าล็อคทั้งหมด:</span>
              <span className="font-bold bg-[#4e342e] px-2 py-0.5 rounded border border-[#5d4037] text-white">
                {filteredMonthlyList.length} ราย
              </span>
            </div>
            
            <div className="h-4 w-[1px] bg-amber-900/40 hidden sm:block" />
            
            <div className="flex items-center gap-1.5">
              <span className="text-amber-200 font-medium">💰 ยอดคาดการณ์:</span>
              <span className="font-bold text-amber-100">
                {filteredMonthlyList.reduce((sum, item) => sum + parseNumber(item.total_price), 0).toLocaleString()}.-
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-green-300 font-medium">✓ ชำระแล้ว:</span>
              <span className="font-bold text-green-400">
                {filteredMonthlyList.reduce((sum, item) => sum + parseNumber(item.paid_amount), 0).toLocaleString()}.-
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-red-300 font-medium">❌ ค้างชำระ:</span>
              <span className="font-bold text-red-400">
                {filteredMonthlyList.reduce((sum, item) => {
                  const unpaid = parseNumber(item.total_price) - parseNumber(item.paid_amount || 0);
                  return sum + (unpaid > 0 ? unpaid : 0);
                }, 0).toLocaleString()}.-
              </span>
            </div>
          </div>

          {/* Right: Specific details like non-renewal, customer types, status */}
          <div className="flex items-center gap-5 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="text-amber-200 font-medium">🚫 ไม่ต่อล็อค:</span>
              <span className={`font-bold px-2 py-0.5 rounded text-xs ${
                filteredMonthlyList.filter(item => item.renewal_status === 'ไม่ต่อสัญญา').length > 0
                  ? 'bg-red-900/50 text-red-300 border border-red-700/50'
                  : 'bg-transparent text-gray-400'
              }`}>
                {filteredMonthlyList.filter(item => item.renewal_status === 'ไม่ต่อสัญญา').length} ราย
              </span>
            </div>

            <div className="h-4 w-[1px] bg-amber-900/40 hidden sm:block" />

            <div className="flex items-center gap-1.5 text-[10px]">
              <span className="bg-[#E1BEE7]/60 text-[#4A148C] border border-[#BA68C8] px-1.5 py-0.5 rounded font-bold">รายเดือน: {filteredMonthlyList.filter(item => !item.customer_type || item.customer_type === 'Standard').length}</span>
              <span className="bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded font-bold">ประจำ: {filteredMonthlyList.filter(item => item.customer_type === 'Regular').length}</span>
              <span className="bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200 px-1.5 py-0.5 rounded font-bold">วีไอพี: {filteredMonthlyList.filter(item => item.customer_type === 'VIP').length}</span>
              <span className="bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded font-bold">ห้องเช่า: {filteredMonthlyList.filter(item => item.customer_type === 'Room').length}</span>
            </div>

            <div className="h-4 w-[1px] bg-amber-900/40 hidden md:block" />

            <div className="flex items-center gap-1 text-green-400 font-semibold">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <span>ฐานข้อมูลออนไลน์</span>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Layout (< md) */}
      <div className="flex md:hidden flex-col flex-1 h-full min-h-0 overflow-hidden">
        <MonthlyManagerMobile />
      </div>

        {/* 🗓️ 2.2 Edit Monthly Item Modal */}
        

        {/* 🗓️ 2.3 Add Monthly Payment Modal */}
        

        {/* 📋 2.4 Monthly Print Settings Modal */}
        

        {/* 🗓️ 2.2 New Monthly Booking Modal */}
        

        {/* 🧾 3. Invoice Preview Modal */}
        

        {/* 🔄 4. Bulk Renewal Manager Modal */}
        

        {/* 📝 4.1 Pre-renewal Edit Sub-modal */}
        

        {/* 🖼️ 5. Slip Image Preview Overlay Modal */}
        

        {/* Toast Alert */}
        {alertInfo && (
          <div className={`fixed top-4 right-4 z-[9999] flex items-center gap-2.5 px-4 py-3 rounded-lg shadow-xl border text-sm transition-all duration-300 animate-bounce-in max-w-md ${
            alertInfo.isError 
              ? 'bg-red-50 border-red-200 text-red-800' 
              : 'bg-green-50 border-green-200 text-green-800'
          }`}>
            {alertInfo.isError ? <AlertCircle className="w-5 h-5 shrink-0 text-red-600" /> : <CheckCircle className="w-5 h-5 shrink-0 text-green-600" />}
            <span className="font-bold whitespace-pre-line flex-1">{alertInfo.message}</span>
            <button 
              onClick={() => setAlertInfo(null)}
              className="p-0.5 rounded-full hover:bg-black/5 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer shrink-0"
              title="ปิด"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Custom Confirmation Modal */}
        {confirmInfo && (
          <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 animate-fade-in">
            <div className="bg-[#FFFDF9] rounded-2xl shadow-2xl w-full max-w-sm border-2 border-[#8B4513] overflow-hidden flex flex-col animate-pop-in text-[#4A3B32]">
              <div className={`px-5 py-4 flex items-center gap-2.5 border-b text-white ${confirmInfo.isDanger ? 'bg-red-700 border-red-800' : 'bg-[#5D4037] border-[#8B4513]'}`}>
                {confirmInfo.isDanger ? <AlertCircle className="w-5 h-5 text-amber-300 shrink-0" /> : <HelpCircle className="w-5 h-5 text-amber-300 shrink-0" />}
                <h3 className="font-extrabold text-sm flex-1">{confirmInfo.title}</h3>
              </div>
              <div className="p-5 flex flex-col gap-3 text-left">
                <p className="text-xs font-bold text-gray-700 whitespace-pre-line leading-relaxed">
                  {confirmInfo.message}
                </p>
                <div className="flex gap-2.5 mt-2 pt-2 border-t border-amber-900/10">
                  <button
                    type="button"
                    onClick={confirmInfo.onCancel}
                    className="flex-1 py-2.5 rounded-xl font-bold text-xs bg-gray-200 hover:bg-gray-300 text-gray-700 transition-all cursor-pointer"
                  >
                    {confirmInfo.cancelText || 'ยกเลิก'}
                  </button>
                  <button
                    type="button"
                    onClick={confirmInfo.onConfirm}
                    className={`flex-1 py-2.5 rounded-xl font-extrabold text-xs text-white shadow-md hover:shadow-lg transition-all cursor-pointer ${
                      confirmInfo.isDanger
                        ? 'bg-red-600 hover:bg-red-700'
                        : 'bg-[#8B4513] hover:bg-[#5D4037]'
                    }`}
                  >
                    {confirmInfo.confirmText || 'ตกลง'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      
      {/* Modal Components */}
      <NewMonthlyModal />
      <EditMonthlyModal />
      <MonthlyPaymentModal />
      <BulkRenewModal />
      <PreRenewalEditSubModal />
      <InvoicePreviewModal />
      <MonthlyPrintModal />
      <MonthlyMoveOutModal />
      <SlipPreviewModal />
      <MonthlyReceiptPreviewModal />
      <SettingsMgmtModal />
      <MonthlyDebtFollowUpModal />
    </div>
  );
}
