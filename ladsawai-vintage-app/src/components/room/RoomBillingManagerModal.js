'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { copyReceiptImage, shareReceiptImage } from '@/utils/receiptImageHelper';
import { useRoom } from '@/context/RoomContext';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { isAdminOrAbove } from '@/utils/rolePermissions';
import { DEFAULT_ROOM_WATER_RATE, DEFAULT_ROOM_ELEC_RATE } from '@/config/roomRatesConfig';
import { supabase } from '@/lib/supabase';
import { scanRoomSlipFile, uploadRoomSlipPhoto } from '@/services/room/roomSlipService';
import { printRoomMonthlyReceipt80mm } from '@/services/room/roomThermalPrintService';
import { getBangkokTodayIso } from '@/services/room/roomContractExpiryService';
import { formatRoomPaymentType } from '@/services/room/roomFinanceExportService';
import {
  X, Search, CreditCard, Banknote, Printer, Droplet, Zap,
  Plus, Upload, Sparkles, AlertCircle, Check, Loader2, FileText, Trash2, Copy, Share2, Camera, Image as ImageIcon, RotateCcw
} from 'lucide-react';
import RoomQuickMeterModal from './RoomQuickMeterModal';
import RoomMeterPhotoLightbox from './RoomMeterPhotoLightbox';
import { extractMeterPhotos } from '@/services/room/roomMeterPhotoService';

function formatShortThaiMonth(billingMonth) {
  if (!billingMonth || !String(billingMonth).includes('-')) return billingMonth || '-';
  const [yStr, mStr] = String(billingMonth).split('-');
  const shortMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const mIdx = parseInt(mStr, 10) - 1;
  const thaiYr = (parseInt(yStr, 10) + 543) % 100;
  return `${shortMonths[mIdx] || mStr} ${String(thaiYr).padStart(2, '0')}`;
}

function toBangkokDateIso(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts).slice(0, 10);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
}

export default function RoomBillingManagerModal({ isOpen, onClose, onOpenInvoice, initialRoomId = null }) {
  const {
    rooms, contracts, invoices, meterReadings,
    selectedMonth, setSelectedMonth,
    markInvoicePaid, deleteRoomPayment, resetRoomMonthBilling,
    showToast, showConfirm
  } = useRoom();
  const { adminUser } = useAuthAdmin();
  const canDeleteAnyDay = isAdminOrAbove(adminUser);

  const [search, setSearch] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState(initialRoomId);
  const [mobilePanel, setMobilePanel] = useState(initialRoomId ? 'detail' : 'list');
  const [slipLightboxUrl, setSlipLightboxUrl] = useState(null);
  const [txns, setTxns] = useState([]);
  const [loadingTxns, setLoadingTxns] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [resettingBilling, setResettingBilling] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialRoomId) {
      setSelectedRoomId(initialRoomId);
      setMobilePanel('detail');
    } else {
      setMobilePanel('list');
    }
  }, [isOpen, initialRoomId]);

  const handlePrintReceipt80mm = () => {
    if (!selectedRow?.invoice) return;
    const ok = printRoomMonthlyReceipt80mm({
      invoice: selectedRow.invoice,
      room: selectedRow.room,
      contract: selectedRow.contract,
      txns,
      reading: selectedRow.reading
    });
    if (!ok) {
      showToast('กรุณาอนุญาตป๊อปอัพเพื่อพิมพ์ใบเสร็จ 80mm', 'แจ้งเตือน', true);
    }
  };

  const todayStr = getBangkokTodayIso();
  const [meterModal, setMeterModal] = useState({ isOpen: false, room: null, contract: null, reading: null, invoice: null });
  const [lightboxState, setLightboxState] = useState({ isOpen: false, room: null, contract: null, reading: null, invoice: null });

  // Payment sub-modal
  const [payModal, setPayModal] = useState({ isOpen: false, invoice: null });
  const [payDate, setPayDate] = useState(() => getBangkokTodayIso());
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('');
  const [payNote, setPayNote] = useState('');
  const [slipFile, setSlipFile] = useState(null);
  const [slipPreview, setSlipPreview] = useState('');
  const [scanningSlip, setScanningSlip] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payErr, setPayErr] = useState('');
  const [receiptPreviewOpen, setReceiptPreviewOpen] = useState(false);
  const receiptCardRef = useRef(null);

  const billingMonth = selectedMonth || new Date().toISOString().slice(0, 7);

  const rows = useMemo(() => {
    const activeContracts = (contracts || []).filter(c => c.status === 'active');
    const q = search.trim().toLowerCase();
    return activeContracts
      .map(contract => {
        const room = (rooms || []).find(r => r.id === contract.room_id || r.room_no === contract.room_no);
        if (!room) return null;
        const invoice = (invoices || []).find(i => i.room_id === room.id && i.billing_month === billingMonth) || null;
        const reading = (meterReadings || []).find(m => m.room_id === room.id && m.billing_month === billingMonth) || null;
        return { room, contract, invoice, reading };
      })
      .filter(Boolean)
      .filter(({ room, contract }) => {
        if (!q) return true;
        return (
          String(room.room_no || '').toLowerCase().includes(q) ||
          String(contract.tenant_name || '').toLowerCase().includes(q) ||
          String(contract.phone || '').includes(q)
        );
      });
  }, [rooms, contracts, invoices, meterReadings, billingMonth, search]);

  const selectedRow = useMemo(
    () => rows.find(r => r.room.id === selectedRoomId) || rows[0] || null,
    [rows, selectedRoomId]
  );

  const fetchTxnsForRoom = useCallback(async (roomId) => {
    if (!roomId) {
      setTxns([]);
      return;
    }
    setLoadingTxns(true);
    try {
      let { data, error } = await supabase
        .from('room_payments')
        .select('id, invoice_id, amount, payment_method, payment_date, payment_type, created_at, slip_url, note')
        .eq('room_id', roomId)
        .order('payment_date', { ascending: false });

      if (error && /column|does not exist|42703/i.test(String(error.message || ''))) {
        const fallback = await supabase
          .from('room_payments')
          .select('id, invoice_id, amount, payment_method, payment_date, created_at, slip_url, note')
          .eq('room_id', roomId)
          .order('payment_date', { ascending: false });
        data = fallback.data;
        error = fallback.error;
      }

      if (!error && data) {
        setTxns(data.map(p => ({
          id: p.id,
          invoice_id: p.invoice_id,
          amount: Number(p.amount || 0),
          payment_method: p.payment_method || 'cash',
          payment_type: p.payment_type || (p.invoice_id ? 'monthly_rent' : 'move_in_deposit'),
          created_at: p.payment_date || p.created_at,
          recorded_at: p.created_at || p.payment_date,
          slip_url: p.slip_url || null,
          note: p.note || ''
        })));
      } else {
        setTxns([]);
      }
    } catch {
      setTxns([]);
    } finally {
      setLoadingTxns(false);
    }
  }, []);

  const handleDeletePayment = async (txn) => {
    if (!txn?.id || deletingId) return;
    const inv = txn.invoice_id ? (invoices || []).find(i => i.id === txn.invoice_id) || null : null;
    const reading = inv
      ? (meterReadings || []).find(m => m.room_id === inv.room_id && m.billing_month === inv.billing_month) || null
      : null;
    const siblingCount = txn.invoice_id
      ? txns.filter(t => t.id !== txn.id && t.invoice_id === txn.invoice_id).length
      : 0;
    const monthLabel = inv?.billing_month ? `งวด ${formatShortThaiMonth(inv.billing_month)}` : 'งวดนี้';

    let confirmMessage = `ยืนยันลบรายการ "${formatRoomPaymentType(txn.payment_type)}" จำนวน ${Number(txn.amount || 0).toLocaleString()} บาท ใช่หรือไม่?`;
    if (txn.invoice_id && siblingCount === 0) {
      confirmMessage = `ยืนยันลบรายการชำระเงินจำนวน ${Number(txn.amount || 0).toLocaleString()} บาท (${monthLabel})?\n\nระบบจะลบทั้งรายการชำระ ใบแจ้งหนี้ และข้อมูลมิเตอร์น้ำ-ไฟของ${monthLabel} เพื่อย้อนกลับไปขั้นตอน "จดมิเตอร์" ใหม่ทั้งหมด`;
    } else if (txn.invoice_id && siblingCount > 0) {
      confirmMessage = `ยืนยันลบงวดชำระเงินจำนวน ${Number(txn.amount || 0).toLocaleString()} บาท (${monthLabel})?\n\nใบแจ้งหนี้นี้ยังมีงวดชำระอื่นอีก ${siblingCount} รายการ ระบบจะหักยอดที่ลบออกก่อน และจะย้อนกลับไปขั้นตอน "จดมิเตอร์" เมื่อลบครบทุกงวด`;
    }

    const ok = await showConfirm({
      title: txn.invoice_id && siblingCount === 0 ? 'ลบรายการชำระและย้อนกลับไปจดมิเตอร์' : 'ยืนยันลบรายการชำระเงิน',
      message: confirmMessage,
      confirmText: txn.invoice_id && siblingCount === 0 ? 'ลบและย้อนไปจดมิเตอร์' : 'ลบรายการ',
      isDanger: true
    });
    if (!ok) return;

    setDeletingId(txn.id);
    try {
      const res = await deleteRoomPayment({ txn, invoice: inv, reading });
      if (selectedRow?.room?.id) await fetchTxnsForRoom(selectedRow.room.id);
      if (res?.revertedToMeter) {
        showToast(
          `ลบรายการชำระและย้อนกลับไปขั้นตอน "จดมิเตอร์" (${formatShortThaiMonth(res.billingMonth || billingMonth)}) เรียบร้อยแล้ว`,
          'ย้อนกลับสำเร็จ'
        );
      } else {
        showToast('ลบรายการชำระเงินเรียบร้อยแล้ว', 'สำเร็จ');
      }
    } catch (err) {
      showToast(err?.message || 'ลบรายการชำระเงินไม่สำเร็จ', 'เกิดข้อผิดพลาด', true);
    } finally {
      setDeletingId(null);
    }
  };

  const handleResetUnpaidBilling = async (row) => {
    if (!row?.room?.id || resettingBilling) return;
    if (Number(row.invoice?.paid_amount || 0) > 0) {
      showToast('ใบแจ้งหนี้นี้มียอดรับชำระแล้ว กรุณาลบรายการชำระเงินในประวัติก่อน', 'แจ้งเตือน', true);
      return;
    }

    const ok = await showConfirm({
      title: 'ล้างข้อมูลมิเตอร์และใบแจ้งหนี้',
      message: `ยืนยันล้างข้อมูลมิเตอร์น้ำ-ไฟและใบแจ้งหนี้ ห้อง ${row.room.room_no} (งวด ${formatShortThaiMonth(billingMonth)}) เพื่อย้อนกลับไปขั้นตอน "จดมิเตอร์" ใหม่?`,
      confirmText: 'ล้างและจดมิเตอร์ใหม่',
      isDanger: true
    });
    if (!ok) return;

    setResettingBilling(true);
    try {
      await resetRoomMonthBilling({
        roomId: row.room.id,
        billingMonth,
        invoiceId: row.invoice?.id || null,
        reading: row.reading || null
      });
      await fetchTxnsForRoom(row.room.id);
      showToast(`ล้างข้อมูลมิเตอร์และใบแจ้งหนี้ห้อง ${row.room.room_no} ย้อนกลับไปขั้นตอน "จดมิเตอร์" แล้ว`, 'สำเร็จ');
    } catch (err) {
      showToast(err?.message || 'ล้างข้อมูลมิเตอร์ไม่สำเร็จ', 'เกิดข้อผิดพลาด', true);
    } finally {
      setResettingBilling(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (selectedRow?.room?.id) {
      fetchTxnsForRoom(selectedRow.room.id);
    } else {
      setTxns([]);
    }
  }, [isOpen, selectedRow?.room?.id, fetchTxnsForRoom]);

  if (!isOpen) return null;

  const openMeterModal = (room, contract, reading, invoice = null) => {
    setMeterModal({ isOpen: true, room, contract, reading: reading || null, invoice: invoice || null });
  };

  const openPayModal = (invoice) => {
    if (!invoice) return;
    setPayDate(getBangkokTodayIso());
    setPayAmount('');
    setPayMethod('');
    setPayNote('');
    setSlipFile(null);
    setSlipPreview('');
    setPayErr('');
    setPayModal({ isOpen: true, invoice });
  };

  const handleSlipUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSlipFile(file);
    setSlipPreview(URL.createObjectURL(file));
    setScanningSlip(true);
    try {
      const ocr = await scanRoomSlipFile(file);
      const detected = ocr?.amount || ocr?.detectedAmount;
      if (detected && Number(detected) > 0) setPayAmount(String(detected));
    } catch (err) {
      console.warn('Room slip OCR warning:', err?.message);
    } finally {
      setScanningSlip(false);
    }
  };

  const handleConfirmPay = async (e) => {
    e.preventDefault();
    const inv = payModal.invoice;
    if (!inv) return;
    const amt = parseFloat(payAmount);
    if (!amt || amt <= 0) {
      setPayErr('กรุณากรอกจำนวนเงินที่ชำระให้ถูกต้อง');
      return;
    }
    if (!payMethod) {
      setPayErr('กรุณาเลือกประเภทการบันทึก (เงินสด หรือ โอนจ่าย)');
      return;
    }
    if (payMethod === 'transfer_scb' && !slipFile) {
      setPayErr('กรุณาแนบรูปสลิปโอนเงินก่อนกดบันทึก');
      return;
    }
    setPaying(true);
    setPayErr('');
    try {
      let uploadedSlipUrl = null;
      if (payMethod === 'transfer_scb' && slipFile) {
        const uploaded = await uploadRoomSlipPhoto({
          roomNo: selectedRow?.room?.room_no || 'room',
          billingMonth: inv.billing_month || billingMonth,
          file: slipFile
        });
        uploadedSlipUrl = uploaded.url;
      }

      await markInvoicePaid(inv.id, {
        payment_method: payMethod,
        paid_amount: amt,
        paid_at: payDate ? `${payDate}T12:00:00` : new Date().toISOString(),
        slip_url: uploadedSlipUrl,
        note: payNote,
        recorded_by: adminUser?.name || adminUser?.email || 'Admin'
      });
      setPayModal({ isOpen: false, invoice: null });
      await fetchTxnsForRoom(selectedRow?.room?.id);
      showToast(`บันทึกการรับชำระห้อง ${selectedRow?.room?.room_no || ''} จำนวน ${amt.toLocaleString()} บาท เรียบร้อยแล้ว`, 'สำเร็จ');
    } catch (err) {
      setPayErr(err.message || 'บันทึกชำระเงินไม่สำเร็จ');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4 animate-fade-in text-gray-900">
      <div className="bg-white rounded-2xl shadow-2xl border border-purple-200 max-w-6xl w-full overflow-hidden flex flex-col h-[90dvh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950 px-5 py-3.5 text-white flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-amber-300" />
            <h3 className="font-extrabold text-sm sm:text-base">จัดการค่าเช่าห้อง & ชำระเงิน</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 text-purple-200 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mobile Panel Switcher */}
        <div className="md:hidden grid grid-cols-2 border-b border-gray-200 bg-purple-50/70 p-1.5 gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobilePanel('list')}
            className={`min-h-[40px] rounded-xl text-xs font-black cursor-pointer transition-all ${
              mobilePanel === 'list' ? 'bg-purple-800 text-white shadow-xs' : 'bg-white text-purple-900 border border-purple-200'
            }`}
          >
            รายการห้องทั้งหมด ({rows.length})
          </button>
          <button
            type="button"
            onClick={() => setMobilePanel('detail')}
            className={`min-h-[40px] rounded-xl text-xs font-black cursor-pointer transition-all ${
              mobilePanel === 'detail' ? 'bg-amber-600 text-white shadow-xs' : 'bg-white text-amber-900 border border-amber-200'
            }`}
          >
            รับชำระ {selectedRow ? `· ห้อง ${selectedRow.room.room_no}` : ''}
          </button>
        </div>

        {/* Body: Left Table + Right History */}
        <div className="flex-1 overflow-hidden flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-gray-200">
          {/* Left Panel */}
          <div className={`${mobilePanel === 'list' ? 'flex' : 'hidden'} md:flex flex-1 md:flex-none w-full md:w-[62%] p-3 sm:p-4 flex-col overflow-hidden bg-gray-50/40`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ค้นหาชื่อผู้เช่า, เลขห้อง, เบอร์โทร..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                />
              </div>
              <select
                value={billingMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-1.5 text-xs font-bold bg-white border border-gray-300 rounded-lg text-purple-900"
              >
                {(() => {
                  const thaiMonths = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
                  const now = new Date();
                  const opts = [];
                  for (let offset = -6; offset <= 12; offset++) {
                    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
                    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                    opts.push({ val, label: `${thaiMonths[d.getMonth()]} ${d.getFullYear() + 543}` });
                  }
                  if (billingMonth && !opts.some(o => o.val === billingMonth)) {
                    const [by, bm] = billingMonth.split('-').map(Number);
                    opts.unshift({ val: billingMonth, label: bm ? `${thaiMonths[bm - 1]} ${by + 543}` : billingMonth });
                  }
                  return opts.map(o => <option key={o.val} value={o.val}>{o.label}</option>);
                })()}
              </select>
            </div>

            <div className="flex-1 overflow-auto border border-gray-200 rounded-xl bg-white">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-purple-900 text-white font-bold sticky top-0">
                  <tr>
                    <th className="p-2.5">เดือน</th>
                    <th className="p-2.5">ผู้เช่า</th>
                    <th className="p-2.5">ห้อง</th>
                    <th className="p-2.5 text-right">ยอดรวม</th>
                    <th className="p-2.5 text-right">ชำระแล้ว</th>
                    <th className="p-2.5 text-right">คงเหลือ</th>
                    <th className="p-2.5 text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-gray-400 font-bold">
                        ไม่พบรายการห้องเช่าที่มีสัญญา
                      </td>
                    </tr>
                  ) : rows.map(({ room, contract, invoice, reading }) => {
                    const isSelected = selectedRow?.room?.id === room.id;
                    const total = Number(invoice?.total_amount ?? contract?.rent_amount ?? 0);
                    const paid = Number(invoice?.paid_amount ?? 0);
                    const remaining = Math.max(0, total - paid);

                    return (
                      <tr
                        key={room.id}
                        onClick={() => {
                          setSelectedRoomId(room.id);
                          setMobilePanel('detail');
                        }}
                        className={`cursor-pointer transition-colors ${isSelected ? 'bg-amber-50/90' : 'hover:bg-purple-50/40'}`}
                      >
                        <td className="p-2.5 font-bold text-purple-900 whitespace-nowrap">{formatShortThaiMonth(billingMonth)}</td>
                        <td className="p-2.5">
                          <div className="font-bold text-gray-900">{contract.tenant_name}</div>
                          <div className="text-[10px] text-gray-500">{contract.phone}</div>
                        </td>
                        <td className="p-2.5 font-mono font-bold text-purple-800 whitespace-nowrap">{room.room_no}</td>
                        <td className="p-2.5 text-right font-bold">{total.toLocaleString()}.-</td>
                        <td className="p-2.5 text-right font-bold text-emerald-700">{paid.toLocaleString()}.-</td>
                        <td className="p-2.5 text-right font-black text-red-600">{remaining.toLocaleString()}.-</td>
                        <td className="p-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                          {(() => {
                            const photos = extractMeterPhotos(reading);
                            return (
                              <div className="inline-flex items-center justify-center gap-1">
                                {!invoice ? (
                                  <button
                                    type="button"
                                    onClick={() => openMeterModal(room, contract, reading, invoice)}
                                    className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-md font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Camera className="w-3 h-3" />
                                    <span>จดมิเตอร์</span>
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => onOpenInvoice?.(invoice, room, contract, reading)}
                                      className="px-2 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-md font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <FileText className="w-3 h-3" />
                                      <span>แจ้งหนี้</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (photos.count > 0 && reading) {
                                          setLightboxState({ isOpen: true, room, contract, reading, invoice });
                                        } else {
                                          openMeterModal(room, contract, reading, invoice);
                                        }
                                      }}
                                      title={photos.count > 0 ? `ดูรูปมิเตอร์ (${photos.count}/2)` : 'ถ่ายรูปมิเตอร์แนบ'}
                                      className={`px-2 py-1 rounded-md font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer border ${
                                        photos.count > 0
                                          ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                                          : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                                      }`}
                                    >
                                      <Camera className="w-3 h-3" />
                                      <span>{photos.count > 0 ? `${photos.count}/2` : 'รูป'}</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Panel: Selected Room Payment History */}
          <div className={`${mobilePanel === 'detail' ? 'flex' : 'hidden'} md:flex flex-1 md:flex-none w-full md:w-[38%] p-3 sm:p-4 flex-col overflow-hidden bg-white text-xs`}>
            {selectedRow ? (
              <>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-black text-amber-950 truncate">ห้อง {selectedRow.room.room_no} : {selectedRow.contract.tenant_name}</div>
                    <div className="text-[11px] text-amber-800">
                      งวด {formatShortThaiMonth(billingMonth)} · ยอดรวม {Number(selectedRow.invoice?.total_amount ?? selectedRow.contract.rent_amount ?? 0).toLocaleString()} บาท
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
                    <button
                      type="button"
                      onClick={() => openMeterModal(selectedRow.room, selectedRow.contract, selectedRow.reading, selectedRow.invoice)}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{selectedRow.reading ? 'มิเตอร์/รูป' : 'จดมิเตอร์'}</span>
                    </button>
                    {selectedRow.invoice && (
                      <button
                        type="button"
                        onClick={() => onOpenInvoice?.(selectedRow.invoice, selectedRow.room, selectedRow.contract, selectedRow.reading)}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>แจ้งหนี้</span>
                      </button>
                    )}
                    {(selectedRow.invoice || selectedRow.reading) && Number(selectedRow.invoice?.paid_amount || 0) <= 0 && (
                      <button
                        type="button"
                        disabled={resettingBilling}
                        onClick={() => handleResetUnpaidBilling(selectedRow)}
                        title="ล้างข้อมูลมิเตอร์และใบแจ้งหนี้รอบนี้ เพื่อย้อนกลับไปจดมิเตอร์ใหม่"
                        className="min-h-[36px] px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {resettingBilling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                        <span>ล้างมิเตอร์</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="font-extrabold text-gray-800">ประวัติการชำระเงิน</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!selectedRow.invoice}
                      onClick={() => openPayModal(selectedRow.invoice)}
                      title={selectedRow.invoice ? 'รับชำระเงิน' : 'กรุณาจดมิเตอร์น้ำ-ไฟก่อนรับชำระ'}
                      className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 ${
                        selectedRow.invoice
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                          : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>ชำระเงิน</span>
                    </button>
                    {selectedRow.invoice && (
                      <button
                        type="button"
                        onClick={() => setReceiptPreviewOpen(true)}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>พิมพ์ใบเสร็จ</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2">
                  {loadingTxns ? (
                    <div className="py-10 text-center text-gray-400">กำลังโหลด...</div>
                  ) : txns.length === 0 ? (
                    <div className="py-10 text-center text-gray-400 font-bold">ยังไม่มีประวัติการชำระเงิน</div>
                  ) : txns.map(t => {
                    const isToday =
                      toBangkokDateIso(t.recorded_at) === todayStr ||
                      String(t.created_at || '').slice(0, 10) === todayStr;
                    const canDelete = canDeleteAnyDay || isToday;
                    const linkedInv = t.invoice_id ? (invoices || []).find(i => i.id === t.invoice_id) : null;
                    const isDeleting = deletingId === t.id;
                    return (
                      <div key={t.id} className="p-3 border border-gray-200 rounded-xl bg-white shadow-2xs space-y-1.5">
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-gray-900">{formatRoomPaymentType(t.payment_type)}</span>
                              {linkedInv?.billing_month && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200">
                                  งวด {formatShortThaiMonth(linkedInv.billing_month)}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-gray-500 mt-0.5">วันที่ {String(t.created_at || '').slice(0, 10)}</div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="font-black text-sm text-emerald-700">{Number(t.amount || 0).toLocaleString()}.-</span>
                            {canDelete && (
                              <button
                                type="button"
                                disabled={Boolean(deletingId)}
                                onClick={() => handleDeletePayment(t)}
                                title={t.invoice_id ? 'ลบรายการชำระและย้อนกลับไปขั้นตอนจดมิเตอร์' : 'ลบรายการชำระเงิน'}
                                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-red-500 hover:bg-red-50 rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-full font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {t.payment_method === 'cash' ? 'เงินสด' : 'โอนจ่าย SCB'}
                            </span>
                            {t.slip_url && (
                              <button
                                type="button"
                                onClick={() => setSlipLightboxUrl(t.slip_url)}
                                className="px-2 py-0.5 rounded-full font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <ImageIcon className="w-3 h-3" />
                                <span>ดูสลิป</span>
                              </button>
                            )}
                          </div>
                          <span className="text-gray-500 truncate">{t.note}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-gray-400 font-bold">เลือกห้องทางซ้ายเพื่อดูประวัติ</div>
            )}
          </div>
        </div>
      </div>

      {/* Unified Meter & Photo Capture Modal */}
      <RoomQuickMeterModal
        isOpen={meterModal.isOpen}
        onClose={() => setMeterModal({ isOpen: false, room: null, contract: null, reading: null, invoice: null })}
        room={meterModal.room}
        contract={meterModal.contract}
        reading={meterModal.reading}
        invoice={meterModal.invoice}
        billingMonth={billingMonth}
      />

      <RoomMeterPhotoLightbox
        isOpen={lightboxState.isOpen}
        onClose={() => setLightboxState({ isOpen: false, room: null, contract: null, reading: null, invoice: null })}
        room={lightboxState.room}
        reading={lightboxState.reading}
        billingMonth={billingMonth}
        onEditPhotos={() => {
          const target = lightboxState;
          setLightboxState({ isOpen: false, room: null, contract: null, reading: null, invoice: null });
          openMeterModal(target.room, target.contract, target.reading, target.invoice);
        }}
      />

      {/* Payment Sub-Modal */}
      {payModal.isOpen && payModal.invoice && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <form onSubmit={handleConfirmPay} className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-gray-200 overflow-hidden text-xs">
            <div className="px-5 py-4 border-b flex items-center justify-between">
              <div>
                <h4 className="font-black text-base text-gray-900">บันทึกการชำระเงิน</h4>
                <p className="text-xs text-gray-500">ห้อง {selectedRow?.room?.room_no} · งวด {formatShortThaiMonth(payModal.invoice.billing_month)}</p>
              </div>
              <button type="button" onClick={() => setPayModal({ isOpen: false, invoice: null })} className="p-1 text-gray-400 hover:text-gray-700 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block font-bold text-gray-700 mb-1">วันที่ชำระเงิน</label>
                <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className="w-full px-3 py-2 text-base sm:text-xs border border-gray-300 rounded-xl font-bold" />
              </div>
              {(() => {
                const total = Number(payModal.invoice.total_amount || 0);
                const paid = Number(payModal.invoice.paid_amount || 0);
                const remaining = Math.max(0, total - paid);
                return (
                  <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 space-y-2">
                    <div className="flex justify-between font-bold">
                      <span className="text-blue-900">ยอดเต็ม: {total.toLocaleString()}.-</span>
                      <span className="text-red-600">ค้างชำระ: {remaining.toLocaleString()}.-</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        { label: '25%', val: Math.round(total * 0.25) },
                        { label: '50%', val: Math.round(total * 0.5) },
                        { label: '75%', val: Math.round(total * 0.75) },
                        { label: 'ปิดยอด', val: remaining }
                      ].map(b => (
                        <button key={b.label} type="button" onClick={() => setPayAmount(String(b.val))} className="py-1.5 bg-white hover:bg-blue-100 border border-blue-200 rounded-lg font-bold cursor-pointer">
                          <div>{b.label}</div>
                          <div className="text-[10px] text-gray-500">{b.val.toLocaleString()}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
              <div>
                <label className="block font-bold text-gray-700 mb-1">ยอดชำระ (บาท)</label>
                <input type="number" step="0.01" required onFocus={(e) => e.target.select()} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder="0.00" className="w-full px-3 py-2.5 border-2 border-emerald-300 bg-emerald-50/30 rounded-xl font-black text-xl text-center text-emerald-600" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className={`flex items-center justify-center gap-1.5 p-2.5 rounded-xl border-2 font-bold cursor-pointer ${payMethod === 'cash' ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-gray-200'}`}>
                  <input type="radio" name="bmPayMethod" value="cash" checked={payMethod === 'cash'} onChange={() => setPayMethod('cash')} className="hidden" />
                  <Banknote className="w-4 h-4" /><span>เงินสด</span>
                </label>
                <label className={`flex items-center justify-center gap-1.5 p-2.5 rounded-xl border-2 font-bold cursor-pointer ${payMethod === 'transfer_scb' ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-gray-200'}`}>
                  <input type="radio" name="bmPayMethod" value="transfer_scb" checked={payMethod === 'transfer_scb'} onChange={() => setPayMethod('transfer_scb')} className="hidden" />
                  <CreditCard className="w-4 h-4" /><span>โอนจ่าย</span>
                </label>
              </div>
              {payMethod === 'transfer_scb' && (
                <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 space-y-2">
                  <div className="font-bold text-blue-900 flex justify-between">
                    <span>แนบภาพสลิปโอนเงิน</span>
                    {scanningSlip && <span className="text-[10px] text-blue-600 animate-pulse">กำลังอ่านยอด...</span>}
                  </div>
                  <label className="flex flex-col items-center p-2.5 border-2 border-dashed border-blue-300 rounded-xl bg-white cursor-pointer">
                    <Upload className="w-4 h-4 text-blue-500 mb-1" />
                    <span className="font-bold text-blue-700">{slipFile ? slipFile.name : 'คลิกเพื่ออัปโหลดไฟล์สลิป'}</span>
                    <input type="file" accept="image/*" onChange={handleSlipUpload} className="hidden" />
                  </label>
                  {slipPreview && <img src={slipPreview} alt="สลิป" className="max-h-28 mx-auto rounded-lg border" />}
                </div>
              )}
              <input type="text" value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="โน้ต / หมายเหตุ..." className="w-full px-3 py-2 text-base sm:text-xs border border-gray-300 rounded-xl" />
              {payErr && <div className="p-2 bg-red-50 text-red-700 rounded-lg font-bold">{payErr}</div>}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setPayModal({ isOpen: false, invoice: null })} className="py-2.5 bg-gray-100 rounded-xl font-bold cursor-pointer">ยกเลิก</button>
                <button type="submit" disabled={paying || scanningSlip} className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black cursor-pointer">{paying ? 'กำลังบันทึก...' : 'บันทึก'}</button>
              </div>
            </div>
          </form>
        </div>
      )}
      {/* 80mm Receipt Preview Modal (เหมือนฝั่งรายเดือน) */}
      {receiptPreviewOpen && selectedRow?.invoice && (() => {
        const inv = selectedRow.invoice;
        const total = Number(inv.total_amount || 0);
        const paid = Number(inv.paid_amount || 0);
        const remaining = Math.max(0, total - paid);
        const pct = total > 0 ? Math.round((paid / total) * 100) : 0;
        const wRate = Number(selectedRow.reading?.water_rate ?? selectedRow.contract?.water_rate ?? selectedRow.room?.water_rate ?? DEFAULT_ROOM_WATER_RATE);
        const eRate = Number(selectedRow.reading?.elec_rate ?? selectedRow.contract?.elec_rate ?? selectedRow.room?.elec_rate ?? DEFAULT_ROOM_ELEC_RATE);
        const wAmt = Number(inv.water_amount || 0);
        const eAmt = Number(inv.elec_amount || 0);
        const wUnits = wRate > 0 ? Math.round((wAmt / wRate) * 10) / 10 : 0;
        const eUnits = eRate > 0 ? Math.round((eAmt / eRate) * 10) / 10 : 0;

        const copyText = `ตั๋ว/ใบเสร็จ (ห้องเช่า ${selectedRow.room.room_no})\nผู้เช่า: ${selectedRow.contract.tenant_name}\nงวด: ${formatShortThaiMonth(inv.billing_month)}\nยอดรวม: ${total.toLocaleString()}.-\nชำระแล้ว: ${paid.toLocaleString()}.-\nคงเหลือ: ${remaining.toLocaleString()}.-`;

        return (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl border border-amber-200 overflow-hidden text-xs text-gray-900">
              <div className="px-3 py-2.5 border-b bg-amber-50/60 flex items-center justify-between gap-1.5">
                <span className="font-black text-gray-800 truncate">ตั๋ว/ใบเสร็จ (ห้องเช่า)</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!receiptCardRef.current) return;
                      try {
                        const summaryText = `ตั๋ว/ใบเสร็จห้องเช่า ${selectedRow.room.room_no} (${formatShortThaiMonth(inv.billing_month)}) ผู้เช่า ${selectedRow.contract.tenant_name} ชำระแล้ว ${paid.toLocaleString()} บาท`;
                        const res = await copyReceiptImage(receiptCardRef.current, {
                          summaryText,
                          category: 'room'
                        });
                        showToast(res.message, 'สำเร็จ');
                      } catch (err) {
                        showToast(err?.message || 'คัดลอกไม่สำเร็จ', 'แจ้งเตือน', true);
                      }
                    }}
                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold flex items-center gap-1 cursor-pointer text-[11px]"
                  >
                    <Copy className="w-3 h-3" /> คัดลอก
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!receiptCardRef.current) return;
                      try {
                        const res = await shareReceiptImage(receiptCardRef.current, `receipt-${selectedRow.room.room_no}.png`, {
                          title: `ใบเสร็จรับเงินค่าเช่าห้อง ${selectedRow.room.room_no}`
                        });
                        if (res?.type !== 'cancelled' && res?.message) showToast(res.message, 'สำเร็จ');
                      } catch (err) {
                        showToast(err?.message || 'แชร์ไม่สำเร็จ', 'ข้อผิดพลาด', true);
                      }
                    }}
                    className="px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold flex items-center gap-1 cursor-pointer text-[11px]"
                  >
                    <Share2 className="w-3 h-3" /> แชร์
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintReceipt80mm}
                    className="px-2 py-1 bg-amber-700 hover:bg-amber-800 text-white rounded font-bold flex items-center gap-1 cursor-pointer text-[11px]"
                  >
                    <Printer className="w-3 h-3" /> พิมพ์
                  </button>
                  <button type="button" onClick={() => setReceiptPreviewOpen(false)} className="p-1 text-gray-500 hover:text-gray-800 cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div ref={receiptCardRef} className="p-4 space-y-2.5 max-h-[78dvh] overflow-y-auto bg-white text-black">
                <div className="text-center space-y-0.5">
                  <img src="/logo.png" alt="Logo" className="w-12 h-12 mx-auto object-contain" />
                  <div className="font-black text-base text-black">ตลาดนัดลาดสวายวินเทจ</div>
                  <div className="text-[11px] font-bold text-black">เลขที่ 52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
                  <div className="text-[11px] font-bold text-black">โทร. 092-869-7774</div>
                  <div className="inline-block mt-1 px-3 py-0.5 border-2 border-black rounded font-black text-xs text-black">ตั๋ว/ใบเสร็จรับเงิน (ห้องเช่า)</div>
                </div>

                <div className="border-t-2 border-dashed border-black pt-2 space-y-1 text-xs font-bold text-black">
                  <div className="flex justify-between"><span>เลขที่ :</span><span className="font-mono font-black">{inv.invoice_no || '-'}</span></div>
                  <div className="flex justify-between"><span>ประจำเดือน :</span><span className="font-black">{formatShortThaiMonth(inv.billing_month)}</span></div>
                  <div className="flex justify-between"><span>ผู้เช่า :</span><span className="font-black">{selectedRow.contract.tenant_name}</span></div>
                  <div className="flex justify-between"><span>ห้องเช่า :</span><span className="font-black">{selectedRow.room.room_no}</span></div>
                </div>

                <div className="border-t-2 border-dashed border-black pt-2 space-y-1 text-xs font-bold text-black">
                  <div className="flex justify-between">
                    <span>ค่าเช่าห้องรายเดือน</span>
                    <span className="font-mono font-black">{Number(inv.rent_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>ค่าน้ำประปา ({wUnits} หน่วย × {wRate} บ.)</span>
                    <span className="font-mono font-black">{wAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>ค่าไฟฟ้า ({eUnits} หน่วย × {eRate} บ.)</span>
                    <span className="font-mono font-black">{eAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span>
                  </div>
                  {Number(inv.common_fee || 0) > 0 && (
                    <div className="flex justify-between">
                      <span>ค่าส่วนกลาง / บริการ</span>
                      <span className="font-mono font-black">{Number(inv.common_fee).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span>
                    </div>
                  )}
                  {Number(inv.other_fees || 0) > 0 && (
                    <div className="flex justify-between">
                      <span>ค่าใช้จ่ายอื่นๆ</span>
                      <span className="font-mono font-black">{Number(inv.other_fees).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span>
                    </div>
                  )}
                  {Number(inv.discount || 0) > 0 && (
                    <div className="flex justify-between">
                      <span>ส่วนลด</span>
                      <span className="font-mono font-black">-{Number(inv.discount).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span>
                    </div>
                  )}
                </div>

                {txns.length > 0 && (
                  <div className="border-t-2 border-dashed border-black pt-2 space-y-1 text-xs font-bold text-black">
                    <div className="grid grid-cols-3 font-black text-[11px]">
                      <span>วันชำระ</span>
                      <span className="text-center">ช่องทางชำระ</span>
                      <span className="text-right">จำนวนเงิน</span>
                    </div>
                    {txns.map(t => (
                      <div key={t.id} className="grid grid-cols-3">
                        <span>{String(t.created_at || '').slice(0, 10)}</span>
                        <span className="text-center font-black">{t.payment_method === 'cash' ? 'เงินสด' : 'โอน SCB'}</span>
                        <span className="text-right font-mono font-black">{Number(t.amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border-t-2 border-black pt-2 space-y-1 text-xs font-black text-black">
                  <div className="flex justify-between text-sm"><span>รวมเป็นเงินทั้งสิ้น :</span><span className="font-mono">{total.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span></div>
                  <div className="flex justify-between"><span>ชำระแล้วรวม ({pct}%) :</span><span className="font-mono">{paid.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span></div>
                  <div className="flex justify-between">
                    <span>ค้างชำระ/คงเหลือ :</span><span className="font-mono">{remaining.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>

                <div className="border-t-2 border-dashed border-black pt-2 text-center space-y-0.5 text-black">
                  <div className="text-xs font-black">ขอบคุณที่ใช้บริการ ตลาดนัดลาดสวายวินเทจ</div>
                  <div className="text-[10px] font-bold">กรุณาเก็บใบเสร็จไว้เป็นหลักฐาน</div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
      {/* Slip Image Lightbox */}
      {slipLightboxUrl && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
          onClick={() => setSlipLightboxUrl(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-blue-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-purple-950 text-white flex items-center justify-between">
              <span className="font-extrabold text-sm">หลักฐานสลิปโอนเงิน (SCB)</span>
              <button type="button" onClick={() => setSlipLightboxUrl(null)} className="p-1 hover:bg-white/15 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-950 flex justify-center">
              <img src={slipLightboxUrl} alt="สลิปโอนเงิน" className="max-h-[70dvh] object-contain rounded-lg" />
            </div>
            <div className="p-3 bg-gray-50 flex justify-end gap-2">
              <a
                href={slipLightboxUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                เปิดภาพเต็ม
              </a>
              <button
                type="button"
                onClick={() => setSlipLightboxUrl(null)}
                className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs font-bold cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
