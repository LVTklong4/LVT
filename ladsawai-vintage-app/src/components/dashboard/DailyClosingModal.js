'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useFinance } from '@/context/FinanceContext';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { X, Lock, CheckCircle2, AlertTriangle, RefreshCw, DollarSign, Calendar, FileText, Check, ShieldCheck, Wallet, Printer, TrendingUp } from 'lucide-react';
import DailyClosingRemittancePrint from './DailyClosingRemittancePrint';
import { generateDailyClosingRemittanceHTML, printDailyRemittanceA4 } from '@/services/finance/dailyClosingPrintService';
import { BANK_ACCOUNTS } from '@/config/bankConfig';

function parseNum(val) {
  const n = parseFloat(val);
  return isNaN(n) ? 0 : n;
}

export default function DailyClosingModal({ isOpen, onClose, defaultDate }) {
  const { fetchDailySummary, saveDailyClosing, loading } = useFinance();
  const { adminUser } = useAuthAdmin();

  // Admin role check: Only admin can view and toggle advance cash inclusion
  const isAdmin = !adminUser || 
                  adminUser.role === 'Admin' || 
                  adminUser.role === 'SuperAdmin' || 
                  String(adminUser.role || '').toLowerCase().includes('admin');

  const [selectedDate, setSelectedDate] = useState(() => defaultDate || new Date().toISOString().split('T')[0]);
  const [closingType, setClosingType] = useState('market'); // 'market' | 'room'
  const [summary, setSummary] = useState(null);

  // Form states for closing
  const [floatAmount, setFloatAmount] = useState('0');
  const [countedCash, setCountedCash] = useState('');
  const [discrepancyNote, setDiscrepancyNote] = useState('');
  const [isSaved, setIsSaved] = useState(false);
  // Default to false: ไม่รวมยอดชำระหลังปิดยอดรอบก่อนในใบปิดยอดวันนี้ ถ้าติ๊กถึงจะรวมไปในรายการปิดยอด
  const [includePostClosing, setIncludePostClosing] = useState(false);
  const [showPostClosingDetails, setShowPostClosingDetails] = useState(false);
  // Alias for backward compatibility
  const includeAdvanceCash = includePostClosing;
  const setIncludeAdvanceCash = setIncludePostClosing;
  const showAdvanceDetails = showPostClosingDetails;
  const setShowAdvanceDetails = setShowPostClosingDetails;

  // Denominations state
  const [denominations, setDenominations] = useState({
    b1000: '',
    b500: '',
    b100: '',
    b50: '',
    b20: '',
    coins: ''
  });

  const handleDenomChange = (field, val) => {
    const next = { ...denominations, [field]: val };
    setDenominations(next);

    const sum = 
      (parseNum(next.b1000) * 1000) +
      (parseNum(next.b500) * 500) +
      (parseNum(next.b100) * 100) +
      (parseNum(next.b50) * 50) +
      (parseNum(next.b20) * 20) +
      parseNum(next.coins);

    setCountedCash(sum > 0 || val !== '' ? String(sum) : '');
  };

  // Load daily summary when date or modal state changes
  const loadData = useCallback(async (targetDate, targetType) => {
    const d = targetDate || selectedDate;
    const type = targetType || closingType;
    if (!d) return;
    const res = await fetchDailySummary(d, type);
    if (res) {
      setSummary(res);
      if (res.existingClosing) {
        setFloatAmount(String(res.existingClosing.float_amount || '0'));
        setCountedCash(String(res.existingClosing.counted_cash || ''));
        setDiscrepancyNote(res.existingClosing.discrepancy_note || '');
        const savedInclude = res.existingClosing?.summary?.includePostClosing ?? res.existingClosing?.summary?.includeAdvanceCash ?? res.existingClosing?.post_closing_included;
        if (typeof savedInclude === 'boolean') {
          setIncludePostClosing(savedInclude);
        } else if (res.existingClosing.discrepancy_note?.includes('รวมยอดชำระหลังปิดยอด') || res.existingClosing.discrepancy_note?.includes('รวมเงินสดรับล่วงหน้า')) {
          setIncludePostClosing(true);
        } else {
          setIncludePostClosing(false);
        }
        setIsSaved(true);
      } else {
        setFloatAmount(String(type === 'room' ? '0' : (res.suggestedFloat || '0')));
        setCountedCash('');
        setDiscrepancyNote('');
        setIncludePostClosing(false);
        setIsSaved(false);
      }
    }
  }, [selectedDate, closingType, fetchDailySummary]);

  const handleSwitchClosingType = (newType) => {
    if (newType === closingType) return;
    setClosingType(newType);
    setDenominations({ b1000: '', b500: '', b100: '', b50: '', b20: '', coins: '' });
    setCountedCash('');
    setDiscrepancyNote('');
    loadData(selectedDate, newType);
  };

  useEffect(() => {
    if (isOpen) {
      const target = defaultDate || new Date().toISOString().split('T')[0];
      loadData(target, closingType);
    }
  }, [isOpen, defaultDate, loadData, closingType]);

  if (!isOpen) return null;

  // Calculations
  const floatVal = parseNum(floatAmount);
  const cashIn = summary?.cashIn || 0;
  const cashOut = summary?.cashOut || 0;
  const transferIn = summary?.transferIn || 0;
  const transferOut = summary?.transferOut || 0;

  // Post-closing data (ทั้งเงินสด และ เงินโอน)
  const postClosing = summary?.postClosing || {
    cash: summary?.cashInAdvance || 0,
    transfer: 0,
    total: summary?.cashInAdvance || 0,
    items: summary?.advancePaymentItems || []
  };
  const hasPostClosing = postClosing.total > 0 || (postClosing.items && postClosing.items.length > 0);

  // Cash In calculation
  const effectiveCashIn = (isAdmin && includePostClosing && postClosing.cash > 0)
    ? (summary?.cashInToday !== undefined ? summary.cashInToday + postClosing.cash : cashIn)
    : (summary?.cashInToday !== undefined ? summary.cashInToday : Math.max(0, cashIn - postClosing.cash));

  // Transfer In calculation
  const effectiveTransferIn = (isAdmin && includePostClosing && postClosing.transfer > 0)
    ? (summary?.transferInToday !== undefined ? summary.transferInToday + postClosing.transfer : transferIn)
    : (summary?.transferInToday !== undefined ? summary.transferInToday : Math.max(0, transferIn - postClosing.transfer));

  // Expected Cash = Opening Float + Effective Cash In - Cash Out
  const expectedCashInDrawer = floatVal + effectiveCashIn - cashOut;

  // Counted Cash
  const countedCashVal = countedCash !== '' ? parseNum(countedCash) : null;

  // Shortage / Surplus = Counted Cash - Expected Cash
  const shortageSurplus = countedCashVal !== null ? countedCashVal - expectedCashInDrawer : 0;

  // Effective summary for reports & saving (excluding post-closing if not checked)
  const baseDailyCash = summary?.breakdown?.dailyStall?.cash || 0;
  const baseDailyTransfer = summary?.breakdown?.dailyStall?.transfer || 0;
  const adjustedDailyCash = (isAdmin && includePostClosing)
    ? baseDailyCash
    : Math.max(0, baseDailyCash - postClosing.cash);
  const adjustedDailyTransfer = (isAdmin && includePostClosing)
    ? baseDailyTransfer
    : Math.max(0, baseDailyTransfer - postClosing.transfer);

  const effectiveSummary = (!summary || (isAdmin && includePostClosing) || !hasPostClosing)
    ? {
        ...summary,
        cashIn: effectiveCashIn,
        transferIn: effectiveTransferIn,
        includePostClosing: isAdmin ? includePostClosing : false,
        includeAdvanceCash: isAdmin ? includePostClosing : false
      }
    : {
        ...summary,
        cashIn: effectiveCashIn,
        transferIn: effectiveTransferIn,
        includePostClosing: false,
        includeAdvanceCash: false,
        breakdown: {
          ...summary.breakdown,
          dailyStall: {
            ...summary.breakdown?.dailyStall,
            cash: adjustedDailyCash,
            transfer: adjustedDailyTransfer,
            total: adjustedDailyCash + adjustedDailyTransfer
          },
          totalIncome: {
            ...summary.breakdown?.totalIncome,
            cash: effectiveCashIn,
            transfer: effectiveTransferIn,
            total: effectiveCashIn + effectiveTransferIn
          }
        }
      };

  const displaySummary = effectiveSummary || summary;

  // Submission handler
  const handleSubmitClosing = async (e) => {
    e.preventDefault();
    if (countedCash === '') {
      alert('กรุณากรอกจำนวนเงินสดที่นับได้จริงปลายวัน');
      return;
    }

    let finalNote = discrepancyNote || '';
    if (isAdmin && hasPostClosing) {
      if (includePostClosing && !finalNote.includes('รวมยอดชำระหลังปิดยอด')) {
        const noteAppend = `*รวมยอดชำระหลังปิดยอดรอบก่อน ${postClosing.total.toLocaleString()} บ. (สด ${postClosing.cash.toLocaleString()} | โอน ${postClosing.transfer.toLocaleString()}) ในการปิดยอดนี้`;
        finalNote = finalNote ? `${finalNote} | ${noteAppend}` : noteAppend;
      } else if (!includePostClosing && !finalNote.includes('รับทราบยอดชำระหลังปิดยอด')) {
        const noteAppend = `*รับทราบยอดชำระหลังปิดยอดรอบก่อน ${postClosing.total.toLocaleString()} บ. (ไม่รวมในยอดปิดวันนี้และไม่ทบต่อ)`;
        finalNote = finalNote ? `${finalNote} | ${noteAppend}` : noteAppend;
      }
    }

    const isRoom = closingType === 'room';
    const payload = {
      date: selectedDate,
      closingType: closingType,
      status: 'CLOSED',
      floatAmount: floatVal,
      countedCash: countedCashVal,
      cashShortageSurplus: shortageSurplus,
      discrepancyNote: finalNote,
      summary: {
        ...(effectiveSummary || summary),
        closingType,
        includePostClosing: isAdmin ? includePostClosing : false,
        includeAdvanceCash: isAdmin ? includePostClosing : false
      },
      officer: adminUser?.name || 'Admin'
    };

    const res = await saveDailyClosing(payload);
    if (res.success) {
      setIsSaved(true);
      const title = isRoom 
        ? `บันทึกปิดยอดห้องเช่า (SCB นาย ทรงยศ) ประจำวันที่ ${selectedDate} เรียบร้อยแล้ว!` 
        : `บันทึกปิดยอดตลาด (KBANK) ประจำวันที่ ${selectedDate} เรียบร้อยแล้ว!`;
      alert(title);
    } else {
      alert('เกิดข้อผิดพลาดในการบันทึกปิดยอด: ' + (res.error?.message || 'ข้อผิดพลาดระบบ'));
    }
  };

  const handlePrintRemittance = () => {
    const sumData = effectiveSummary || summary;
    if (!sumData) {
      alert('ไม่พบข้อมูลการปิดยอดประจำวันสำหรับพิมพ์');
      return;
    }
    const html = generateDailyClosingRemittanceHTML({
      summary: sumData,
      selectedDate,
      floatVal,
      cashIn: effectiveCashIn,
      cashOut,
      expectedCashInDrawer,
      countedCashVal,
      shortageSurplus,
      denominations,
      discrepancyNote,
      officerName: adminUser?.name || 'Admin'
    });
    printDailyRemittanceA4(html);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 md:p-4 overflow-y-auto animate-fade-in print:static print:inset-auto print:p-0 print:bg-white print:backdrop-blur-none">
      <div className="print:hidden bg-white rounded-2xl shadow-2xl w-full max-w-4xl border-2 border-emerald-800 overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-900 to-teal-800 text-white px-5 py-3.5 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="Logo" className="w-10 h-10 object-contain bg-white/10 rounded-lg p-1 shrink-0" />
            <div>
              <h3 className="font-extrabold text-sm md:text-base leading-tight">
                สรุปและบันทึกปิดยอดประจำวัน (Daily Closing & Remittance)
              </h3>
              <p className="text-[10px] md:text-xs text-emerald-200 font-bold mt-0.5">
                กระทบยอดเงินสด เงินโอน คำนวณเงินทอน และออกใบนำส่งเงินประจำวัน
              </p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="p-1.5 hover:bg-white/10 rounded-full text-emerald-100 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Date Selector & Status Header */}
        <div className="bg-amber-50/60 p-4 border-b border-amber-200/60 flex flex-col sm:flex-row justify-between items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Calendar className="w-4 h-4 text-amber-800 shrink-0" />
            <span className="text-xs font-extrabold text-gray-700">เลือกวันที่ปิดยอด:</span>
            <input 
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="p-1.5 text-xs border border-amber-300 rounded-lg bg-white font-extrabold text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-sm"
            />
            <button
              onClick={loadData}
              className="p-1.5 bg-amber-800 text-white rounded-lg hover:bg-amber-900 transition-colors shadow cursor-pointer"
              title="คำนวณยอดใหม่"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintRemittance}
              className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              title="พิมพ์ใบนำส่งเงินประจำวัน (A4)"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์ใบนำส่งเงิน</span>
            </button>

            {isSaved ? (
              <span className="inline-flex items-center gap-1 px-3 py-1 bg-green-100 border border-green-300 text-green-800 rounded-full text-xs font-black">
                <ShieldCheck className="w-3.5 h-3.5 text-green-700" />
                ปิดยอดเรียบร้อยแล้ว (CLOSED)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-3 py-1 bg-amber-100 border border-amber-300 text-amber-900 rounded-full text-xs font-bold">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                ยังไม่ได้ลงบันทึกปิดยอด
              </span>
            )}
          </div>
        </div>

        {/* Session Selector (ตลาด KBANK vs ห้องเช่า SCB) */}
        <div className="bg-white px-5 pt-3 pb-2.5 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-gray-500 mr-1">เลือกประเภทการปิดยอด:</span>
            <button
              type="button"
              onClick={() => handleSwitchClosingType('market')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                closingType === 'market'
                  ? 'bg-emerald-800 text-white shadow-sm ring-2 ring-emerald-600/30'
                  : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
              }`}
            >
              <span>🏪 ตลาดทั่วไป (KBANK)</span>
              {closingType === 'market' && isSaved && (
                <span className="bg-emerald-500 text-white text-[9px] px-1.5 py-0.5 rounded-full font-bold">ปิดแล้ว</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSwitchClosingType('room')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                closingType === 'room'
                  ? 'bg-purple-800 text-white shadow-sm ring-2 ring-purple-600/30'
                  : 'bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200'
              }`}
            >
              <span>🏠 ห้องเช่า (SCB)</span>
              {summary?.roomStats?.count > 0 && closingType === 'market' && (
                <span className="bg-purple-600 text-white text-[9px] px-1.5 py-0.5 rounded-full font-bold">
                  มี {summary.roomStats.count} รายการ ({summary.roomStats.total.toLocaleString()} ฿)
                </span>
              )}
              {closingType === 'room' && isSaved && (
                <span className="bg-purple-400 text-white text-[9px] px-1.5 py-0.5 rounded-full font-bold">ปิดแล้ว</span>
              )}
            </button>
          </div>

          <div className="text-[11px] font-bold text-gray-600 flex items-center gap-1.5">
            {closingType === 'room' ? (
              <span className="text-purple-900 bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-md">
                บัญชีเป้าหมาย: <strong>ไทยพาณิชย์ 429-233518-4 (นาย ทรงยศ ขอจุลช้วน)</strong>
              </span>
            ) : (
              <span className="text-emerald-900 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
                บัญชีเป้าหมาย: <strong>กสิกรไทย 204-1-25235-1 (บจก.เดอะเบสพัฒนาและธุรกิจ)</strong>
              </span>
            )}
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 overflow-y-auto flex flex-col gap-6">
          
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2">
              <RefreshCw className="w-8 h-8 text-emerald-800 animate-spin" />
              <span className="text-xs font-bold text-emerald-900">กำลังคำนวณและกระทบยอดเงินสดประจำวัน...</span>
            </div>
          ) : summary ? (
            <>
              {/* Category Breakdown Table */}
              <div className="flex flex-col gap-2">
                <h4 className="text-xs font-extrabold text-gray-800 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-emerald-800" /> 1. สรุปรายรับแยกตามหมวดหมู่ประจำวัน
                </h4>

                <div className="border border-gray-200 rounded-xl overflow-hidden shadow-xs">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-emerald-800 text-white font-bold">
                      <tr>
                        <th className="p-2.5">หมวดหมู่รายรับ</th>
                        <th className="p-2.5 text-right bg-emerald-900/40">💵 เงินสด</th>
                        <th className="p-2.5 text-right bg-blue-900/40">💳 โอนเงิน</th>
                        <th className="p-2.5 text-right bg-emerald-950/60 font-black">ยอดรวมสุทธิ (บาท)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y bg-white font-semibold text-gray-700">
                      {closingType === 'room' ? (
                        <>
                          <tr>
                            <td className="p-2.5 flex items-center gap-1.5 font-bold text-purple-900">🏠 ค่าเช่าห้องพัก / สัญญาห้องเช่า</td>
                            <td className="p-2.5 text-right text-emerald-700">
                              {(displaySummary.breakdown?.monthly?.cash ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right text-purple-700 font-bold">
                              {(displaySummary.breakdown?.monthly?.transfer ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right font-extrabold text-purple-950">
                              {(displaySummary.breakdown?.monthly?.total ?? displaySummary.monthlyIncome ?? 0).toLocaleString()} ฿
                            </td>
                          </tr>
                          <tr>
                            <td className="p-2.5 flex items-center gap-1.5 text-gray-700">📥 รายรับอื่นๆ เฉพาะห้องเช่า</td>
                            <td className="p-2.5 text-right text-emerald-700">
                              {(displaySummary.breakdown?.otherIncome?.cash ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right text-purple-700 font-bold">
                              {(displaySummary.breakdown?.otherIncome?.transfer ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right font-extrabold text-purple-950">
                              {(displaySummary.breakdown?.otherIncome?.total ?? displaySummary.otherIncome ?? 0).toLocaleString()} ฿
                            </td>
                          </tr>
                        </>
                      ) : (
                        <>
                          <tr>
                            <td className="p-2.5 flex items-center gap-1.5">🏷️ ค่าจองแผงรายวัน (Daily Stalls)</td>
                            <td className="p-2.5 text-right text-emerald-700">
                              {(displaySummary.breakdown?.dailyStall?.cash ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right text-blue-700">
                              {(displaySummary.breakdown?.dailyStall?.transfer ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right font-extrabold text-emerald-900">
                              {(displaySummary.breakdown?.dailyStall?.total ?? displaySummary.dailyStallIncome ?? 0).toLocaleString()} ฿
                            </td>
                          </tr>
                          <tr>
                            <td className="p-2.5 flex items-center gap-1.5">📅 ค่างวดรายเดือนแผงค้า (Monthly Stalls)</td>
                            <td className="p-2.5 text-right text-emerald-700">
                              {(displaySummary.breakdown?.monthly?.cash ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right text-blue-700">
                              {(displaySummary.breakdown?.monthly?.transfer ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right font-extrabold text-emerald-900">
                              {(displaySummary.breakdown?.monthly?.total ?? displaySummary.monthlyIncome ?? 0).toLocaleString()} ฿
                            </td>
                          </tr>
                          <tr>
                            <td className="p-2.5 flex items-center gap-1.5">⛺ บัตรตั๋ว & ค่าไฟคลองถม (KlongThom)</td>
                            <td className="p-2.5 text-right text-emerald-700">
                              {(displaySummary.breakdown?.klongthom?.cash ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right text-blue-700">
                              {(displaySummary.breakdown?.klongthom?.transfer ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right font-extrabold text-emerald-900">
                              {(displaySummary.breakdown?.klongthom?.total ?? displaySummary.klongthomIncome ?? 0).toLocaleString()} ฿
                            </td>
                          </tr>
                          <tr>
                            <td className="p-2.5 flex items-center gap-1.5">📦 ค่าบริการฝากของ (Storage)</td>
                            <td className="p-2.5 text-right text-emerald-700">
                              {(displaySummary.breakdown?.storage?.cash ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right text-blue-700">
                              {(displaySummary.breakdown?.storage?.transfer ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right font-extrabold text-emerald-900">
                              {(displaySummary.breakdown?.storage?.total ?? displaySummary.storageIncome ?? 0).toLocaleString()} ฿
                            </td>
                          </tr>
                          <tr>
                            <td className="p-2.5 flex items-center gap-1.5">📥 รายรับอื่นๆ ตลาด (Other Income)</td>
                            <td className="p-2.5 text-right text-emerald-700">
                              {(displaySummary.breakdown?.otherIncome?.cash ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right text-blue-700">
                              {(displaySummary.breakdown?.otherIncome?.transfer ?? 0).toLocaleString()} ฿
                            </td>
                            <td className="p-2.5 text-right font-extrabold text-emerald-900">
                              {(displaySummary.breakdown?.otherIncome?.total ?? displaySummary.otherIncome ?? 0).toLocaleString()} ฿
                            </td>
                          </tr>
                        </>
                      )}
                      {displaySummary.carryForward && displaySummary.carryForward.total !== 0 && (
                        <tr className="bg-amber-50/80 border-y border-amber-200">
                          <td className="p-2.5 flex items-center gap-1.5 font-bold text-amber-900">
                            🔄 ยอดยกมาจากวันก่อนหน้าที่ยังไม่ได้ปิดรอบ (Carry-Forward)
                          </td>
                          <td className="p-2.5 text-right font-bold text-amber-800">
                            {(displaySummary.carryForward.cash ?? 0).toLocaleString()} ฿
                          </td>
                          <td className="p-2.5 text-right font-bold text-blue-700">
                            {(displaySummary.carryForward.transfer ?? 0).toLocaleString()} ฿
                          </td>
                          <td className="p-2.5 text-right font-extrabold text-amber-950">
                            {(displaySummary.carryForward.total ?? 0).toLocaleString()} ฿
                          </td>
                        </tr>
                      )}
                      <tr className="bg-emerald-50/70 font-black">
                        <td className="p-2.5 text-emerald-950">รวมรายรับทั้งหมด (Total Income)</td>
                        <td className="p-2.5 text-right text-emerald-800 font-extrabold">
                          {(displaySummary.breakdown?.totalIncome?.cash ?? displaySummary.cashIn ?? 0).toLocaleString()} ฿
                        </td>
                        <td className="p-2.5 text-right text-blue-800 font-extrabold">
                          {(displaySummary.breakdown?.totalIncome?.transfer ?? displaySummary.transferIn ?? 0).toLocaleString()} ฿
                        </td>
                        <td className="p-2.5 text-right text-emerald-950 font-black text-sm">
                          {(displaySummary.breakdown?.totalIncome?.total ?? displaySummary.totalIncome ?? 0).toLocaleString()} ฿
                        </td>
                      </tr>
                      <tr className="bg-red-50/60 font-black text-red-950">
                        <td className="p-2.5">หัก: รายจ่ายประจำวัน (Total Expenses)</td>
                        <td className="p-2.5 text-right text-red-700 font-bold">
                          -{(displaySummary.breakdown?.expenses?.cash ?? displaySummary.cashOut ?? 0).toLocaleString()} ฿
                        </td>
                        <td className="p-2.5 text-right text-red-700 font-bold">
                          -{(displaySummary.breakdown?.expenses?.transfer ?? displaySummary.transferOut ?? 0).toLocaleString()} ฿
                        </td>
                        <td className="p-2.5 text-right text-red-950 font-black text-sm">
                          -{(displaySummary.breakdown?.expenses?.total ?? displaySummary.totalExpenses ?? 0).toLocaleString()} ฿
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Ad-hoc Income Itemization (if any) */}
              {summary.adHocIncomeItems && summary.adHocIncomeItems.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h4 className="text-xs font-extrabold text-emerald-950 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-emerald-700" /> 📥 รายการแจกแจงรายรับเฉพาะกิจ / เบ็ดเตล็ด ({summary.adHocIncomeItems.length} รายการ)
                    </span>
                    <span className="text-xs font-black text-emerald-700">
                      รวม +{(summary.adHocIncomeItems.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0)).toLocaleString()} ฿
                    </span>
                  </h4>
                  <div className="border border-emerald-200 rounded-xl overflow-hidden shadow-xs">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-emerald-800 text-white font-bold">
                        <tr>
                          <th className="p-2 w-10 text-center">#</th>
                          <th className="p-2">รายการ / คำอธิบาย</th>
                          <th className="p-2">หมวดหมู่</th>
                          <th className="p-2 text-center">ช่องทาง</th>
                          <th className="p-2 text-right">จำนวนเงิน (บาท)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-100 bg-white font-medium text-gray-700">
                        {summary.adHocIncomeItems.map((item, idx) => (
                          <tr key={item.id || idx} className="hover:bg-emerald-50/30">
                            <td className="p-2 text-center text-gray-400 font-bold">{idx + 1}</td>
                            <td className="p-2 font-bold text-gray-800">{item.description}</td>
                            <td className="p-2 text-gray-500">{item.category}</td>
                            <td className="p-2 text-center">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                item.method?.includes('สด') ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                              }`}>
                                {item.method}
                              </span>
                            </td>
                            <td className="p-2 text-right font-black text-emerald-700">
                              +{(parseFloat(item.amount) || 0).toLocaleString()} ฿
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Daily Expense Itemization (if any) */}
              {summary.expenseItems && summary.expenseItems.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h4 className="text-xs font-extrabold text-red-950 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      📤 รายการรายจ่ายประจำวัน ({summary.expenseItems.length} รายการ)
                    </span>
                    <span className="text-xs font-black text-red-700">
                      รวม -{summary.totalExpenses.toLocaleString()} ฿
                    </span>
                  </h4>
                  <div className="border border-red-200 rounded-xl overflow-hidden shadow-xs">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-red-800 text-white font-bold">
                        <tr>
                          <th className="p-2 w-10 text-center">#</th>
                          <th className="p-2">รายการ / คำอธิบาย</th>
                          <th className="p-2">หมวดหมู่</th>
                          <th className="p-2 text-center">ช่องทาง</th>
                          <th className="p-2 text-right">จำนวนเงิน (บาท)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-red-100 bg-white font-medium text-gray-700">
                        {summary.expenseItems.map((item, idx) => (
                          <tr key={item.id || idx} className="hover:bg-red-50/30">
                            <td className="p-2 text-center text-gray-400 font-bold">{idx + 1}</td>
                            <td className="p-2 font-bold text-gray-800">{item.description}</td>
                            <td className="p-2 text-gray-500">{item.category}</td>
                            <td className="p-2 text-center">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                item.method === 'เงินสด' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                              }`}>
                                {item.method}
                              </span>
                            </td>
                            <td className="p-2 text-right font-black text-red-700">
                              -{item.amount.toLocaleString()} ฿
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Cash vs Transfer Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Cash Summary */}
                <div className="bg-emerald-50/40 border-2 border-emerald-300/80 rounded-xl p-4 flex flex-col gap-2">
                  <span className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-emerald-700" /> สรุปกระแสเงินสด (Cash Stream)
                  </span>
                  <div className="flex justify-between items-center text-xs font-bold text-gray-600 border-b pb-1.5">
                    <span>เงินสดรับรวมที่นำมาปิดยอด:</span>
                    <span className="text-emerald-700 font-extrabold">+{effectiveCashIn.toLocaleString()} ฿</span>
                  </div>

                  {isAdmin && hasPostClosing && (
                    <div className="bg-amber-100/70 border border-amber-300 rounded-lg p-2.5 flex flex-col gap-1.5 text-[11px] my-1">
                      <div className="flex justify-between items-center font-bold text-emerald-900">
                        <span>🟢 เงินสดรับจริงในกะวันนี้:</span>
                        <span className="font-black text-emerald-800">+{(summary?.cashInToday || 0).toLocaleString()} ฿</span>
                      </div>

                      <div className="flex justify-between items-center font-bold text-amber-950 pt-1 border-t border-amber-200/80">
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={includePostClosing}
                            onChange={(e) => setIncludePostClosing(e.target.checked)}
                            className="w-4 h-4 accent-amber-800 rounded cursor-pointer shrink-0"
                          />
                          <span>⏳ ยอดชำระหลังปิดยอดรอบก่อน:</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <span className="font-black text-amber-900">+{postClosing.total.toLocaleString()} ฿</span>
                          <button
                            type="button"
                            onClick={() => setShowPostClosingDetails(!showPostClosingDetails)}
                            className="text-[10px] text-amber-800 underline hover:text-amber-950 font-bold cursor-pointer"
                          >
                            {showPostClosingDetails ? 'ซ่อน' : `ดู ${postClosing.items?.length || 0} รายการ`}
                          </button>
                        </div>
                      </div>

                      <div className="flex justify-between items-center text-[10px] text-amber-900 font-semibold pl-6">
                        <span>💵 เงินสด: {postClosing.cash.toLocaleString()} ฿ | 📱 โอน: {postClosing.transfer.toLocaleString()} ฿</span>
                      </div>

                      <div className="flex justify-between items-center text-[10px] pl-6 pt-0.5">
                        <span>
                          {includePostClosing ? (
                            <span className="text-emerald-800 font-bold">✓ ติ๊กเลือกแล้ว: นำยอดชำระหลังปิดยอดรอบก่อนมารวมในใบปิดยอดวันนี้</span>
                          ) : (
                            <span className="text-amber-900 font-bold">✗ ไม่ติ๊ก: ไม่รวมในใบปิดยอด (ถือว่ารับทราบแล้ว เมื่อปิดยอดจะไม่นำไปทบต่อ)</span>
                          )}
                        </span>
                        <span className="text-amber-700 font-extrabold text-[9px] bg-amber-200/60 px-1.5 py-0.5 rounded border border-amber-300">เฉพาะแอดมิน</span>
                      </div>

                      {showPostClosingDetails && postClosing.items?.length > 0 && (
                        <div className="mt-1 max-h-36 overflow-y-auto bg-white/95 rounded border border-amber-200 p-1.5 text-[10px]">
                          <table className="w-full text-left">
                            <thead>
                              <tr className="border-b text-gray-500 font-bold">
                                <th className="p-1">ล็อค</th>
                                <th className="p-1">ผู้ค้า</th>
                                <th className="p-1">ช่องทาง</th>
                                <th className="p-1">วัน-เวลาชำระ</th>
                                <th className="p-1 text-right">ยอดเงิน</th>
                              </tr>
                            </thead>
                            <tbody>
                              {postClosing.items.map((it, idx) => (
                                <tr key={it.id || idx} className="border-b border-gray-100 hover:bg-amber-50/50">
                                  <td className="p-1 font-bold text-gray-800">{it.stall}</td>
                                  <td className="p-1 text-gray-700">{it.booker}</td>
                                  <td className="p-1">
                                    {it.cash > 0 && it.transfer > 0 ? (
                                      <span className="px-1 py-0.5 rounded text-[9px] bg-purple-100 text-purple-800 font-bold">สด+โอน</span>
                                    ) : it.cash > 0 ? (
                                      <span className="px-1 py-0.5 rounded text-[9px] bg-emerald-100 text-emerald-800 font-bold">เงินสด</span>
                                    ) : (
                                      <span className="px-1 py-0.5 rounded text-[9px] bg-blue-100 text-blue-800 font-bold">โอนเงิน</span>
                                    )}
                                  </td>
                                  <td className="p-1 text-gray-500">
                                    {it.payTimestamp ? new Date(it.payTimestamp).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : it.payDate}
                                  </td>
                                  <td className="p-1 text-right font-bold text-emerald-800">
                                    +{it.amount.toLocaleString()} ฿
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex justify-between items-center text-xs font-bold text-gray-600 border-b pb-1.5">
                    <span>เงินสดจ่ายรวม (Cash Out):</span>
                    <span className="text-red-600">-{summary.cashOut.toLocaleString()} ฿</span>
                  </div>
                  <div className="flex justify-between items-center text-xs font-black text-emerald-950 pt-1">
                    <span>เงินสดสุทธิรับเข้า (Net Cash):</span>
                    <span className="text-sm font-black text-emerald-800">
                      {(effectiveCashIn - summary.cashOut).toLocaleString()} ฿
                    </span>
                  </div>
                </div>

                {/* Transfer Summary */}
                <div className={`border-2 rounded-xl p-4 flex flex-col gap-2 ${
                  closingType === 'room' ? 'bg-purple-50/50 border-purple-300' : 'bg-blue-50/40 border-blue-300/80'
                }`}>
                  <div className="flex items-center justify-between border-b pb-1.5">
                    <span className={`text-xs font-extrabold flex items-center gap-1.5 ${
                      closingType === 'room' ? 'text-purple-900' : 'text-blue-900'
                    }`}>
                      <DollarSign className={`w-4 h-4 ${closingType === 'room' ? 'text-purple-700' : 'text-blue-700'}`} />
                      {closingType === 'room'
                        ? 'สรุปเงินโอนห้องเช่า (SCB ไทยพาณิชย์)'
                        : 'สรุปเงินโอนตลาด (KBANK กสิกรไทย)'}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      closingType === 'room' ? 'bg-purple-200 text-purple-900' : 'bg-blue-200 text-blue-900'
                    }`}>
                      {closingType === 'room' ? '429-233518-4 (คุณทรงยศ)' : '204-1-25235-1 (บจก.เดอะเบสฯ)'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-xs font-bold text-gray-600 border-b pb-1.5">
                    <span>เงินโอนรับจริงในกะวันนี้:</span>
                    <span className={closingType === 'room' ? 'text-purple-700' : 'text-blue-700'}>
                      +{(summary?.transferInToday !== undefined ? summary.transferInToday : summary?.transferIn || 0).toLocaleString()} ฿
                    </span>
                  </div>
                  {isAdmin && includePostClosing && postClosing.transfer > 0 && (
                    <div className="flex justify-between items-center text-xs font-bold text-blue-900 bg-blue-100/60 p-1.5 rounded border border-blue-200">
                      <span>+ รวมเงินโอนหลังปิดยอดรอบก่อน:</span>
                      <span className="text-blue-800 font-extrabold">+{postClosing.transfer.toLocaleString()} ฿</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center text-xs font-bold text-gray-600 border-b pb-1.5">
                    <span>เงินโอนรับรวมที่นำมาปิดยอด:</span>
                    <span className={`${closingType === 'room' ? 'text-purple-800' : 'text-blue-800'} font-black`}>
                      +{effectiveTransferIn.toLocaleString()} ฿
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-xs font-bold text-gray-600 border-b pb-1.5">
                    <span>เงินโอนจ่ายรวม (Transfer Out):</span>
                    <span className="text-red-600">-{summary.transferOut.toLocaleString()} ฿</span>
                  </div>
                  <div className={`flex justify-between items-center text-xs font-black pt-1 ${
                    closingType === 'room' ? 'text-purple-950' : 'text-blue-950'
                  }`}>
                    <span>เงินโอนสุทธิ (Net Transfer):</span>
                    <span className={`text-sm font-black ${closingType === 'room' ? 'text-purple-800' : 'text-blue-800'}`}>
                      {(effectiveTransferIn - summary.transferOut).toLocaleString()} ฿
                    </span>
                  </div>
                </div>
              </div>

              {/* Float Money & Reconciliation Form */}
              <form onSubmit={handleSubmitClosing} className="bg-gradient-to-br from-amber-50/70 to-orange-50/40 border-2 border-amber-300 rounded-xl p-5 flex flex-col gap-4">
                <h4 className="text-xs font-extrabold text-amber-950 border-b border-amber-200 pb-2 flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-amber-800" /> 2. การกระทบยอดเงินสดปลายวันและตรวจนับธนบัตร
                </h4>

                {/* Denomination Counter Card */}
                <div className="bg-white/90 p-3.5 border border-amber-300 rounded-xl flex flex-col gap-2 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-amber-200 pb-1.5 gap-1">
                    <span className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                      💵 ตารางตรวจนับธนบัตรและเหรียญ (Cash Denomination Sheet)
                    </span>
                    <span className="text-[10px] text-gray-500 font-medium">
                      กรอกจำนวนฉบับ ระบบคำนวณเงินสดนับได้ให้อัตโนมัติ
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-1">
                    {[
                      { key: 'b1000', label: '1,000 ฿', mult: 1000 },
                      { key: 'b500', label: '500 ฿', mult: 500 },
                      { key: 'b100', label: '100 ฿', mult: 100 },
                      { key: 'b50', label: '50 ฿', mult: 50 },
                      { key: 'b20', label: '20 ฿', mult: 20 },
                      { key: 'coins', label: 'เหรียญรวม', mult: 1, isCoin: true }
                    ].map((d) => (
                      <div key={d.key} className="flex flex-col gap-1 bg-amber-50/50 p-2 rounded-lg border border-amber-200/70">
                        <div className="flex justify-between items-center text-[10px] font-bold text-amber-900">
                          <span>{d.label}</span>
                          <span className="text-[9px] text-gray-400">{d.isCoin ? 'บาท' : 'ใบ'}</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          value={denominations[d.key]}
                          onChange={(e) => handleDenomChange(d.key, e.target.value)}
                          placeholder="0"
                          className="p-1.5 border border-amber-300 rounded text-center text-xs bg-white font-bold text-gray-800 focus:ring-1 focus:ring-amber-500"
                        />
                        <span className="text-[9px] text-right text-amber-800 font-semibold truncate">
                          {((parseNum(denominations[d.key]) * d.mult) || 0).toLocaleString()} ฿
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Float Money */}
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-extrabold text-gray-700">
                      1. เงินทอนเริ่มต้น (Float Money)
                    </label>
                    <input 
                      type="number"
                      value={floatAmount}
                      onChange={(e) => setFloatAmount(e.target.value)}
                      placeholder="0"
                      min="0"
                      step="any"
                      className="p-2 border border-amber-300 rounded-lg text-xs bg-white font-extrabold text-center text-gray-800 focus:ring-2 focus:ring-amber-500 shadow-xs"
                    />
                    <span className="text-[9px] text-gray-400 font-semibold">ยอดเงินทอนที่มอบให้ประจำวัน</span>
                  </div>

                  {/* Expected Cash */}
                  <div className="flex flex-col gap-1 bg-amber-100/60 p-2.5 rounded-lg border border-amber-200">
                    <span className="text-[10px] font-extrabold text-amber-900">
                      2. เงินสดที่ควรมีในลิ้นชัก
                    </span>
                    <strong className="text-base font-black text-amber-900 text-center my-auto">
                      {expectedCashInDrawer.toLocaleString()} ฿
                    </strong>
                    <span className="text-[9px] text-amber-700 text-center font-semibold">
                      (เงินทอน {floatVal.toLocaleString()} + สดรับ {effectiveCashIn.toLocaleString()} - สดจ่าย {cashOut.toLocaleString()})
                      {isAdmin && hasPostClosing && !includePostClosing && (
                        <span className="block text-emerald-800 font-bold">*นับเฉพาะสดรับกะวันนี้ {(summary?.cashInToday || 0).toLocaleString()} ฿ (ไม่รวมยอดหลังปิดรอบก่อน)</span>
                      )}
                      {isAdmin && hasPostClosing && includePostClosing && (
                        <span className="block text-amber-900 font-bold">*รวมเงินสดหลังปิดยอดรอบก่อน {postClosing.cash.toLocaleString()} ฿ ในการปิดยอดนี้</span>
                      )}
                    </span>
                  </div>

                  {/* Counted Cash */}
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-extrabold text-emerald-950">
                      3. เงินสดที่นับได้จริง (Counted Cash) *
                    </label>
                    <input 
                      type="number"
                      value={countedCash}
                      onChange={(e) => setCountedCash(e.target.value)}
                      placeholder="0.00"
                      min="0"
                      step="any"
                      required
                      className="p-2 border-2 border-emerald-600 rounded-lg text-xs bg-white font-black text-center text-emerald-900 focus:ring-2 focus:ring-emerald-500 shadow-xs text-sm"
                    />
                    <span className="text-[9px] text-gray-500 font-semibold">ยอดรวมจากตารางนับ หรือ พิมพ์แก้ไขตรงนี้</span>
                  </div>
                </div>

                {/* Discrepancy Status Card */}
                {countedCash !== '' && (
                  <div className={`p-3.5 rounded-xl border-2 flex items-center justify-between transition-all ${
                    shortageSurplus === 0 
                      ? 'bg-emerald-100/70 border-emerald-400 text-emerald-950'
                      : shortageSurplus < 0
                      ? 'bg-red-100/70 border-red-400 text-red-950'
                      : 'bg-blue-100/70 border-blue-400 text-blue-950'
                  }`}>
                    <div className="flex items-center gap-2">
                      {shortageSurplus === 0 ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                      ) : shortageSurplus < 0 ? (
                        <AlertTriangle className="w-5 h-5 text-red-700 shrink-0" />
                      ) : (
                        <Check className="w-5 h-5 text-blue-700 shrink-0" />
                      )}
                      <div>
                        <strong className="text-xs font-black block">
                          {shortageSurplus === 0 
                            ? 'ยอดเงินสดตรงกัน 100% (No Discrepancy)'
                            : shortageSurplus < 0
                            ? `⚠️ เงินสดขาดจำนวน (Shortage): ${Math.abs(shortageSurplus).toLocaleString()} บาท`
                            : `ℹ️ เงินสดเกินจำนวน (Surplus): +${shortageSurplus.toLocaleString()} บาท`
                          }
                        </strong>
                        <span className="text-[10px] font-semibold opacity-80">
                          {shortageSurplus === 0 ? 'ยอดเงินสดที่นับได้ตรงกับที่ระบบคำนวณพอดี' : 'รบกวนระบุสาเหตุเงินขาด/เกินในช่องหมายเหตุด้านล่าง'}
                        </span>
                      </div>
                    </div>

                    <span className={`text-base md:text-lg font-black ${
                      shortageSurplus === 0 ? 'text-emerald-800' : shortageSurplus < 0 ? 'text-red-700' : 'text-blue-800'
                    }`}>
                      {shortageSurplus > 0 ? '+' : ''}{shortageSurplus.toLocaleString()} ฿
                    </span>
                  </div>
                )}

                {/* Discrepancy Note */}
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-gray-700">หมายเหตุ / คำอธิบายการปิดยอด</label>
                  <textarea 
                    value={discrepancyNote}
                    onChange={(e) => setDiscrepancyNote(e.target.value)}
                    placeholder="เช่น ทอนเงินผิด 20 บาท หรือ โอนค่าบริการส่วนต่างเพิ่มเติม..."
                    rows={2}
                    className="p-2 border border-amber-300 rounded-lg text-xs bg-white focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                {/* Submit Action */}
                <button
                  type="submit"
                  disabled={loading}
                  className={`w-full py-3 text-white rounded-xl text-xs font-extrabold shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mt-1 ${
                    closingType === 'room'
                      ? 'bg-gradient-to-r from-purple-800 to-indigo-800 hover:from-purple-900 hover:to-indigo-900'
                      : 'bg-gradient-to-r from-emerald-800 to-teal-800 hover:from-emerald-900 hover:to-teal-900'
                  }`}
                >
                  {isSaved ? <CheckCircle2 className="w-4 h-4 text-white" /> : <Lock className="w-4 h-4 text-white" />}
                  <span>
                    {closingType === 'room'
                      ? (isSaved ? 'อัปเดตบันทึกปิดยอดห้องเช่า (SCB)' : 'ยืนยันบันทึกปิดยอดห้องเช่า (Submit Room Closing)')
                      : (isSaved ? 'อัปเดตบันทึกปิดยอดตลาด (KBANK)' : 'ยืนยันบันทึกปิดยอดตลาดประจำวัน (Submit Market Closing)')}
                  </span>
                </button>

              </form>
            </>
          ) : (
            <div className="py-12 text-center text-gray-400 font-bold text-xs">
              ไม่สามารถดึงข้อมูลสรุปการเงินของวันที่เลือกได้
            </div>
          )}

        </div>

      </div>

      {/* 🖨️ PRINTABLE REMITTANCE FORM A4 (Only visible during print) */}
      <DailyClosingRemittancePrint
        summary={effectiveSummary || summary}
        selectedDate={selectedDate}
        floatVal={floatVal}
        cashIn={effectiveCashIn}
        cashOut={cashOut}
        expectedCashInDrawer={expectedCashInDrawer}
        countedCashVal={countedCashVal}
        shortageSurplus={shortageSurplus}
        denominations={denominations}
        discrepancyNote={discrepancyNote}
      />


    </div>
  );
}
