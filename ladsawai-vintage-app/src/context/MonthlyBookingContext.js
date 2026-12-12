'use client';

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { supabase, withRetryOnJwtFuture } from '@/lib/supabase';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import {
  monthNamesFull,
  formatBookingMonth,
  sortThaiMonthsDescending,
  formatPhoneDisplay,
  getBookingMonthStr,
  getCurrentBookingMonthThai
} from '@/utils/thaiDateHelper';
import { cleanStallName, parseNumber } from '@/utils/numberHelper';
import {
  createMonthlyBooking,
  updateMonthlyBooking,
  updateMonthlyItemQuick,
  deleteMonthlyBooking,
  toggleMonthlyNonRenewal,
  processMonthlyMoveOut
} from '@/services/monthly/monthlyOperationsService';
import { getMonthRangeForMonthlyItem, calculateMoveOutProrata } from '@/services/monthly/monthlyMoveOutHelper';
import {
  renewSingleMonthlyBooking,
  renewBulkMonthlyBookings,
  computeNextMonthThai,
  getCustomerIdentityKey
} from '@/services/monthly/monthlyBulkRenewService';
import {
  submitMonthlyPayment,
  deleteMonthlyTransaction,
  fetchMonthlyTransactions as fetchTxnsService,
  scanSlipFile,
  findEarlierUnpaidContracts
} from '@/services/monthly/monthlyPaymentService';
import {
  generateMonthlyReceiptHTML,
  printReceiptInWindow,
  getDayOccurrences
} from '@/services/monthly/monthlyPrintService';
import { syncMonthlyAndFinanceFromSheets } from '@/services/monthly/monthlyArchiveService';
import { calculateMonthlySummary } from '@/services/monthly/monthlyPricingService';
import { broadcastBookingSync, SYNC_EVENT_TYPES } from '@/utils/broadcastSync';
import { checkOrphanBookings, deleteOrphanBookings } from '@/services/monthly/monthlyCleanupService';

const MonthlyBookingContext = createContext();

export function MonthlyBookingProvider({ children }) {
  const { adminUser } = useAuthAdmin();

  // Core Data
  const [monthlyList, setMonthlyList] = useState([]);
  const [loadingMonthly, setLoadingMonthly] = useState(false);
  const [stalls, setStalls] = useState([]);

  // Filters & Sorting
  const [monthlyMonthFilter, setMonthlyMonthFilter] = useState(() => getCurrentBookingMonthThai());
  const [monthlySearchQuery, setMonthlySearchQuery] = useState('');
  const [monthlySortField, setMonthlySortField] = useState('stall_name');
  const [monthlySortOrder, setMonthlySortOrder] = useState('asc');
  const [showCancelled, setShowCancelled] = useState(false);

  // Modals Visibility
  const [showMonthlyMgmtModal, setShowMonthlyMgmtModal] = useState(false);
  const [showNewMonthlyModal, setShowNewMonthlyModal] = useState(false);
  const [showBulkRenewModal, setShowBulkRenewModal] = useState(false);
  const [showInvoicePreviewModal, setShowInvoicePreviewModal] = useState(false);
  const [showMonthlyPaymentModal, setShowMonthlyPaymentModal] = useState(false);
  const [showMonthlyPrintModal, setShowMonthlyPrintModal] = useState(false);
  const [showPreRenewalModal, setShowPreRenewalModal] = useState(false);
  const [showDebtFollowUpModal, setShowDebtFollowUpModal] = useState(false);
  const [showMoveOutModal, setShowMoveOutModal] = useState(false);
  const [moveOutTargetItem, setMoveOutTargetItem] = useState(null);

  // Active Selections
  const [selectedMonthlyItem, setSelectedMonthlyItem] = useState(null);
  const [activeMonthlyBooking, setActiveMonthlyBooking] = useState(null);
  const [activeMonthlyTransactions, setActiveMonthlyTransactions] = useState([]);
  const [loadingMonthlyTxns, setLoadingMonthlyTxns] = useState(false);
  const [invoicePreviewItem, setInvoicePreviewItem] = useState(null);
  const [syncingLegacy, setSyncingLegacy] = useState(false);

  // Alert & Confirm Dialog States
  const [alertInfo, setAlertInfo] = useState(null);
  const [confirmInfo, setConfirmInfo] = useState(null);
  const alertTimeoutRef = useRef(null);

  // Orphan Bookings cleanup state
  const [orphanBookingsCount, setOrphanBookingsCount] = useState(0);
  const [orphanBookingIds, setOrphanBookingIds] = useState([]);
  const [loadingCleanup, setLoadingCleanup] = useState(false);

  const showAlert = useCallback((message, title = 'แจ้งเตือน', isError = false) => {
    if (alertTimeoutRef.current) clearTimeout(alertTimeoutRef.current);
    setAlertInfo({ message, title, isError });
    const duration = isError ? 15000 : 4000;
    alertTimeoutRef.current = setTimeout(() => {
      setAlertInfo(null);
      alertTimeoutRef.current = null;
    }, duration);
  }, []);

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

  // Form States: New / Edit Monthly Booking
  const [isEditingMonthlyMode, setIsEditingMonthlyMode] = useState(false);
  const [editingMonthlyId, setEditingMonthlyId] = useState(null);
  const [newMonthlyStartDate, setNewMonthlyStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [newMonthlyCustomerType, setNewMonthlyCustomerType] = useState('Standard');
  const [newMonthlyBookerName, setNewMonthlyBookerName] = useState('');
  const [newMonthlyProduct, setNewMonthlyProduct] = useState('');
  const [newMonthlyPhone, setNewMonthlyPhone] = useState('');
  const [newMonthlyNote, setNewMonthlyNote] = useState('');
  const [newMonthlyStorageFee, setNewMonthlyStorageFee] = useState('');
  const [newMonthlyElecUnit, setNewMonthlyElecUnit] = useState('');
  const [newMonthlyCustomPrice, setNewMonthlyCustomPrice] = useState('');
  const [newMonthlyDays, setNewMonthlyDays] = useState({ wed: true, fri: false, sat: true, sun: true });
  const [newMonthlyStallsWed, setNewMonthlyStallsWed] = useState([]);
  const [newMonthlyStallsFri, setNewMonthlyStallsFri] = useState([]);
  const [newMonthlyStallsSat, setNewMonthlyStallsSat] = useState([]);
  const [newMonthlyStallsSun, setNewMonthlyStallsSun] = useState([]);
  const [editMonthlyPaidAmount, setEditMonthlyPaidAmount] = useState('0');
  const [editMonthlyStatus, setEditMonthlyStatus] = useState('ค้างชำระ');
  const [editMonthlyRenewalStatus, setEditMonthlyRenewalStatus] = useState('');

  // Dropdown Filter States for Stalls in NewMonthlyModal
  const [showAddStallSelectWed, setShowAddStallSelectWed] = useState(false);
  const [showAddStallSelectFri, setShowAddStallSelectFri] = useState(false);
  const [showAddStallSelectSat, setShowAddStallSelectSat] = useState(false);
  const [showAddStallSelectSun, setShowAddStallSelectSun] = useState(false);
  const [stallFilterWed, setStallFilterWed] = useState('');
  const [stallFilterFri, setStallFilterFri] = useState('');
  const [stallFilterSat, setStallFilterSat] = useState('');
  const [stallFilterSun, setStallFilterSun] = useState('');

  const addStallDropdownRefWed = useRef(null);
  const addStallDropdownRefFri = useRef(null);
  const addStallDropdownRefSat = useRef(null);
  const addStallDropdownRefSun = useRef(null);

  // Payment Form & Slip
  const [monthlyPaymentForm, setMonthlyPaymentForm] = useState({
    date: new Date().toISOString().split('T')[0],
    amount: '',
    rent_amt: '',
    elec_amt: '',
    water_amt: '',
    method: '',
    note: '',
    slip_base64: null,
    slip_file: null
  });
  const [slipPreviewUrl, setSlipPreviewUrl] = useState(null);
  const [fullScreenSlipUrl, setFullScreenSlipUrl] = useState(null);

  // Bulk Renew States
  const [bulkRenewFromMonth, setBulkRenewFromMonth] = useState('');
  const [bulkRenewToMonth, setBulkRenewToMonth] = useState('');
  const [bulkRenewCheckedIds, setBulkRenewCheckedIds] = useState([]);
  const [bulkRenewEditData, setBulkRenewEditData] = useState({});
  const [bulkRenewEditingItem, setBulkRenewEditingItem] = useState(null);

  // Print Parameter States
  const [monthlyPrintItem, setMonthlyPrintItem] = useState(null);
  const [monthlyPrintMonth, setMonthlyPrintMonth] = useState('');
  const [monthlyPrintProduct, setMonthlyPrintProduct] = useState('');
  const [monthlyPrintSatCount, setMonthlyPrintSatCount] = useState(4);
  const [monthlyPrintSunCount, setMonthlyPrintSunCount] = useState(4);
  const [monthlyPrintWedCount, setMonthlyPrintWedCount] = useState(0);
  const [monthlyPrintFriCount, setMonthlyPrintFriCount] = useState(0);
  const [monthlyPrintTxnNo, setMonthlyPrintTxnNo] = useState('');
  const [monthlyPrintPayments, setMonthlyPrintPayments] = useState([]);
  const [showMonthlyReceiptPreviewModal, setShowMonthlyReceiptPreviewModal] = useState(false);
  const [monthlyReceiptPreviewData, setMonthlyReceiptPreviewData] = useState(null);

  // Fetch Master Data
  const fetchMonthlyBookings = useCallback(async () => {
    setLoadingMonthly(true);
    try {
      await withRetryOnJwtFuture(async () => {
        const pageSize = 1000;
        let allData = [];
        let page = 0;
        let hasMore = true;

        while (hasMore) {
          const from = page * pageSize;
          const to = from + pageSize - 1;
          const { data, error } = await supabase
            .from('monthly_bookings')
            .select('*')
            .range(from, to)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false });

          if (error) throw error;
          if (data && data.length > 0) {
            allData = allData.concat(data);
            if (data.length < pageSize) hasMore = false;
            else page++;
          } else {
            hasMore = false;
          }
        }

        setMonthlyList(allData);
      });
      // Check for orphan regular bookings in background
      checkOrphanBookings(supabase).then(res => {
        if (res && res.orphans) {
          setOrphanBookingsCount(res.count);
          setOrphanBookingIds(res.orphans.map(o => o.id));
        }
      }).catch(() => {});
    } catch (e) {
      console.error('Error fetching monthly bookings:', e);
    } finally {
      setLoadingMonthly(false);
    }
  }, []);

  const fetchStalls = useCallback(async () => {
    try {
      await withRetryOnJwtFuture(async () => {
        const { data, error } = await supabase.from('stalls').select('*').order('name');
        if (error) throw error;
        setStalls(data || []);
      });
    } catch (e) {
      console.error('Error fetching stalls in MonthlyBookingContext:', e);
    }
  }, []);

  useEffect(() => {
    fetchMonthlyBookings();
    fetchStalls();
  }, [fetchMonthlyBookings, fetchStalls]);

  // Realtime subscription for monthly_bookings
  useEffect(() => {
    const channel = supabase
      .channel('monthly_bookings_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'monthly_bookings' }, () => {
        fetchMonthlyBookings();
        broadcastBookingSync({ type: SYNC_EVENT_TYPES.MONTHLY_MUTATION });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchMonthlyBookings]);

  // Check for orphaned daily bookings that have no parent monthly contract
  const checkOrphans = useCallback(async () => {
    try {
      const res = await checkOrphanBookings(supabase);
      if (res && res.orphans) {
        setOrphanBookingsCount(res.count);
        setOrphanBookingIds(res.orphans.map(o => o.id));
      }
    } catch (err) {
      console.warn('Orphan check error:', err);
    }
  }, []);

  const handleCleanupOrphans = useCallback(async () => {
    if (orphanBookingsCount === 0) {
      showAlert('ไม่พบข้อมูลการจองรายวันที่ตกค้างในระบบ', 'ข้อมูลเรียบร้อย');
      return;
    }

    const isConfirmed = await showConfirm({
      title: 'ยืนยันกวาดล้างข้อมูลจองตกค้าง',
      message: `ตรวจพบข้อมูลจองรายวันตกค้าง (ไม่มีสัญญาหลัก) จำนวน ${orphanBookingsCount} รายการ\n\nต้องการล้างข้อมูลที่ซ้ำซ้อนเหล่านี้ออกจากฐานข้อมูลหรือไม่?\n(ระบบจะลบเฉพาะรายการค้างชำระที่ไม่มีสัญญาแม่เท่านั้น ไม่กระทบรายการที่ชำระแล้ว)`,
      confirmText: 'ล้างข้อมูลตกค้าง',
      cancelText: 'ยกเลิก',
      isDanger: true
    });
    if (!isConfirmed) return;

    setLoadingCleanup(true);
    try {
      const res = await deleteOrphanBookings(supabase, orphanBookingIds);
      if (res.success) {
        showAlert(`ล้างข้อมูลการจองประจำที่ตกค้างเรียบร้อยแล้ว จำนวน ${res.deletedCount} รายการ`, 'สำเร็จ');
        setOrphanBookingsCount(0);
        setOrphanBookingIds([]);
        broadcastBookingSync({ type: SYNC_EVENT_TYPES.BOOKING_MUTATION, date: '2026-11-01' });
      } else {
        showAlert('เกิดข้อผิดพลาดในการลบข้อมูล: ' + (res.error || 'ข้อผิดพลาด'), 'ข้อผิดพลาด', true);
      }
    } finally {
      setLoadingCleanup(false);
    }
  }, [orphanBookingsCount, orphanBookingIds, showConfirm, showAlert]);

  // Filtered & Sorted monthly list
  const filteredMonthlyList = useMemo(() => {
    let list = monthlyList || [];

    if (!showCancelled) {
      list = list.filter(item => item.status !== 'ยกเลิก');
    } else {
      list = list.filter(item => item.status === 'ยกเลิก');
    }

    if (monthlyMonthFilter && monthlyMonthFilter !== 'ทั้งหมด') {
      list = list.filter(item => {
        if (!item.booking_month) return false;
        return formatBookingMonth(item.booking_month) === monthlyMonthFilter;
      });
    }

    if (monthlySearchQuery.trim()) {
      const q = monthlySearchQuery.toLowerCase().trim();
      list = list.filter(item => {
        // 1. ค้นหาจากชื่อผู้ค้า
        const name = `${item.booker_name || ''} ${item.customer_name || ''}`.toLowerCase();
        if (name.includes(q)) return true;

        // 2. ค้นหาจากสินค้า
        const product = (item.product || '').toLowerCase();
        if (product.includes(q)) return true;

        // 3. ค้นหาจากเลขล็อค (ดึงเฉพาะชื่อล็อค ตัดวงเล็บออก และไม่ดึงยอดเงินหรือเบอร์โทร)
        const rawStalls = String(item.stalls || item.stall_name || '');
        let stallNamesStr = rawStalls;
        if (rawStalls.startsWith('[') && rawStalls.includes('"name"')) {
          try {
            const parsed = JSON.parse(rawStalls);
            if (Array.isArray(parsed)) {
              stallNamesStr = parsed.map(s => s.name || s.stall_name || '').join(', ');
            }
          } catch (e) {}
        }
        const cleanStalls = stallNamesStr.replace(/[\[\]]/g, '').toLowerCase();
        if (cleanStalls.includes(q)) return true;

        return false;
      });
    }

    return [...list].sort((a, b) => {
      let valA = a[monthlySortField] || '';
      let valB = b[monthlySortField] || '';
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();

      if (valA < valB) return monthlySortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return monthlySortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  }, [monthlyList, monthlyMonthFilter, monthlySearchQuery, monthlySortField, monthlySortOrder, showCancelled]);

  // Clear active monthly booking & transactions whenever search query or month filter changes
  // to prevent human error where staff accidentally submits payment for a previously selected stall
  useEffect(() => {
    setActiveMonthlyBooking(null);
    setActiveMonthlyTransactions([]);
  }, [monthlySearchQuery, monthlyMonthFilter]);

  // If filtered list changes and currently active booking is no longer in the list, clear it
  useEffect(() => {
    if (activeMonthlyBooking && !filteredMonthlyList.some(item => item.id === activeMonthlyBooking.id)) {
      setActiveMonthlyBooking(null);
      setActiveMonthlyTransactions([]);
    }
  }, [filteredMonthlyList, activeMonthlyBooking]);

  const handleSortToggle = useCallback((field) => {
    if (monthlySortField === field) {
      setMonthlySortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setMonthlySortField(field);
      setMonthlySortOrder('asc');
    }
  }, [monthlySortField]);

  const renderSortArrow = useCallback((field) => {
    if (monthlySortField !== field) return '↕️';
    return monthlySortOrder === 'asc' ? '▲' : '▼';
  }, [monthlySortField, monthlySortOrder]);

  // Pricing calculator helper
  const getNewMonthlyPricing = useCallback(() => {
    let moveOutEndDate = '';
    if (isEditingMonthlyMode && editingMonthlyId) {
      const editingItem = monthlyList.find(m => m.id === editingMonthlyId);
      if (editingItem) {
        if (editingItem.move_out_date) {
          moveOutEndDate = String(editingItem.move_out_date).split('T')[0];
        } else {
          const m = String(editingItem.note || '').match(/\[MOVE_OUT:(\d{4}-\d{2}-\d{2})\]/);
          if (m) moveOutEndDate = m[1];
        }
      }
    }
    return calculateMonthlySummary({
      startDate: newMonthlyStartDate,
      endDate: moveOutEndDate,
      selectedDays: newMonthlyDays,
      stallsWed: newMonthlyStallsWed,
      stallsFri: newMonthlyStallsFri,
      stallsSat: newMonthlyStallsSat,
      stallsSun: newMonthlyStallsSun,
      stallsMaster: stalls,
      customerType: newMonthlyCustomerType,
      elecUnit: newMonthlyElecUnit,
      storageFee: newMonthlyStorageFee,
      customPrice: newMonthlyCustomPrice
    });
  }, [
    newMonthlyStartDate, newMonthlyDays, newMonthlyStallsWed, newMonthlyStallsFri, newMonthlyStallsSat,
    newMonthlyStallsSun, stalls, newMonthlyCustomerType, newMonthlyElecUnit,
    newMonthlyStorageFee, newMonthlyCustomPrice
  ]);

  const getOccupiedStallsInRound = useCallback((dayOfWeek) => {
    if (!newMonthlyStartDate) return [];
    const activeRoundMonthFormatted = formatBookingMonth(getBookingMonthStr(newMonthlyStartDate));
    const newStartClean = String(newMonthlyStartDate).split('T')[0];
    const occupied = [];
    if (monthlyList && monthlyList.length > 0) {
      monthlyList.forEach(mb => {
        if (mb.status === 'ยกเลิก') return;
        // หากสัญญานี้แจ้งย้ายออกแล้ว และวันเริ่มสัญญาใหม่อยู่หลังวันขายวันสุดท้าย -> ถือว่าล็อคว่างแล้ว
        let moveOutClean = mb.move_out_date ? String(mb.move_out_date).split('T')[0] : '';
        if (!moveOutClean && mb.note) {
          const m = String(mb.note).match(/\[MOVE_OUT:(\d{4}-\d{2}-\d{2})\]/);
          if (m) moveOutClean = m[1];
        }
        if (moveOutClean && newStartClean > moveOutClean) return;
        const mbMonthFormatted = formatBookingMonth(mb.booking_month);
        if (mbMonthFormatted === activeRoundMonthFormatted) {
          let parsedDetails = null;
          try {
            if (mb.stall_details) {
              parsedDetails = JSON.parse(mb.stall_details);
            }
          } catch (e) {}

          if (Array.isArray(parsedDetails) && parsedDetails.length > 0) {
            parsedDetails.forEach(item => {
              const days = item.days || [];
              if (days.includes(dayOfWeek)) {
                const cleanName = (item.name || '').replace(/[\[\]]/g, '').trim();
                if (cleanName) {
                  occupied.push(cleanName);
                  occupied.push(`[${cleanName}]`);
                }
              }
            });
          } else {
            const selDaysStr = String(mb.selected_days || '').toLowerCase();
            let dayActive = false;
            if (dayOfWeek === 3 && (selDaysStr.includes('wed') || selDaysStr.includes('พุธ'))) dayActive = true;
            if (dayOfWeek === 6 && (selDaysStr.includes('sat') || selDaysStr.includes('เสาร์'))) dayActive = true;
            if (dayOfWeek === 0 && (selDaysStr.includes('sun') || selDaysStr.includes('อาทิตย์'))) dayActive = true;

            if (dayActive && mb.stalls) {
              mb.stalls.split(',').forEach(s => {
                const cleanS = s.replace(/[\[\]]/g, '').trim();
                if (cleanS) {
                  occupied.push(cleanS);
                  occupied.push(`[${cleanS}]`);
                }
              });
            }
          }
        }
      });
    }
    return occupied;
  }, [newMonthlyStartDate, monthlyList]);

  // Fetch transactions for active contract
  const fetchMonthlyTransactions = useCallback(async (bookingId) => {
    if (!bookingId) return;
    setLoadingMonthlyTxns(true);
    try {
      const data = await fetchTxnsService(bookingId);
      setActiveMonthlyTransactions(data);
    } catch (err) {
      console.error(err);
      setActiveMonthlyTransactions([]);
    } finally {
      setLoadingMonthlyTxns(false);
    }
  }, []);

  // Modal Openers
  const handleOpenNewMonthlyModal = useCallback(() => {
    fetchMonthlyBookings();
    setIsEditingMonthlyMode(false);
    setEditingMonthlyId(null);
    setNewMonthlyStartDate(new Date().toISOString().split('T')[0]);
    setNewMonthlyDays({ wed: true, fri: false, sat: true, sun: true });
    setNewMonthlyCustomerType('Standard');
    setNewMonthlyStallsWed([]);
    setNewMonthlyStallsFri([]);
    setNewMonthlyStallsSat([]);
    setNewMonthlyStallsSun([]);
    setNewMonthlyStorageFee('');
    setNewMonthlyElecUnit('');
    setNewMonthlyCustomPrice('');
    setNewMonthlyBookerName('');
    setNewMonthlyProduct('');
    setNewMonthlyPhone('');
    setNewMonthlyNote('');
    setShowAddStallSelectWed(false);
    setShowAddStallSelectFri(false);
    setShowAddStallSelectSat(false);
    setShowAddStallSelectSun(false);
    setStallFilterWed('');
    setStallFilterFri('');
    setStallFilterSat('');
    setStallFilterSun('');
    setShowNewMonthlyModal(true);
  }, [fetchMonthlyBookings]);

  const handleOpenNewMonthlyFromExisting = useCallback((item, nextStartDate, carryStorageFee = 0) => {
    if (!item) return;
    fetchMonthlyBookings();
    setIsEditingMonthlyMode(false);
    setEditingMonthlyId(null);

    const startStr = nextStartDate || new Date().toISOString().split('T')[0];
    setNewMonthlyStartDate(startStr);

    const selDaysStr = String(item.selected_days || '').toLowerCase();
    setNewMonthlyDays({
      wed: selDaysStr.includes('wed') || selDaysStr.includes('พุธ'),
      fri: selDaysStr.includes('fri') || selDaysStr.includes('ศุกร์'),
      sat: selDaysStr.includes('sat') || selDaysStr.includes('เสาร์'),
      sun: selDaysStr.includes('sun') || selDaysStr.includes('อาทิตย์')
    });

    setNewMonthlyCustomerType(item.customer_type || 'Standard');
    setNewMonthlyStallsWed([]);
    setNewMonthlyStallsFri([]);
    setNewMonthlyStallsSat([]);
    setNewMonthlyStallsSun([]);
    setNewMonthlyStorageFee(carryStorageFee > 0 ? String(carryStorageFee) : '');
    setNewMonthlyElecUnit(item.elec_unit ? String(item.elec_unit) : '');
    setNewMonthlyCustomPrice('');
    setNewMonthlyBookerName(item.booker_name || '');
    setNewMonthlyProduct(item.product || '');
    setNewMonthlyPhone(item.phone || '');
    setNewMonthlyNote(`ย้ายมาจากล็อค ${cleanStallName(item.stalls || '')}`);
    setShowAddStallSelectWed(false);
    setShowAddStallSelectFri(false);
    setShowAddStallSelectSat(false);
    setShowAddStallSelectSun(false);
    setStallFilterWed('');
    setStallFilterFri('');
    setStallFilterSat('');
    setStallFilterSun('');
    setShowNewMonthlyModal(true);
  }, [fetchMonthlyBookings]);

  const handleOpenEditMonthlyModal = useCallback((item) => {
    if (!item) return;
    fetchMonthlyBookings();
    setIsEditingMonthlyMode(true);
    setEditingMonthlyId(item.id);
    setNewMonthlyStartDate(item.start_date);
    setNewMonthlyCustomerType(item.customer_type || 'Standard');
    setNewMonthlyBookerName(item.booker_name || '');
    setNewMonthlyProduct(item.product || '');
    setNewMonthlyPhone(formatPhoneDisplay(item.phone));
    setNewMonthlyNote(item.note || '');
    setNewMonthlyStorageFee(String(item.storage_fee || ''));
    setNewMonthlyElecUnit(String(item.elec_unit || ''));
    setNewMonthlyCustomPrice((item.customer_type === 'VIP' || item.customer_type === 'Room') ? String(item.total_price || '0') : '');

    const daysStr = String(item.selected_days || '').toLowerCase();
    setNewMonthlyDays({
      wed: daysStr.includes('wed') || daysStr.includes('พุธ'),
      fri: daysStr.includes('fri') || daysStr.includes('ศุกร์'),
      sat: daysStr.includes('sat') || daysStr.includes('เสาร์'),
      sun: daysStr.includes('sun') || daysStr.includes('อาทิตย์')
    });

    let details = [];
    try {
      details = JSON.parse(item.stall_details || '[]');
    } catch (e) {}

    const wedStalls = [];
    const friStalls = [];
    const satStalls = [];
    const sunStalls = [];
    details.forEach(st => {
      const dList = st.days || [];
      if (dList.includes(3)) wedStalls.push(st.name);
      if (dList.includes(5)) friStalls.push(st.name);
      if (dList.includes(6)) satStalls.push(st.name);
      if (dList.includes(0)) sunStalls.push(st.name);
    });
    setNewMonthlyStallsWed(wedStalls);
    setNewMonthlyStallsFri(friStalls);
    setNewMonthlyStallsSat(satStalls);
    setNewMonthlyStallsSun(sunStalls);

    setEditMonthlyPaidAmount(String(item.paid_amount || '0'));
    setEditMonthlyStatus(item.status || 'ค้างชำระ');
    setEditMonthlyRenewalStatus(item.renewal_status || '');

    setShowAddStallSelectWed(false);
    setShowAddStallSelectFri(false);
    setShowAddStallSelectSat(false);
    setShowAddStallSelectSun(false);
    setStallFilterWed('');
    setStallFilterFri('');
    setStallFilterSat('');
    setStallFilterSun('');
    setShowNewMonthlyModal(true);
  }, [fetchMonthlyBookings]);

  const handleOpenBulkRenewModal = useCallback(() => {
    setShowBulkRenewModal(true);
    const monthsAvailable = sortThaiMonthsDescending(
      Array.from(new Set(monthlyList.map(item => formatBookingMonth(item.booking_month)).filter(m => m !== '-')))
    );
    const fromMonth = monthlyMonthFilter === 'ทั้งหมด' ? (monthsAvailable[0] || '') : monthlyMonthFilter;
    setBulkRenewFromMonth(fromMonth);
    setBulkRenewToMonth(computeNextMonthThai(fromMonth));
    setBulkRenewCheckedIds([]);
    setBulkRenewEditData({});
  }, [monthlyList, monthlyMonthFilter]);

  const handleOpenMonthlyPaymentModal = useCallback(async (targetBooking) => {
    const isSyntheticEvent = targetBooking && (targetBooking.nativeEvent || targetBooking._reactName || typeof targetBooking.preventDefault === 'function');
    const booking = (!isSyntheticEvent && targetBooking && typeof targetBooking === 'object' && targetBooking.id)
      ? targetBooking
      : activeMonthlyBooking;

    if (!booking || !booking.id) {
      console.warn("handleOpenMonthlyPaymentModal: No valid monthly booking provided", { targetBooking, activeMonthlyBooking });
      showAlert("กรุณาเลือกลูกค้ารายเดือนที่ต้องการชำระเงินก่อน", "แจ้งเตือน", true);
      return;
    }

    // Check if customer has earlier unpaid monthly contracts (e.g. October not fully paid when attempting to pay November)
    const earlierDebts = findEarlierUnpaidContracts(booking, monthlyList);
    if (earlierDebts.length > 0) {
      const debtDetails = earlierDebts.map(d => {
        const rem = d.remaining !== undefined ? d.remaining : Math.max(0, parseNumber(d.total_price || 0) - parseNumber(d.paid_amount || 0));
        return `• รอบเดือน ${formatBookingMonth(d.booking_month)}: ล็อค ${cleanStallName(d.stalls) || '-'} ค้างชำระ ${rem.toLocaleString()} บ.`;
      }).join('\n');

      const isConfirmed = await showConfirm({
        title: '⚠️ แจ้งเตือน: มียอดค้างชำระเดือนก่อนหน้า',
        message: `ลูกค้ารายนี้ (${booking.booker_name}) ยังมียอดค้างชำระในรอบเดือนก่อนหน้า:\n\n${debtDetails}\n\nคุณกำลังจะเปิดรับชำระเงินสำหรับรอบเดือน "${formatBookingMonth(booking.booking_month)}"\nต้องการดำเนินการต่อหรือไม่?`,
        confirmText: 'รับชำระเงินรอบนี้ต่อ',
        cancelText: 'ย้อนกลับไปชำระเดือนก่อนหน้า',
        isDanger: true
      });
      if (!isConfirmed) return;
    }

    setActiveMonthlyBooking(booking);
    const isRoom = booking.customer_type === 'Room';
    const remainingRent = Math.max(0, parseNumber(booking.total_price || 0) - parseNumber(booking.paid_amount || 0));
    const initRentStr = isRoom ? (remainingRent > 0 ? String(remainingRent) : '') : '';

    setMonthlyPaymentForm({
      date: new Date().toISOString().split('T')[0],
      amount: initRentStr,
      rent_amt: initRentStr,
      elec_amt: '',
      water_amt: '',
      method: '',
      note: '',
      slip_base64: null,
      slip_file: null
    });
    setSlipPreviewUrl(null);
    setShowMonthlyPaymentModal(true);
    if (booking.id) {
      fetchMonthlyTransactions(booking.id);
    }
  }, [activeMonthlyBooking, monthlyList, showConfirm, fetchMonthlyTransactions, showAlert]);

  // CRUD Operations Handlers
  const handleCreateNewMonthlyBooking = useCallback(async (e) => {
    if (e?.preventDefault) e.preventDefault();
    setLoadingMonthly(true);
    try {
      const res = await withRetryOnJwtFuture(() => createMonthlyBooking({
        adminUser,
        bookerName: newMonthlyBookerName,
        phone: newMonthlyPhone,
        startDate: newMonthlyStartDate,
        days: newMonthlyDays,
        stallsWed: newMonthlyStallsWed,
        stallsFri: newMonthlyStallsFri,
        stallsSat: newMonthlyStallsSat,
        stallsSun: newMonthlyStallsSun,
        stallsMaster: stalls,
        customerType: newMonthlyCustomerType,
        product: newMonthlyProduct,
        note: newMonthlyNote,
        elecUnit: newMonthlyElecUnit,
        storageFee: newMonthlyStorageFee,
        customPrice: newMonthlyCustomPrice
      }));
      showAlert(`จองล็อครายเดือนสำเร็จ สำหรับคุณ "${newMonthlyBookerName}"`, "สำเร็จ");
      setShowNewMonthlyModal(false);
      fetchMonthlyBookings();
      broadcastBookingSync({ type: SYNC_EVENT_TYPES.MONTHLY_MUTATION });
      return res;
    } catch (err) {
      console.error(err);
      showAlert("เกิดข้อผิดพลาดในการบันทึกจองรายเดือน: " + err.message, "ข้อผิดพลาด", true);
    } finally {
      setLoadingMonthly(false);
    }
  }, [
    adminUser, newMonthlyBookerName, newMonthlyPhone, newMonthlyStartDate, newMonthlyDays,
    newMonthlyStallsWed, newMonthlyStallsFri, newMonthlyStallsSat, newMonthlyStallsSun, stalls, newMonthlyCustomerType,
    newMonthlyProduct, newMonthlyNote, newMonthlyElecUnit, newMonthlyStorageFee,
    newMonthlyCustomPrice, showAlert, fetchMonthlyBookings
  ]);

  const handleSaveEditedMonthlyBooking = useCallback(async () => {
    setLoadingMonthly(true);
    try {
      await withRetryOnJwtFuture(() => updateMonthlyBooking({
        editingMonthlyId,
        bookerName: newMonthlyBookerName,
        phone: newMonthlyPhone,
        startDate: newMonthlyStartDate,
        days: newMonthlyDays,
        stallsWed: newMonthlyStallsWed,
        stallsFri: newMonthlyStallsFri,
        stallsSat: newMonthlyStallsSat,
        stallsSun: newMonthlyStallsSun,
        stallsMaster: stalls,
        customerType: newMonthlyCustomerType,
        product: newMonthlyProduct,
        note: newMonthlyNote,
        elecUnit: newMonthlyElecUnit,
        storageFee: newMonthlyStorageFee,
        customPrice: newMonthlyCustomPrice,
        editStatus: editMonthlyStatus,
        editPaidAmount: editMonthlyPaidAmount,
        editRenewalStatus: editMonthlyRenewalStatus
      }));
      showAlert("แก้ไขการจองรายเดือนสำเร็จ", "สำเร็จ");
      setShowNewMonthlyModal(false);
      if (activeMonthlyBooking && activeMonthlyBooking.id === editingMonthlyId) {
        setActiveMonthlyBooking(null);
        setActiveMonthlyTransactions([]);
      }
      fetchMonthlyBookings();
      broadcastBookingSync({ type: SYNC_EVENT_TYPES.MONTHLY_MUTATION });
    } catch (err) {
      console.error(err);
      showAlert("เกิดข้อผิดพลาดในการบันทึกการแก้ไข: " + err.message, "ข้อผิดพลาด", true);
    } finally {
      setLoadingMonthly(false);
    }
  }, [
    editingMonthlyId, newMonthlyBookerName, newMonthlyPhone, newMonthlyStartDate, newMonthlyDays,
    newMonthlyStallsWed, newMonthlyStallsFri, newMonthlyStallsSat, newMonthlyStallsSun, stalls, newMonthlyCustomerType,
    newMonthlyProduct, newMonthlyNote, newMonthlyElecUnit, newMonthlyStorageFee,
    newMonthlyCustomPrice, editMonthlyStatus, editMonthlyPaidAmount, editMonthlyRenewalStatus,
    activeMonthlyBooking, showAlert, fetchMonthlyBookings
  ]);

  const handleUpdateMonthlyItem = useCallback(async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!selectedMonthlyItem) return;
    setLoadingMonthly(true);
    try {
      await withRetryOnJwtFuture(() => updateMonthlyItemQuick(selectedMonthlyItem));
      showAlert("อัปเดตข้อมูลผู้เช่ารายเดือนสำเร็จ", "สำเร็จ");
      if (activeMonthlyBooking && activeMonthlyBooking.id === selectedMonthlyItem.id) {
        setActiveMonthlyBooking({ ...activeMonthlyBooking, ...selectedMonthlyItem });
      }
      setSelectedMonthlyItem(null);
      fetchMonthlyBookings();
      broadcastBookingSync({ type: SYNC_EVENT_TYPES.MONTHLY_MUTATION });
    } catch (err) {
      console.error(err);
      showAlert("เกิดข้อผิดพลาดในการอัปเดต: " + err.message, "ข้อผิดพลาด", true);
    } finally {
      setLoadingMonthly(false);
    }
  }, [selectedMonthlyItem, activeMonthlyBooking, showAlert, fetchMonthlyBookings]);

  const handleDeleteMonthlyBooking = useCallback(async (item) => {
    setLoadingMonthly(true);
    try {
      const res = await deleteMonthlyBooking(item, adminUser, showConfirm);
      if (res?.success) {
        showAlert(res.mode === 'soft_delete' ? "ยกเลิกสัญญาจองรายเดือนสำเร็จ (เก็บประวัติบัญชีเรียบร้อย)" : "ลบข้อมูลการจองรายเดือนสำเร็จ", "สำเร็จ");
        if (activeMonthlyBooking && activeMonthlyBooking.id === item.id) {
          setActiveMonthlyBooking(null);
          setActiveMonthlyTransactions([]);
        }
        fetchMonthlyBookings();
        broadcastBookingSync({ type: SYNC_EVENT_TYPES.MONTHLY_MUTATION });
      }
    } catch (err) {
      console.error(err);
      showAlert(err.message, "ข้อผิดพลาด", true);
    } finally {
      setLoadingMonthly(false);
    }
  }, [adminUser, showConfirm, activeMonthlyBooking, showAlert, fetchMonthlyBookings]);

  const handleToggleNonRenewal = useCallback(async (item) => {
    if (!adminUser) {
      showAlert("กรุณาเข้าสู่ระบบก่อนทำรายการ", "แจ้งเตือน", true);
      return;
    }
    if (!item?.id) return;

    const isCurrentlyNonRenewal = item.renewal_status === 'ไม่ต่อสัญญา';
    const isConfirmed = await showConfirm({
      title: isCurrentlyNonRenewal ? 'ยืนยันยกเลิกการแจ้งไม่ต่อสัญญา' : '⚠️ ยืนยันการแจ้งไม่ต่อสัญญา',
      message: isCurrentlyNonRenewal
        ? `ต้องการยกเลิกสถานะ "ไม่ต่อสัญญา" และเปิดให้ต่อสัญญาตามปกติสำหรับคุณ "${item.booker_name}" (ล็อค ${item.stalls}) หรือไม่?`
        : `คุณกำลังจะตั้งค่า "ไม่ต่อสัญญา" ให้กับคุณ "${item.booker_name}" (ล็อค ${item.stalls}) สำหรับรอบเดือนถัดไป\n\nเมื่อตั้งค่านี้ ระบบจะไม่นำลูกค้ารายนี้เข้าสู่รอบต่อสัญญาแบบกลุ่ม\n\nยืนยันทำรายการหรือไม่?`,
      confirmText: isCurrentlyNonRenewal ? 'เปิดให้ต่อสัญญาตามปกติ' : 'ยืนยันแจ้งไม่ต่อสัญญา',
      cancelText: 'ยกเลิก',
      isDanger: !isCurrentlyNonRenewal
    });
    if (!isConfirmed) return;

    setLoadingMonthly(true);
    try {
      const newStatus = await toggleMonthlyNonRenewal(item, adminUser);
      showAlert(newStatus === 'ไม่ต่อสัญญา' ? "บันทึกแจ้งไม่ต่อสัญญาแล้ว" : "ยกเลิกการแจ้งไม่ต่อสัญญาแล้ว", "สำเร็จ");

      let restoredTotalPrice = item.total_price;
      let restoredStatus = item.status;
      let restoredStorageFee = item.storage_fee;
      const hadMoveOut = Boolean(item.move_out_date || String(item.note || '').includes('[MOVE_OUT:'));
      if (newStatus === '' && hadMoveOut) {
        const origStorageMatch = String(item.note || '').match(/\[ORIG_STORAGE:(\d+(?:\.\d+)?)\]/);
        if (origStorageMatch) {
          restoredStorageFee = parseFloat(origStorageMatch[1]) || 0;
        }
        const itemWithRestoredStorage = { ...item, storage_fee: restoredStorageFee };
        const range = getMonthRangeForMonthlyItem(itemWithRestoredStorage);
        if (range?.lastDayStr) {
          const fullMonthCalc = calculateMoveOutProrata(itemWithRestoredStorage, stalls, range.lastDayStr);
          if (fullMonthCalc && fullMonthCalc.netShouldPay > 0) {
            restoredTotalPrice = fullMonthCalc.netShouldPay;
            const paidAmt = parseFloat(item.paid_amount) || 0;
            restoredStatus = paidAmt >= restoredTotalPrice ? 'ชำระแล้ว' : (paidAmt > 0 ? 'ชำระบางส่วน' : 'ค้างชำระ');
            try {
              await fetch('/api/monthly/status', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  id: item.id,
                  total_price: restoredTotalPrice,
                  storage_fee: restoredStorageFee,
                  status: restoredStatus
                })
              });
            } catch (e) {}
          }
        }
      }

      const clearedPatch = newStatus === ''
        ? {
            renewal_status: '',
            move_out_date: null,
            move_out_note: null,
            total_price: restoredTotalPrice,
            storage_fee: restoredStorageFee,
            status: restoredStatus,
            note: String(item.note || '').replace(/\[ย้ายออก:.*?\]/g, '').replace(/\[MOVE_OUT:.*?\]/g, '').replace(/\[ORIG_STORAGE:.*?\]/g, '').replace(/\s*\|\s*$/, '').trim()
          }
        : { renewal_status: newStatus };
      setMonthlyList(prev => prev.map(m => m.id === item.id ? { ...m, ...clearedPatch } : m));
      if (activeMonthlyBooking && activeMonthlyBooking.id === item.id) {
        setActiveMonthlyBooking({ ...activeMonthlyBooking, ...clearedPatch });
      }
      await fetchMonthlyBookings();
      broadcastBookingSync({ type: SYNC_EVENT_TYPES.MONTHLY_MUTATION });
    } catch (err) {
      console.error(err);
      showAlert("เกิดข้อผิดพลาดในการบันทึกสถานะ: " + err.message, "ข้อผิดพลาด", true);
    } finally {
      setLoadingMonthly(false);
    }
  }, [adminUser, showConfirm, activeMonthlyBooking, showAlert, fetchMonthlyBookings]);

  const handleOpenMoveOutModal = useCallback((item) => {
    if (!adminUser) {
      showAlert("กรุณาเข้าสู่ระบบก่อนทำรายการ", "แจ้งเตือน", true);
      return;
    }
    if (!item?.id) return;
    setMoveOutTargetItem(item);
    setShowMoveOutModal(true);
  }, [adminUser, showAlert]);

  const handleConfirmMoveOut = useCallback(async ({ item, moveOutDate, moveOutNote, newTotalPrice, newElecPrice, newStorageFee }) => {
    if (!adminUser) {
      showAlert("กรุณาเข้าสู่ระบบก่อนทำรายการ", "แจ้งเตือน", true);
      return;
    }
    if (!item?.id || !moveOutDate) return;

    setLoadingMonthly(true);
    try {
      const monthRange = getMonthRangeForMonthlyItem(item);
      const result = await processMonthlyMoveOut({
        item,
        moveOutDate,
        moveOutNote,
        newTotalPrice,
        newElecPrice,
        newStorageFee,
        adminUser,
        monthRange
      });

      showAlert(`บันทึกแจ้งย้ายออกเรียบร้อยแล้ว (${result.move_out_note}) และเคลียร์ผังหลังวันย้ายออกแล้ว`, "สำเร็จ");
      setMonthlyList(prev => prev.map(m => m.id === item.id ? { ...m, ...result } : m));
      if (activeMonthlyBooking && activeMonthlyBooking.id === item.id) {
        setActiveMonthlyBooking({
          ...activeMonthlyBooking,
          ...result
        });
      }
      setShowMoveOutModal(false);
      setMoveOutTargetItem(null);
      await fetchMonthlyBookings();
      broadcastBookingSync({ type: SYNC_EVENT_TYPES.MONTHLY_MUTATION });
    } catch (err) {
      console.error(err);
      showAlert("เกิดข้อผิดพลาดในการแจ้งย้ายออก: " + err.message, "ข้อผิดพลาด", true);
    } finally {
      setLoadingMonthly(false);
    }
  }, [adminUser, activeMonthlyBooking, showAlert, fetchMonthlyBookings]);

  // Renewal Handlers
  const handleRenewMonthlyBooking = useCallback(async () => {
    if (!activeMonthlyBooking) return;

    const targetMonth = computeNextMonthThai(formatBookingMonth(activeMonthlyBooking.booking_month));
    const activeKey = getCustomerIdentityKey(activeMonthlyBooking);
    const cleanActiveStalls = cleanStallName(activeMonthlyBooking.stalls);

    // Check if customer already has a contract in target month with DIFFERENT stalls (Moved)
    let movedContract = null;
    if (activeKey && !activeKey.startsWith('UNIQUE_')) {
      movedContract = monthlyList.find(mb =>
        formatBookingMonth(mb.booking_month) === targetMonth &&
        getCustomerIdentityKey(mb) === activeKey &&
        cleanStallName(mb.stalls) !== cleanActiveStalls
      );
    }

    let confirmMsg = `ยืนยันการต่อสัญญาสำหรับ "${activeMonthlyBooking.booker_name}" (ล็อค ${activeMonthlyBooking.stalls}) ไปยังรอบเดือนถัดไป หรือไม่?`;
    let confirmTitle = 'ยืนยันการต่อสัญญารายเดือน';
    let confirmBtn = 'ต่อสัญญา';

    if (movedContract) {
      confirmTitle = 'แจ้งเตือน: พบสัญญาย้ายล็อคในเดือนถัดไป';
      confirmMsg = `⚠️ แจ้งเตือน: พบว่าคุณ "${activeMonthlyBooking.booker_name}" มีสัญญาในรอบเดือน ${targetMonth} ที่ล็อค ${cleanStallName(movedContract.stalls)} อยู่แล้ว\n\nต้องการต่อสัญญาสำหรับล็อคเดิม (${cleanActiveStalls}) เพิ่มอีก 1 สัญญาใช่หรือไม่?`;
      confirmBtn = 'ยืนยันต่อเพิ่มอีกสัญญา';
    }

    const isConfirmed = await showConfirm({
      title: confirmTitle,
      message: confirmMsg,
      confirmText: confirmBtn,
      cancelText: 'ยกเลิก'
    });
    if (!isConfirmed) return;

    setLoadingMonthly(true);
    try {
      const { nextMonthFormatted } = await withRetryOnJwtFuture(() => renewSingleMonthlyBooking({
        activeMonthlyBooking,
        stallsMaster: stalls
      }));
      showAlert(`ต่อสัญญาผู้เช่า "${activeMonthlyBooking.booker_name}" ไปยังรอบเดือน ${nextMonthFormatted} เรียบร้อยแล้ว`, "สำเร็จ");
      fetchMonthlyBookings();
      broadcastBookingSync({ type: SYNC_EVENT_TYPES.MONTHLY_MUTATION });
    } catch (err) {
      console.error(err);
      showAlert("เกิดข้อผิดพลาดในการต่อสัญญา: " + err.message, "ข้อผิดพลาด", true);
    } finally {
      setLoadingMonthly(false);
    }
  }, [activeMonthlyBooking, showConfirm, stalls, showAlert, fetchMonthlyBookings, monthlyList, cleanStallName, formatBookingMonth]);

  const handleBulkRenewSubmit = useCallback(async () => {
    setLoadingMonthly(true);
    try {
      const { successCount, skippedCount, conflictErrors } = await withRetryOnJwtFuture(() => renewBulkMonthlyBookings({
        bulkRenewCheckedIds,
        monthlyList,
        bulkRenewEditData,
        stallsMaster: stalls
      }));
      
      let message = `ต่อสัญญากลุ่มสำเร็จจำนวน ${successCount} ราย`;
      if (skippedCount > 0) {
        message += ` (ข้าม/ติดจองซ้อน ${skippedCount} ราย)`;
      }
      if (conflictErrors && conflictErrors.length > 0) {
        message += `\n\n⚠️ รายการที่ระบบข้ามเนื่องจากล็อคติดจองซ้อนในรอบเดือน:\n` + conflictErrors.slice(0, 5).join('\n');
        if (conflictErrors.length > 5) {
          message += `\n... และอีก ${conflictErrors.length - 5} รายการ`;
        }
      }

      showAlert(message, conflictErrors?.length > 0 ? "แจ้งเตือนการต่อสัญญา" : "สำเร็จ");
      setShowBulkRenewModal(false);
      setBulkRenewCheckedIds([]);
      setBulkRenewEditData({});
      fetchMonthlyBookings();
      broadcastBookingSync({ type: SYNC_EVENT_TYPES.MONTHLY_MUTATION });
    } catch (err) {
      console.error(err);
      showAlert("เกิดข้อผิดพลาดในการต่อสัญญากลุ่ม: " + err.message, "ข้อผิดพลาด", true);
    } finally {
      setLoadingMonthly(false);
    }
  }, [bulkRenewCheckedIds, monthlyList, bulkRenewEditData, stalls, showAlert, fetchMonthlyBookings]);

  // Print & Receipt Preview Handlers
  const handleShowMonthlyReceiptPreview = useCallback((item, customCounts = null) => {
    if (!item) return;
    setMonthlyReceiptPreviewData({ item, customCounts });
    setShowMonthlyReceiptPreviewModal(true);
  }, []);

  // Payment Handlers
  const isSubmittingPaymentRef = useRef(false);

  const handleMonthlyPaymentSubmit = useCallback(async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (isSubmittingPaymentRef.current || loadingMonthly) {
      console.warn("Blocked duplicate monthly payment submission (already in-flight)");
      return;
    }
    if (!activeMonthlyBooking || !activeMonthlyBooking.id) {
      showAlert("ไม่พบข้อมูลสัญญาที่กำลังเลือก กรุณาเลือกลูกค้ารายเดือนใหม่อีกครั้ง", "ข้อผิดพลาด", true);
      return;
    }

    isSubmittingPaymentRef.current = true;
    setLoadingMonthly(true);
    try {
      const { updatedBooking } = await submitMonthlyPayment({
        activeMonthlyBooking,
        paymentForm: monthlyPaymentForm,
        adminUser
      });
      showAlert("บันทึกการชำระเงินสำเร็จ", "สำเร็จ");
      setShowMonthlyPaymentModal(false);
      setMonthlyPaymentForm({ date: new Date().toISOString().split('T')[0], amount: '', rent_amt: '', elec_amt: '', water_amt: '', method: '', note: '', slip_base64: null, slip_file: null });
      setSlipPreviewUrl(null);
      setActiveMonthlyBooking(updatedBooking);
      fetchMonthlyBookings();
      fetchMonthlyTransactions(updatedBooking.id);
      handleShowMonthlyReceiptPreview(updatedBooking);
    } catch (err) {
      console.error(err);
      showAlert(err.message, "ข้อผิดพลาด", true);
    } finally {
      isSubmittingPaymentRef.current = false;
      setLoadingMonthly(false);
    }
  }, [activeMonthlyBooking, monthlyPaymentForm, adminUser, showAlert, fetchMonthlyBookings, fetchMonthlyTransactions, handleShowMonthlyReceiptPreview, loadingMonthly]);

  const handleDeleteMonthlyTransaction = useCallback(async (txn) => {
    setLoadingMonthly(true);
    try {
      const res = await deleteMonthlyTransaction({
        txn,
        activeMonthlyBooking,
        showConfirm
      });
      if (res?.success) {
        showAlert("ลบรายการชำระเงินสำเร็จ และปรับปรุงยอดคงเหลือเรียบร้อยแล้ว", "สำเร็จ");
        setActiveMonthlyBooking(res.updatedBooking);
        fetchMonthlyBookings();
        fetchMonthlyTransactions(res.updatedBooking.id);
      }
    } catch (err) {
      console.error(err);
      showAlert(err.message, "ข้อผิดพลาด", true);
    } finally {
      setLoadingMonthly(false);
    }
  }, [activeMonthlyBooking, showConfirm, showAlert, fetchMonthlyBookings, fetchMonthlyTransactions]);

  const handleSlipChange = useCallback(async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const localUrl = URL.createObjectURL(file);
    setSlipPreviewUrl(localUrl);

    const reader = new FileReader();
    reader.onload = () => {
      setMonthlyPaymentForm(prev => ({ ...prev, slip_base64: reader.result, slip_file: file }));
    };
    reader.readAsDataURL(file);

    showAlert("กำลังสแกนรูปภาพสลิป...", "ข้อมูล");
    try {
      const { detectedAmount } = await scanSlipFile(file);
      if (detectedAmount) {
        setMonthlyPaymentForm(prev => ({ ...prev, amount: detectedAmount }));
        showAlert(`สแกนสำเร็จ: พบยอดเงิน ${parseFloat(detectedAmount).toLocaleString()} บาท`, "สำเร็จ");
      } else {
        showAlert("สแกนเรียบร้อย แต่ไม่พบยอดเงินที่ชัดเจน โปรดระบุยอดเงินด้วยตนเอง", "แจ้งเตือน");
      }
    } catch (err) {
      console.error(err);
      showAlert("การสแกนสลิปขัดข้อง โปรดระบุยอดเงินด้วยตนเอง", "แจ้งเตือน", true);
    }
  }, [showAlert]);

  // Print Handlers

  const handlePrintMonthlyReceiptDirect = useCallback((item) => {
    if (!item) return;
    const html = generateMonthlyReceiptHTML({
      item,
      stalls,
      adminUser,
      activeMonthlyTransactions
    });
    printReceiptInWindow(html);
  }, [stalls, adminUser, activeMonthlyTransactions]);

  const handlePrintMonthlyReceipt = useCallback(() => {
    if (!monthlyPrintItem) return;
    const html = generateMonthlyReceiptHTML({
      item: monthlyPrintItem,
      stalls,
      adminUser,
      customCounts: {
        satCount: monthlyPrintSatCount,
        sunCount: monthlyPrintSunCount,
        wedCount: monthlyPrintWedCount,
        friCount: monthlyPrintFriCount,
        month: monthlyPrintMonth,
        product: monthlyPrintProduct,
        txnNo: monthlyPrintTxnNo,
        payments: monthlyPrintPayments
      }
    });
    printReceiptInWindow(html);
    setShowMonthlyPrintModal(false);
  }, [
    monthlyPrintItem, stalls, adminUser, monthlyPrintSatCount, monthlyPrintSunCount,
    monthlyPrintWedCount, monthlyPrintFriCount, monthlyPrintMonth, monthlyPrintProduct, monthlyPrintTxnNo,
    monthlyPrintPayments
  ]);

  const handlePrintMonthlyInvoice = useCallback((item) => {
    if (!item) return;
    setInvoicePreviewItem(item);
  }, []);

  // Sync Legacy
  const handleSyncFromLegacySheets = useCallback(async (isSilent = false) => {
    if (!isSilent) {
      const isConfirmed = await showConfirm({
        title: 'ยืนยันการดึงข้อมูลสัญญารายเดือน & บัญชีทั้งหมด',
        message: 'ระบบจะทำการดึงข้อมูลสัญญาและประวัติการชำระเงิน "ทั้งหมดทุกเดือน" จาก Google Sheet มาซิงค์เข้าสู่ระบบใหม่โดยอัตโนมัติ',
        confirmText: 'เริ่มดึงข้อมูล',
        cancelText: 'ยกเลิก'
      });
      if (!isConfirmed) return { success: false };
    }

    setSyncingLegacy(true);
    try {
      const res = await syncMonthlyAndFinanceFromSheets();
      await fetchMonthlyBookings();
      if (!isSilent) {
        showAlert(`ดึงข้อมูลสัญญารายเดือนและบัญชีสำเร็จเรียบร้อยแล้ว!\n• สัญญารายเดือนทั้งหมด: ${res.monthlyCount} รายการ\n• รายการธุรกรรมการเงินทั้งหมด: ${res.txnCount} รายการ`, "ซิงค์สำเร็จ");
      }
      return { success: true, ...res };
    } catch (e) {
      console.error(e);
      if (!isSilent) showAlert("เกิดข้อผิดพลาดในการดึงข้อมูล: " + e.message, "ข้อผิดพลาด", true);
      return { success: false, error: e };
    } finally {
      setSyncingLegacy(false);
    }
  }, [showConfirm, showAlert, fetchMonthlyBookings]);

  return (
    <MonthlyBookingContext.Provider value={{
      // Core Data
      monthlyList,
      setMonthlyList,
      loadingMonthly,
      fetchMonthlyBookings,
      fetchAllMonthly: fetchMonthlyBookings,
      stalls,
      setStalls,

      // Filters & Sorting
      monthlyMonthFilter,
      setMonthlyMonthFilter,
      monthlySearchQuery,
      setMonthlySearchQuery,
      monthlySortField,
      setMonthlySortField,
      monthlySortOrder,
      setMonthlySortOrder,
      filteredMonthlyList,
      showCancelled,
      setShowCancelled,
      handleSortToggle,
      renderSortArrow,

      // Modals Visibility
      showMonthlyMgmtModal,
      setShowMonthlyMgmtModal,
      showNewMonthlyModal,
      setShowNewMonthlyModal,
      showBulkRenewModal,
      setShowBulkRenewModal,
      showInvoicePreviewModal,
      setShowInvoicePreviewModal,
      showMonthlyPaymentModal,
      setShowMonthlyPaymentModal,
      showMonthlyPrintModal,
      setShowMonthlyPrintModal,
      showPreRenewalModal,
      setShowPreRenewalModal,
      showDebtFollowUpModal,
      setShowDebtFollowUpModal,

      // Active Selections
      selectedMonthlyItem,
      setSelectedMonthlyItem,
      activeMonthlyBooking,
      setActiveMonthlyBooking,
      activeMonthlyTransactions,
      setActiveMonthlyTransactions,
      loadingMonthlyTxns,
      invoicePreviewItem,
      setInvoicePreviewItem,
      syncingLegacy,
      setSyncingLegacy,

      // Alert & Confirm Dialogs
      alertInfo,
      setAlertInfo,
      showAlert,
      confirmInfo,
      setConfirmInfo,
      showConfirm,

      // Forms & Pricing
      isEditingMonthlyMode,
      setIsEditingMonthlyMode,
      editingMonthlyId,
      setEditingMonthlyId,
      newMonthlyStartDate,
      setNewMonthlyStartDate,
      newMonthlyCustomerType,
      setNewMonthlyCustomerType,
      newMonthlyBookerName,
      setNewMonthlyBookerName,
      newMonthlyProduct,
      setNewMonthlyProduct,
      newMonthlyPhone,
      setNewMonthlyPhone,
      newMonthlyNote,
      setNewMonthlyNote,
      newMonthlyStorageFee,
      setNewMonthlyStorageFee,
      newMonthlyElecUnit,
      setNewMonthlyElecUnit,
      newMonthlyCustomPrice,
      setNewMonthlyCustomPrice,
      newMonthlyDays,
      setNewMonthlyDays,
      newMonthlyStallsWed,
      setNewMonthlyStallsWed,
      newMonthlyStallsFri,
      setNewMonthlyStallsFri,
      newMonthlyStallsSat,
      setNewMonthlyStallsSat,
      newMonthlyStallsSun,
      setNewMonthlyStallsSun,
      editMonthlyPaidAmount,
      setEditMonthlyPaidAmount,
      editMonthlyStatus,
      setEditMonthlyStatus,
      editMonthlyRenewalStatus,
      setEditMonthlyRenewalStatus,
      getNewMonthlyPricing,
      getOccupiedStallsInRound,

      // Stall Selector helper states
      addStallDropdownRefWed,
      addStallDropdownRefFri,
      addStallDropdownRefSat,
      addStallDropdownRefSun,
      showAddStallSelectWed,
      setShowAddStallSelectWed,
      showAddStallSelectFri,
      setShowAddStallSelectFri,
      showAddStallSelectSat,
      setShowAddStallSelectSat,
      showAddStallSelectSun,
      setShowAddStallSelectSun,
      stallFilterWed,
      setStallFilterWed,
      stallFilterFri,
      setStallFilterFri,
      stallFilterSat,
      setStallFilterSat,
      stallFilterSun,
      setStallFilterSun,

      // Payment Form
      monthlyPaymentForm,
      setMonthlyPaymentForm,
      slipPreviewUrl,
      setSlipPreviewUrl,
      fullScreenSlipUrl,
      setFullScreenSlipUrl,

      // Bulk Renew
      bulkRenewFromMonth,
      setBulkRenewFromMonth,
      bulkRenewToMonth,
      setBulkRenewToMonth,
      bulkRenewCheckedIds,
      setBulkRenewCheckedIds,
      bulkRenewEditData,
      setBulkRenewEditData,
      bulkRenewEditingItem,
      setBulkRenewEditingItem,

      // Print States
      monthlyPrintItem,
      setMonthlyPrintItem,
      monthlyPrintMonth,
      setMonthlyPrintMonth,
      monthlyPrintProduct,
      setMonthlyPrintProduct,
      monthlyPrintSatCount,
      setMonthlyPrintSatCount,
      monthlyPrintSunCount,
      setMonthlyPrintSunCount,
      monthlyPrintWedCount,
      setMonthlyPrintWedCount,
      monthlyPrintFriCount,
      setMonthlyPrintFriCount,
      monthlyPrintTxnNo,
      setMonthlyPrintTxnNo,
      monthlyPrintPayments,
      setMonthlyPrintPayments,

      // Action Handlers
      handleOpenDebtFollowUpModal: () => setShowDebtFollowUpModal(true),
      handleOpenNewMonthlyModal,
      handleOpenNewMonthlyFromExisting,
      handleOpenEditMonthlyModal,
      handleOpenBulkRenewModal,
      handleOpenMonthlyPaymentModal,
      handleCreateNewMonthlyBooking,
      handleSaveEditedMonthlyBooking,
      handleUpdateMonthlyItem,
      handleDeleteMonthlyBooking,
      handleToggleNonRenewal,
      showMoveOutModal,
      setShowMoveOutModal,
      moveOutTargetItem,
      handleOpenMoveOutModal,
      handleConfirmMoveOut,
      handleRenewMonthlyBooking,
      handleBulkRenewSubmit,
      handleMonthlyPaymentSubmit,
      handleDeleteMonthlyTransaction,
      handleSlipChange,
      handlePrintMonthlyReceiptDirect,
      handlePrintMonthlyReceipt,
      handleShowMonthlyReceiptPreview,
      showMonthlyReceiptPreviewModal,
      setShowMonthlyReceiptPreviewModal,
      monthlyReceiptPreviewData,
      handlePrintMonthlyInvoice,
      handleSyncFromLegacySheets,
      fetchMonthlyTransactions,
      orphanBookingsCount,
      loadingCleanup,
      handleCleanupOrphans,
      checkOrphans,

      // Utility re-exports
      cleanStallName,
      formatBookingMonth,
      sortThaiMonthsDescending,
      computeNextMonthThai,
      getCustomerIdentityKey,
      getDayOccurrences,
      parseNumber,
      adminUser
    }}>
      {children}
    </MonthlyBookingContext.Provider>
  );
}

export function useMonthlyBooking() {
  const context = useContext(MonthlyBookingContext);
  if (!context) {
    throw new Error('useMonthlyBooking must be used within a MonthlyBookingProvider');
  }
  return context;
}
