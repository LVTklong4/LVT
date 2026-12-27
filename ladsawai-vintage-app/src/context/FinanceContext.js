'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { authFetch } from '@/lib/authFetch';
import { cleanupExpiredReceipts } from '@/services/storage/receiptCleanupService';

const TXN_LEDGER_COLS = 'id, booking_ref, date, category, description, total_amount, method, note, officer, timestamp, created_at, stall_amt, elec_amt, storage_amt, bill_type, closing_id';

async function runTxnSelectWithFallback(buildQuery) {
  const res = await buildQuery(TXN_LEDGER_COLS);
  if (res?.error) {
    console.warn('Transactions slim select failed, falling back to select(*):', res.error.message);
    return buildQuery('*');
  }
  return res;
}

const FinanceContext = createContext();

// Helper: Parse single or split payment methods into cash and transfer amounts
export function parsePaymentBreakdown(methodStr, totalAmount = 0) {
  const str = String(methodStr || '').trim();
  const amt = parseFloat(totalAmount) || 0;

  if (!str) {
    return { cash: 0, transfer: amt, isDiscount: false };
  }

  if (str.includes('ส่วนลด') || str.toLowerCase().includes('discount')) {
    return { cash: 0, transfer: 0, discount: amt, isDiscount: true };
  }

  if (str.includes('+') || str.includes(':')) {
    let parsedCash = 0;
    let parsedTransfer = 0;
    const parts = str.split('+');

    parts.forEach(p => {
      const seg = p.trim();
      if (seg.includes(':')) {
        const [methodName, valStr] = seg.split(':');
        const val = parseFloat(valStr) || 0;
        const mLow = (methodName || '').trim().toLowerCase();
        if (mLow.includes('สด') || mLow.includes('cash')) {
          parsedCash += val;
        } else {
          parsedTransfer += val;
        }
      } else {
        const segLow = seg.toLowerCase();
        if (segLow.includes('สด') || segLow.includes('cash')) {
          parsedCash += amt;
        } else {
          parsedTransfer += amt;
        }
      }
    });

    return { cash: parsedCash, transfer: parsedTransfer, isDiscount: false };
  }

  const lower = str.toLowerCase();
  if (lower.includes('สด') || lower.includes('cash')) {
    return { cash: amt, transfer: 0, isDiscount: false };
  }

  return { cash: 0, transfer: amt, isDiscount: false };
}

// Helper: Extract Bangkok date string YYYY-MM-DD from timestamp/ISO string
export function getPaymentDateStr(isoStr) {
  if (!isoStr) return '';
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return String(isoStr).slice(0, 10);
    return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
  } catch (e) {
    return String(isoStr).slice(0, 10);
  }
}

export function FinanceProvider({ children }) {
  const [incomeList, setIncomeList] = useState([]);
  const [expenseList, setExpenseList] = useState([]);
  const [dailyClosingData, setDailyClosingData] = useState(null);
  const [closedDates, setClosedDates] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [confirmInfo, setConfirmInfo] = useState(null);

  const showConfirm = useCallback(({ title = 'ยืนยันการทำรายการ', message, confirmText = 'ตกลง', cancelText = 'ยกเลิก', isDanger = false }) => {
    return new Promise((resolve) => {
      setConfirmInfo({
        title,
        message,
        confirmText,
        cancelText,
        isDanger,
        onConfirm: () => {
          setConfirmInfo(null);
          resolve(true);
        },
        onCancel: () => {
          setConfirmInfo(null);
          resolve(false);
        }
      });
    });
  }, []);

  // Check if a date is closed/frozen
  const isDateClosed = useCallback((targetDate) => {
    if (!targetDate) return false;
    return closedDates.has(targetDate);
  }, [closedDates]);

  // Fetch all transactions from transactions table (and fallback to other_income/expenses)
  const fetchFinanceData = useCallback(async (filters = {}) => {
    setLoading(true);
    try {
      // 0. Fetch closed dates strictly from Supabase via server API (fallback to direct query)
      try {
        let closings = null;
        try {
          const apiRes = await authFetch('/api/finance/daily-closing');
          if (apiRes.ok) {
            const json = await apiRes.json();
            if (json.success && Array.isArray(json.data)) closings = json.data;
          }
        } catch (_) {}
        if (!closings) {
          const { data } = await supabase.from('daily_closings').select('date, status');
          closings = data || [];
        }
        const cSet = new Set();
        closings.forEach(c => {
          if (c.status === 'CLOSED' && c.date) cSet.add(c.date);
        });
        setClosedDates(cSet);
      } catch (err) {
        console.warn('Could not fetch daily closings:', err);
      }

      // 1. Fetch from unified transactions table (exclude heavy slip_url blobs, with automatic fallback)
      const dateMode = filters.dateFilterType || 'marketDate';
      const { data: allTxns, error: txnErr } = await runTxnSelectWithFallback((cols) => {
        let q = supabase.from('transactions').select(cols).order('date', { ascending: false }).order('timestamp', { ascending: false });
        if (dateMode === 'paymentDate') {
          if (filters.startDate) q = q.gte('timestamp', `${filters.startDate}T00:00:00.000Z`);
          if (filters.endDate) q = q.lte('timestamp', `${filters.endDate}T23:59:59.999Z`);
        } else {
          if (filters.startDate) q = q.gte('date', filters.startDate);
          if (filters.endDate) q = q.lte('date', filters.endDate);
        }
        if (!filters.startDate && !filters.endDate) {
          q = q.limit(300);
        }
        return q;
      });
      if (txnErr) {
        console.error('Error fetching transactions:', txnErr);
      }
      
      const incList = [];
      const expList = [];

      allTxns?.forEach(t => {
        const isExp = t.bill_type === 'รายจ่าย' || t.bill_type === 'expenses' || t.type === 'รายจ่าย' || t.category?.includes('จ่าย') || t.category?.includes('ค่าจ้าง') || t.category?.includes('ค่าซ่อม');
        const amt = parseFloat(t.total_amount || t.amount || 0);
        const rawMethod = t.payment_method || t.method || 'โอนเงิน';
        const breakdown = parsePaymentBreakdown(rawMethod, amt);
        const payTimestamp = t.timestamp || t.created_at || t.date;
        const payDate = getPaymentDateStr(payTimestamp);
        const marketDate = t.date;

        const itemObj = {
          id: t.id,
          date: marketDate,
          paymentTimestamp: payTimestamp,
          paymentDate: payDate,
          isPaidAdvance: Boolean(payDate && marketDate && payDate < marketDate),
          isPaidRetro: Boolean(payDate && marketDate && payDate > marketDate),
          isPaidDifferentDate: Boolean(payDate && marketDate && payDate !== marketDate),
          category: t.category || (isExp ? 'ค่าใช้จ่ายทั่วไป' : 'รายรับทั่วไป'),
          description: t.description || t.note || t.booking_ref || '',
          item: t.description || t.note || t.booking_ref || '',
          amount: amt,
          method: rawMethod,
          cashAmount: breakdown.cash,
          transferAmount: breakdown.transfer,
          officer: t.officer || 'Admin',
          timestamp: payTimestamp
        };

        if (isExp) {
          expList.push(itemObj);
        } else {
          // Do not include pure discounts in General Ledger income list
          if (!breakdown.isDiscount) {
            incList.push(itemObj);
          }
        }
      });

      // 2. Fetch paid daily/regular bookings from bookings table (if not already logged in transactions)
      try {
        let bookingQuery = supabase
          .from('bookings')
          .select('*')
          .in('status', ['ชำระแล้ว', 'จ่ายแล้ว']);
        
        if (dateMode === 'paymentDate') {
          if (filters.startDate) bookingQuery = bookingQuery.gte('updated_at', `${filters.startDate}T00:00:00.000Z`);
          if (filters.endDate) bookingQuery = bookingQuery.lte('updated_at', `${filters.endDate}T23:59:59.999Z`);
        } else {
          if (filters.startDate) bookingQuery = bookingQuery.gte('date', filters.startDate);
          if (filters.endDate) bookingQuery = bookingQuery.lte('date', filters.endDate);
        }
        if (!filters.startDate && !filters.endDate) {
          bookingQuery = bookingQuery.limit(300);
        }

        const { data: paidBookings } = await bookingQuery;

        (paidBookings || []).forEach(b => {
          // Exclude monthly bookings since monthly contracts are logged via monthly transactions
          if (b.type === 'รายเดือน') return;
          // Check if already represented in transactions to prevent duplicate
          const alreadyInTxns = allTxns?.some(t => t.booking_ref === b.id);
          if (alreadyInTxns) return;

          const amt = parseFloat(b.total_price || b.stall_price || b.price || 0);
          if (amt <= 0) return;

          const rawMethod = b.payment_method || 'เงินสด';
          const breakdown = parsePaymentBreakdown(rawMethod, amt);
          const stallLabel = b.stall_name || b.stall_id || '';
          const tenantName = b.booker_name || b.customer_name || 'ลูกค้าทั่วไป';
          const payTimestamp = b.updated_at || b.created_at || b.date;
          const payDate = getPaymentDateStr(payTimestamp);
          const marketDate = b.date;

          incList.push({
            id: b.id,
            date: marketDate,
            paymentTimestamp: payTimestamp,
            paymentDate: payDate,
            isPaidAdvance: Boolean(payDate && marketDate && payDate < marketDate),
            isPaidRetro: Boolean(payDate && marketDate && payDate > marketDate),
            isPaidDifferentDate: Boolean(payDate && marketDate && payDate !== marketDate),
            category: b.type === 'ประจำ' ? 'ค่าล็อคประจำ' : 'ค่าล็อครายวัน',
            description: `ค่าล็อค ${stallLabel} (${tenantName})`,
            item: `ค่าล็อค ${stallLabel}`,
            amount: amt,
            method: rawMethod,
            cashAmount: breakdown.cash,
            transferAmount: breakdown.transfer,
            officer: 'Staff',
            timestamp: payTimestamp
          });
        });
      } catch (err) {
        console.warn('Could not fetch daily bookings for ledger:', err);
      }

      incList.sort((a, b) => {
        const dateA = a.date || '';
        const dateB = b.date || '';
        if (dateA !== dateB) return dateB.localeCompare(dateA);
        const timeA = a.timestamp || '';
        const timeB = b.timestamp || '';
        return timeB.localeCompare(timeA);
      });

      let filteredIncome = incList;
      let filteredExpense = expList;

      // Apply date filter for paymentDate mode if specified
      if (dateMode === 'paymentDate') {
        if (filters.startDate) {
          filteredIncome = filteredIncome.filter(item => item.paymentDate >= filters.startDate);
          filteredExpense = filteredExpense.filter(item => item.paymentDate >= filters.startDate);
        }
        if (filters.endDate) {
          filteredIncome = filteredIncome.filter(item => item.paymentDate <= filters.endDate);
          filteredExpense = filteredExpense.filter(item => item.paymentDate <= filters.endDate);
        }
      }

      // Apply category filter in-memory if needed
      if (filters.category && filters.category !== 'ทั้งหมด') {
        const cat = filters.category;
        const matchesCategory = (item) => {
          if (item.category === cat) return true;
          if (cat === 'ห้องเช่า' && (item.category?.includes('ห้องเช่า') || item.category?.includes('ห้องพัก'))) {
            return true;
          }
          return false;
        };
        filteredIncome = filteredIncome.filter(matchesCategory);
        filteredExpense = filteredExpense.filter(item => item.category === cat);
      }

      // Apply payment method filter in-memory if needed
      if (filters.method && filters.method !== 'ทั้งหมด') {
        const isCash = filters.method === 'เงินสด';
        const isTransfer = filters.method === 'โอนเงิน';

        const matchesMethod = (item) => {
          if (isCash) {
            return (item.cashAmount > 0) || 
                   item.method?.includes('สด') || 
                   item.method?.toLowerCase().includes('cash');
          }
          if (isTransfer) {
            return (item.transferAmount > 0) || 
                   item.method?.includes('โอน') || 
                   item.method?.toLowerCase().includes('transfer');
          }
          return item.method === filters.method;
        };

        filteredIncome = filteredIncome.filter(matchesMethod);
        filteredExpense = filteredExpense.filter(matchesMethod);
      }

      // Apply search query in-memory if needed
      if (filters.searchQuery && filters.searchQuery.trim() !== '') {
        const q = filters.searchQuery.toLowerCase();
        filteredIncome = filteredIncome.filter(item => 
          (item.description && item.description.toLowerCase().includes(q)) ||
          (item.category && item.category.toLowerCase().includes(q)) ||
          (item.officer && item.officer.toLowerCase().includes(q))
        );
        filteredExpense = filteredExpense.filter(item => 
          (item.item && item.item.toLowerCase().includes(q)) ||
          (item.category && item.category.toLowerCase().includes(q)) ||
          (item.officer && item.officer.toLowerCase().includes(q))
        );
      }

      setIncomeList(filteredIncome);
      setExpenseList(filteredExpense);
    } catch (e) {
      console.error('Error fetching finance data:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch Daily Summary for Closing Reconciliation (with Unclosed Carry-Forward & Float Handover)
  const fetchDailySummary = useCallback(async (targetDate) => {
    const selectedDate = targetDate || new Date().toISOString().split('T')[0];
    setLoading(true);
    try {
      // 0. Fetch previous closing for Float Handover & Post-Closing Cutoff (เงินทอนยกมา และจุดตัดยอดหลังปิดรอบก่อน)
      let suggestedFloat = 0;
      let prevClosing = null;
      try {
        // Try server API first (bypasses RLS)
        try {
          const apiRes = await authFetch(`/api/finance/daily-closing?prevToDate=${selectedDate}`);
          if (apiRes.ok) {
            const json = await apiRes.json();
            if (json.success && json.data) {
              prevClosing = json.data;
            }
          }
        } catch (apiErr) {
          // fallback below
        }

        if (!prevClosing) {
          const { data: prevClosingRes } = await supabase
            .from('daily_closings')
            .select('*')
            .lt('date', selectedDate)
            .order('date', { ascending: false })
            .limit(1);

          if (prevClosingRes && prevClosingRes.length > 0) {
            prevClosing = prevClosingRes[0];
          }
        }

        if (prevClosing) {
          suggestedFloat = parseFloat(prevClosing.float_amount) || 0;
        }
      } catch (err) {
        console.warn('Notice: Error checking previous closing:', err);
      }

      // Cut-off timestamp calculation:
      let prevCutoffTime = null;
      if (prevClosing?.closed_at) {
        const d = new Date(prevClosing.closed_at);
        if (!isNaN(d.getTime())) prevCutoffTime = d.getTime();
      } else if (prevClosing?.date) {
        // Closing of that day: standard market closing cutoff ~20:30
        const d = new Date(`${prevClosing.date}T20:30:00+07:00`);
        if (!isNaN(d.getTime())) prevCutoffTime = d.getTime();
      } else {
        // If no prior closing record exists in DB/local, use previous day 20:30 Bangkok as sensible cutoff
        const curDateObj = new Date(`${selectedDate}T00:00:00+07:00`);
        curDateObj.setDate(curDateObj.getDate() - 1);
        const prevDateStr = curDateObj.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
        const d = new Date(`${prevDateStr}T20:30:00+07:00`);
        if (!isNaN(d.getTime())) prevCutoffTime = d.getTime();
      }

      const dayStartIso = `${selectedDate}T00:00:00+07:00`;
      const dayEndIso = `${selectedDate}T23:59:59.999+07:00`;
      const dayStartMs = new Date(dayStartIso).getTime();
      const dayEndMs = new Date(dayEndIso).getTime();
      const windowStartIso = prevCutoffTime && prevCutoffTime < dayStartMs
        ? new Date(prevCutoffTime).toISOString()
        : dayStartIso;

      // Check existing closing for selectedDate (API first to bypass RLS, then client fallback)
      let existingClosing = null;
      try {
        const curClosingApi = await authFetch(`/api/finance/daily-closing?date=${selectedDate}`);
        if (curClosingApi.ok) {
          const curJson = await curClosingApi.json();
          if (curJson.success && curJson.data) existingClosing = curJson.data;
        }
      } catch (e) {}

      const [
        bookingsRes,
        txnsByTsRes,
        txnsByDateRes,
        paidBookingsByCreatedRes,
        closingRes
      ] = await Promise.all([
        supabase.from('bookings').select('id, stall_name, date, booker_name, product, stall_price, elec_price, storage_fee, total_price, payment_method, status, type, note, created_at').eq('date', selectedDate),
        runTxnSelectWithFallback((cols) => supabase.from('transactions').select(cols).gte('timestamp', windowStartIso).lte('timestamp', dayEndIso)),
        runTxnSelectWithFallback((cols) => supabase.from('transactions').select(cols).eq('date', selectedDate)),
        supabase.from('bookings').select('id, stall_name, date, booker_name, product, stall_price, elec_price, storage_fee, total_price, payment_method, status, type, note, created_at').in('status', ['ชำระแล้ว', 'จ่ายแล้ว']).gte('created_at', windowStartIso).lte('created_at', dayEndIso),
        existingClosing ? Promise.resolve({ data: existingClosing }) : supabase.from('daily_closings').select('*').eq('date', selectedDate).maybeSingle()
      ]);

      const bookings = bookingsRes.data || [];
      if (!existingClosing) existingClosing = closingRes.data || null;

      // Clear any stale legacy localStorage record so Supabase is the single source of truth
      if (!existingClosing && typeof window !== 'undefined') {
        try {
          localStorage.removeItem(`daily_closing_${selectedDate}`);
        } catch (_) {}
      }

      // If selectedDate itself is already closed, cut off shift items at its closed_at timestamp
      // so payments made AFTER today's closing flow cleanly into tomorrow's postClosing gap!
      let currentClosingCutoffMs = dayEndMs;
      if (existingClosing?.status === 'CLOSED' && existingClosing?.closed_at) {
        const cd = new Date(existingClosing.closed_at).getTime();
        // Apply cutoff if closed_at falls on selectedDate (or after dayStartMs)
        if (!isNaN(cd) && cd >= dayStartMs) {
          currentClosingCutoffMs = cd;
        }
      }

      // Deduplicate merged transactions (covering both actual payment timestamp window and legacy date rows without timestamp)
      const txnMap = new Map();
      (txnsByTsRes.data || []).forEach(t => { if (t?.id) txnMap.set(t.id, t); });
      (txnsByDateRes.data || []).forEach(t => { if (t?.id && !txnMap.has(t.id)) txnMap.set(t.id, t); });
      const candidateTxns = Array.from(txnMap.values());

      // Summary Breakdown strictly by ACTUAL PAYMENT TIME (Cash-Basis)
      // 1) Today's Shift: paid on selectedDate (00:00 -> currentClosingCutoffMs)
      // 2) Post-Closing Gap: paid after prevCutoffTime and before selectedDate 00:00
      let dailyStallIncome = 0;
      let monthlyIncome = 0;
      let klongthomIncome = 0;
      let storageIncome = 0;
      let otherIncTotal = 0;
      let totalExpenses = 0;

      let cashIn = 0;
      let transferIn = 0;
      let cashOut = 0;
      let transferOut = 0;

      // Detailed category breakdown (Cash vs Transfer) - includes Today + PostClosing (Modal toggles PostClosing via checkbox)
      const breakdown = {
        dailyStall: { cash: 0, transfer: 0, total: 0 },
        monthly: { cash: 0, transfer: 0, total: 0 },
        klongthom: { cash: 0, transfer: 0, total: 0 },
        storage: { cash: 0, transfer: 0, total: 0 },
        otherIncome: { cash: 0, transfer: 0, total: 0 },
        expenses: { cash: 0, transfer: 0, total: 0 },
        discounts: { total: 0, count: 0 }
      };

      const postClosingBreakdown = {
        dailyStall: { cash: 0, transfer: 0, total: 0 },
        monthly: { cash: 0, transfer: 0, total: 0 },
        klongthom: { cash: 0, transfer: 0, total: 0 },
        storage: { cash: 0, transfer: 0, total: 0 },
        otherIncome: { cash: 0, transfer: 0, total: 0 }
      };

      const addToCategoryBreakdown = (catKey, payment, amt, isGap) => {
        breakdown[catKey].cash += payment.cash;
        breakdown[catKey].transfer += payment.transfer;
        breakdown[catKey].total += amt;
        if (isGap && postClosingBreakdown[catKey]) {
          postClosingBreakdown[catKey].cash += payment.cash;
          postClosingBreakdown[catKey].transfer += payment.transfer;
          postClosingBreakdown[catKey].total += amt;
        }
      };

      // 1. Transactions
      const expenseItems = [];
      const adHocIncomeItems = [];
      let transferTxnCount = 0;
      const advancePaymentItems = [];
      const todayPaymentItems = [];
      const postClosingItems = [];
      let cashInToday = 0;
      let transferInToday = 0;
      let postClosingCash = 0;
      let postClosingTransfer = 0;
      let cashInAdvance = 0;

      candidateTxns.forEach(t => {
        const amt = parseFloat(t.total_amount || t.amount) || 0;
        const isExp = t.bill_type === 'รายจ่าย' || t.bill_type === 'expenses' || t.type === 'รายจ่าย' || t.category?.includes('จ่าย') || t.category?.includes('ค่าจ้าง') || t.category?.includes('ค่าซ่อม');
        const payment = parsePaymentBreakdown(t.payment_method || t.method, amt);

        const ts = t.timestamp || t.created_at;
        const payDate = ts ? getPaymentDateStr(ts) : (t.date || '');
        const payTime = ts ? new Date(ts).getTime() : null;

        if (isExp) {
          // Expenses belong to the day they were paid/recorded
          const expBelongsToday = ts
            ? (payDate === selectedDate && (!payTime || payTime <= currentClosingCutoffMs))
            : (t.date === selectedDate);
          if (!expBelongsToday) return;

          totalExpenses += amt;
          expenseItems.push({
            id: t.id,
            description: t.description || t.note || t.category || 'รายจ่าย',
            category: t.category || 'ทั่วไป',
            amount: amt,
            method: payment.cash > 0 ? (payment.transfer > 0 ? 'เงินสด+โอน' : 'เงินสด') : 'โอนเงิน',
            officer: t.officer || 'Admin'
          });
          cashOut += payment.cash;
          transferOut += payment.transfer;
          breakdown.expenses.cash += payment.cash;
          breakdown.expenses.transfer += payment.transfer;
          breakdown.expenses.total += amt;
          return;
        }

        // Determine whether this income transaction belongs to:
        // A) Today's shift (paid on selectedDate up to currentClosingCutoffMs)
        // B) Post-closing gap (paid after prevCutoffTime and before selectedDate 00:00, and not already stamped with previous closing_id)
        const isAlreadyClosedPrev = Boolean(prevClosing?.id && t.closing_id && t.closing_id === prevClosing.id);
        let isTodayShift = false;
        let isPostClosingGap = false;

        if (payTime) {
          if (payDate === selectedDate && payTime <= currentClosingCutoffMs) {
            isTodayShift = true;
          } else if (prevCutoffTime && payTime > prevCutoffTime && payTime < dayStartMs && !isAlreadyClosedPrev) {
            isPostClosingGap = true;
          }
        } else if (payDate === selectedDate) {
          isTodayShift = true;
        }

        // Strictly ignore transactions paid outside both windows (e.g. advance bookings paid days ago before prevCutoffTime, or paid after today's closing)
        if (!isTodayShift && !isPostClosingGap) return;

        // Check for pure discounts
        const isDiscountCategory = t.category?.includes('ส่วนลด') || payment.isDiscount;
        if (isDiscountCategory) {
          breakdown.discounts.total += amt;
          breakdown.discounts.count += 1;
          return;
        }

        // Detect manual ad-hoc income from Finance ledger module
        const isAdHocIncome = Boolean(
          t.id?.startsWith('INC-') ||
          (t.bill_type === 'รายรับ' && !t.booking_ref) ||
          (!t.booking_ref && (
            t.category?.includes('ปรับ') ||
            t.category?.includes('มัดจำ') ||
            t.category?.includes('ประกัน') ||
            t.category?.includes('เบ็ดเตล็ด') ||
            t.category?.includes('บริการอื่นๆ') ||
            t.category?.includes('ห้องเช่า') ||
            t.category?.includes('อื่นๆ') ||
            t.category?.includes('รายได้อื่นๆ') ||
            t.category?.includes('รายรับอื่นๆ')
          ))
        );

        if (isAdHocIncome && isTodayShift) {
          adHocIncomeItems.push({
            id: t.id,
            description: t.description || t.note || t.category || 'รายรับเฉพาะกิจ',
            category: t.category || 'รายรับอื่นๆ',
            amount: amt,
            cash: payment.cash,
            transfer: payment.transfer,
            method: payment.cash > 0 ? (payment.transfer > 0 ? 'เงินสด+โอน' : 'เงินสด') : 'โอนเงิน',
            officer: t.officer || 'Admin'
          });
        }

        cashIn += payment.cash;
        transferIn += payment.transfer;
        if (payment.transfer > 0) {
          transferTxnCount++;
        }

        const marketDateNote = t.date && t.date !== payDate ? ` (ตลาด ${t.date})` : '';
        const itemData = {
          id: t.id,
          stall: `${t.note || t.booking_ref || t.category || 'รายรับ'}${marketDateNote}`,
          booker: t.officer || 'Admin',
          amount: amt,
          cash: payment.cash,
          transfer: payment.transfer,
          method: payment.cash > 0 ? (payment.transfer > 0 ? 'เงินสด+โอน' : 'เงินสด') : 'โอนเงิน',
          payDate,
          marketDate: t.date,
          payTimestamp: ts
        };

        if (isTodayShift) {
          if (payment.cash > 0) cashInToday += payment.cash;
          if (payment.transfer > 0) transferInToday += payment.transfer;
          todayPaymentItems.push(itemData);
        } else if (isPostClosingGap) {
          postClosingCash += payment.cash;
          postClosingTransfer += payment.transfer;
          postClosingItems.push(itemData);
          if (payment.cash > 0) {
            cashInAdvance += payment.cash;
            advancePaymentItems.push(itemData);
          }
        }

        if (t.category?.includes('คลองถม') || t.bill_type === 'KlongThom') {
          klongthomIncome += amt;
          addToCategoryBreakdown('klongthom', payment, amt, isPostClosingGap);
        } else if (t.category?.includes('ฝากของ') || t.bill_type === 'Storage') {
          storageIncome += amt;
          addToCategoryBreakdown('storage', payment, amt, isPostClosingGap);
        } else if (t.booking_ref && (t.category?.includes('รายเดือน') || t.category?.includes('สัญญา') || t.category?.includes('ห้องเช่า') || t.category?.includes('ห้องพัก'))) {
          monthlyIncome += amt;
          addToCategoryBreakdown('monthly', payment, amt, isPostClosingGap);
        } else if (isAdHocIncome || t.category?.includes('รายได้อื่นๆ') || t.category?.includes('รายรับอื่นๆ')) {
          otherIncTotal += amt;
          addToCategoryBreakdown('otherIncome', payment, amt, isPostClosingGap);
        } else {
          dailyStallIncome += amt;
          addToCategoryBreakdown('dailyStall', payment, amt, isPostClosingGap);
        }
      });

      // 2. Direct Paid Bookings fallback (only for legacy/direct bookings that have NO row in transactions at all)
      const candidateBookingsMap = new Map();
      (paidBookingsByCreatedRes.data || []).forEach(b => { if (b?.id) candidateBookingsMap.set(b.id, b); });
      bookings.forEach(b => { if (b?.id && !candidateBookingsMap.has(b.id)) candidateBookingsMap.set(b.id, b); });
      const candidatePaidBookings = Array.from(candidateBookingsMap.values()).filter(b => {
        const isPaid = b.status === 'ชำระแล้ว' || b.status === 'จ่ายแล้ว';
        const amt = parseFloat(b.total_price || b.price || b.stall_price || 0);
        return isPaid && amt > 0 && b.type !== 'รายเดือน';
      });

      // Verify against transactions table by booking_ref so we never double-count bookings whose transaction had a different date
      let existingTxnRefSet = new Set(candidateTxns.map(t => t.booking_ref).filter(Boolean));
      const missingRefIds = candidatePaidBookings.map(b => b.id).filter(id => !existingTxnRefSet.has(id));
      if (missingRefIds.length > 0) {
        try {
          const { data: refTxns } = await supabase
            .from('transactions')
            .select('booking_ref')
            .in('booking_ref', missingRefIds);
          (refTxns || []).forEach(rt => { if (rt.booking_ref) existingTxnRefSet.add(rt.booking_ref); });
        } catch (e) {}
      }

      candidatePaidBookings.forEach(b => {
        if (existingTxnRefSet.has(b.id)) return;

        const amt = parseFloat(b.total_price || b.price || b.stall_price || 0);
        const ts = b.created_at || b.updated_at;
        const payDate = ts ? getPaymentDateStr(ts) : (b.date || '');
        const payTime = ts ? new Date(ts).getTime() : null;

        let isTodayShift = false;
        let isPostClosingGap = false;
        if (payTime) {
          if (payDate === selectedDate && payTime <= currentClosingCutoffMs) {
            isTodayShift = true;
          } else if (prevCutoffTime && payTime > prevCutoffTime && payTime < dayStartMs) {
            isPostClosingGap = true;
          }
        } else if (payDate === selectedDate) {
          isTodayShift = true;
        }

        if (!isTodayShift && !isPostClosingGap) return;

        const bPayment = parsePaymentBreakdown(b.payment_method, amt);
        dailyStallIncome += amt;
        cashIn += bPayment.cash;
        transferIn += bPayment.transfer;
        if (bPayment.transfer > 0) {
          transferTxnCount++;
        }
        addToCategoryBreakdown('dailyStall', bPayment, amt, isPostClosingGap);

        const marketDateNote = b.date && b.date !== payDate ? ` (ตลาด ${b.date})` : '';
        const itemData = {
          id: b.id,
          stall: `${b.stall_name}${marketDateNote}`,
          booker: b.booker_name || b.customer_name || 'ลูกค้า',
          amount: amt,
          cash: bPayment.cash,
          transfer: bPayment.transfer,
          method: bPayment.cash > 0 ? (bPayment.transfer > 0 ? 'เงินสด+โอน' : 'เงินสด') : 'โอนเงิน',
          payDate,
          marketDate: b.date,
          payTimestamp: ts
        };

        if (isTodayShift) {
          if (bPayment.cash > 0) cashInToday += bPayment.cash;
          if (bPayment.transfer > 0) transferInToday += bPayment.transfer;
          todayPaymentItems.push(itemData);
        } else if (isPostClosingGap) {
          postClosingCash += bPayment.cash;
          postClosingTransfer += bPayment.transfer;
          postClosingItems.push(itemData);
          if (bPayment.cash > 0) {
            cashInAdvance += bPayment.cash;
            advancePaymentItems.push(itemData);
          }
        }
      });

      const bookedCount = bookings.filter(b => b.status === 'ชำระแล้ว' || b.status === 'จ่ายแล้ว' || b.status === 'จองแล้ว' || b.status === 'ค้างชำระ' || (b.customer_name && b.customer_name.trim() !== '') || (b.booker_name && b.booker_name.trim() !== '')).length;
      const occupancy = {
        totalStalls: 275,
        booked: bookedCount,
        available: Math.max(0, 275 - bookedCount)
      };

      const totalIncomeCash = breakdown.dailyStall.cash + breakdown.monthly.cash + breakdown.klongthom.cash + breakdown.storage.cash + breakdown.otherIncome.cash;
      const totalIncomeTransfer = breakdown.dailyStall.transfer + breakdown.monthly.transfer + breakdown.klongthom.transfer + breakdown.storage.transfer + breakdown.otherIncome.transfer;
      const totalIncomeAll = totalIncomeCash + totalIncomeTransfer;

      const allExpenseItems = expenseItems;

      const postClosingTotal = postClosingCash + postClosingTransfer;

      const summary = {
        date: selectedDate,
        suggestedFloat,
        cashInToday,
        transferInToday,
        cashInAdvance,
        advancePaymentItems,
        todayPaymentItems,
        postClosing: {
          cash: postClosingCash,
          transfer: postClosingTransfer,
          total: postClosingTotal,
          items: postClosingItems,
          breakdown: postClosingBreakdown,
          prevCutoff: prevCutoffTime ? new Date(prevCutoffTime).toISOString() : null
        },
        carryForward: {
          cash: 0,
          transfer: 0,
          total: 0,
          items: []
        },
        dailyStallIncome,
        monthlyIncome,
        klongthomIncome,
        storageIncome,
        otherIncome: otherIncTotal,
        totalIncome: totalIncomeAll,
        totalExpenses,
        netProfit: totalIncomeAll - totalExpenses,
        cashIn,
        transferIn,
        cashOut,
        transferOut,
        expectedCashInDrawer: cashIn - cashOut, // before float
        expenseItems: allExpenseItems,
        adHocIncomeItems,
        occupancy,
        transferTxnCount,
        breakdown: {
          ...breakdown,
          totalIncome: {
            cash: totalIncomeCash,
            transfer: totalIncomeTransfer,
            total: totalIncomeAll
          }
        },
        existingClosing
      };

      setDailyClosingData(summary);
      return summary;
    } catch (e) {
      console.error('Error fetching daily summary:', e);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // Save Daily Closing
  const saveDailyClosing = useCallback(async (payload) => {
    setLoading(true);
    try {
      const closingObj = {
        id: `CLOSE-${payload.date}`,
        date: payload.date,
        status: payload.status || 'CLOSED',
        float_amount: parseFloat(payload.floatAmount) || 0,
        counted_cash: parseFloat(payload.countedCash) || 0,
        cash_shortage_surplus: parseFloat(payload.cashShortageSurplus) || 0,
        discrepancy_note: payload.discrepancyNote?.trim() || '',
        system_daily_income: payload.summary?.dailyStallIncome || 0,
        system_monthly_income: payload.summary?.monthlyIncome || 0,
        system_klongthom_income: payload.summary?.klongthomIncome || 0,
        system_storage_income: payload.summary?.storageIncome || 0,
        system_other_income: payload.summary?.otherIncome || 0,
        system_total_expenses: payload.summary?.totalExpenses || 0,
        system_cash_in: payload.summary?.cashIn || 0,
        system_transfer_in: payload.summary?.transferIn || 0,
        system_cash_out: payload.summary?.cashOut || 0,
        system_transfer_out: payload.summary?.transferOut || 0,
        post_closing_included: Boolean(payload.summary?.includePostClosing || payload.summary?.includeAdvanceCash),
        post_closing_total: payload.summary?.postClosing?.total || 0,
        post_closing_cash: payload.summary?.postClosing?.cash || 0,
        post_closing_transfer: payload.summary?.postClosing?.transfer || 0,
        closed_by: payload.officer || 'Admin',
        closed_at: new Date().toISOString()
      };

      // Collect transaction IDs to stamp server-side alongside closing save
      const txnIdsToStamp = [];
      if (payload.summary?.todayPaymentItems) {
        payload.summary.todayPaymentItems.forEach(i => { if (i.id && String(i.id).startsWith('TXN')) txnIdsToStamp.push(i.id); });
      }
      if (payload.summary?.includePostClosing && payload.summary?.postClosing?.items) {
        payload.summary.postClosing.items.forEach(i => { if (i.id && String(i.id).startsWith('TXN')) txnIdsToStamp.push(i.id); });
      }
      if (payload.summary?.expenseItems) {
        payload.summary.expenseItems.forEach(i => { if (i.id) txnIdsToStamp.push(i.id); });
      }
      if (payload.summary?.adHocIncomeItems) {
        payload.summary.adHocIncomeItems.forEach(i => { if (i.id) txnIdsToStamp.push(i.id); });
      }

      // 1. Strict persistence to Supabase via server API (NO silent localStorage fallback!)
      const res = await authFetch('/api/finance/daily-closing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ closingObj, txnIdsToStamp })
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok || !json?.success) {
        const errMsg = json?.error || `บันทึกปิดยอดลงฐานข้อมูลไม่สำเร็จ (HTTP ${res.status})`;
        throw new Error(errMsg);
      }

      const savedClosing = json.data || closingObj;

      if (typeof window !== 'undefined') {
        // Remove any legacy localStorage mirror and notify listeners
        try { localStorage.removeItem(`daily_closing_${payload.date}`); } catch (_) {}
        window.dispatchEvent(new CustomEvent('lvt_market_daily_closing_saved', { detail: { date: payload.date } }));
      }

      // 2. Update in-memory closedDates set ONLY after Supabase confirms save
      setClosedDates(prev => {
        const next = new Set(prev);
        next.add(payload.date);
        return next;
      });

      // 3. Non-blocking auto-cleanup of expired temporary receipt images in Storage
      //    (Deletes daily/off-grid images <= closed date only; preserves future advance tickets,
      //     keeps monthly/storage 90 days and room receipts 365 days; database records stay untouched)
      cleanupExpiredReceipts({ closingDate: payload.date }).catch((cleanupErr) => {
        console.warn('[ReceiptCleanup] Auto-cleanup skipped:', cleanupErr?.message);
      });

      setDailyClosingData(prev => prev ? { ...prev, existingClosing: savedClosing } : prev);
      return { success: true, data: savedClosing };
    } catch (e) {
      console.error('Error saving daily closing:', e);
      return { success: false, error: e };
    } finally {
      setLoading(false);
    }
  }, []);

  // UNLOCK / CANCEL Daily Closing (Admin & SuperAdmin only, strictly persisted in Supabase)
  const unlockDailyClosing = useCallback(async (targetDate) => {
    if (!targetDate) return { success: false, error: new Error('ไม่พบวันที่ที่ต้องการปลดล็อก') };
    setLoading(true);
    try {
      const res = await authFetch(`/api/finance/daily-closing?date=${encodeURIComponent(targetDate)}`, {
        method: 'DELETE'
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || `ปลดล็อกการปิดยอดไม่สำเร็จ (HTTP ${res.status})`);
      }

      if (typeof window !== 'undefined') {
        try { localStorage.removeItem(`daily_closing_${targetDate}`); } catch (_) {}
        window.dispatchEvent(new CustomEvent('lvt_market_daily_closing_saved', { detail: { date: targetDate, unlocked: true } }));
      }

      setClosedDates(prev => {
        const next = new Set(prev);
        next.delete(targetDate);
        return next;
      });
      setDailyClosingData(prev => prev ? { ...prev, existingClosing: null } : prev);
      return { success: true, message: json.message };
    } catch (e) {
      console.error('Error unlocking daily closing:', e);
      return { success: false, error: e };
    } finally {
      setLoading(false);
    }
  }, []);

  // ADD Income Transaction
  const addIncome = useCallback(async (formData, officerName = 'Admin') => {
    setLoading(true);
    try {
      const nowId = `INC-${Date.now()}`;
      const payloadTxn = {
        id: nowId,
        date: formData.date || new Date().toISOString().split('T')[0],
        category: formData.category || 'อื่นๆ',
        description: formData.description?.trim() || '',
        note: formData.description?.trim() || '',
        total_amount: parseFloat(formData.amount) || 0,
        method: formData.method || 'โอนเงิน',
        officer: officerName,
        bill_type: 'รายรับ',
        timestamp: new Date().toISOString(),
        created_at: new Date().toISOString()
      };

      // Insert into unified transactions table
      const { error } = await supabase.from('transactions').insert([payloadTxn]);
      if (error) throw error;

      // Optimistic update state immediately for zero latency
      const breakdown = parsePaymentBreakdown(payloadTxn.method, payloadTxn.total_amount);
      const itemObj = {
        id: payloadTxn.id,
        date: payloadTxn.date,
        category: payloadTxn.category,
        description: payloadTxn.description,
        item: payloadTxn.description,
        amount: payloadTxn.total_amount,
        method: payloadTxn.method,
        cashAmount: breakdown.cash,
        transferAmount: breakdown.transfer,
        officer: payloadTxn.officer,
        timestamp: payloadTxn.timestamp
      };
      setIncomeList(prev => [itemObj, ...prev]);

      return { success: true, data: payloadTxn };
    } catch (e) {
      console.error('Error adding income:', e);
      return { success: false, error: e };
    } finally {
      setLoading(false);
    }
  }, []);

  // ADD Expense Transaction
  const addExpense = useCallback(async (formData, officerName = 'Admin') => {
    setLoading(true);
    try {
      const nowId = `EXP-${Date.now()}`;
      const payloadTxn = {
        id: nowId,
        date: formData.date || new Date().toISOString().split('T')[0],
        category: formData.category || 'อื่นๆ',
        description: formData.item?.trim() || '',
        note: formData.item?.trim() || '',
        total_amount: parseFloat(formData.amount) || 0,
        method: formData.method || 'โอนเงิน',
        officer: officerName,
        bill_type: 'รายจ่าย',
        timestamp: new Date().toISOString(),
        created_at: new Date().toISOString()
      };

      // Insert into unified transactions table
      const { error } = await supabase.from('transactions').insert([payloadTxn]);
      if (error) throw error;

      // Optimistic update state immediately for zero latency
      const breakdown = parsePaymentBreakdown(payloadTxn.method, payloadTxn.total_amount);
      const itemObj = {
        id: payloadTxn.id,
        date: payloadTxn.date,
        category: payloadTxn.category,
        description: payloadTxn.description,
        item: payloadTxn.description,
        amount: payloadTxn.total_amount,
        method: payloadTxn.method,
        cashAmount: breakdown.cash,
        transferAmount: breakdown.transfer,
        officer: payloadTxn.officer,
        timestamp: payloadTxn.timestamp
      };
      setExpenseList(prev => [itemObj, ...prev]);

      return { success: true, data: payloadTxn };
    } catch (e) {
      console.error('Error adding expense:', e);
      return { success: false, error: e };
    } finally {
      setLoading(false);
    }
  }, []);

  // DELETE Income Transaction
  const deleteIncome = useCallback(async (id) => {
    setLoading(true);
    try {
      const { error } = await supabase.from('transactions').delete().eq('id', id);
      if (error) throw error;
      setIncomeList(prev => prev.filter(x => x.id !== id));
      return { success: true };
    } catch (e) {
      console.error('Error deleting income:', e);
      return { success: false, error: e };
    } finally {
      setLoading(false);
    }
  }, []);

  // DELETE Expense Transaction
  const deleteExpense = useCallback(async (id) => {
    setLoading(true);
    try {
      const { error } = await supabase.from('transactions').delete().eq('id', id);
      if (error) throw error;
      setExpenseList(prev => prev.filter(x => x.id !== id));
      return { success: true };
    } catch (e) {
      console.error('Error deleting expense:', e);
      return { success: false, error: e };
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <FinanceContext.Provider value={{
      incomeList,
      expenseList,
      dailyClosingData,
      closedDates,
      isDateClosed,
      loading,
      fetchFinanceData,
      fetchDailySummary,
      saveDailyClosing,
      unlockDailyClosing,
      addIncome,
      addExpense,
      deleteIncome,
      deleteExpense,
      confirmInfo,
      showConfirm
    }}>
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const context = useContext(FinanceContext);
  if (!context) {
    throw new Error('useFinance must be used within a FinanceProvider');
  }
  return context;
}
