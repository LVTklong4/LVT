'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRoom } from '@/context/RoomContext';
import { supabase } from '@/lib/supabase';
import { scanSlipFile } from '@/services/monthly/monthlyPaymentService';
import {
  X, History, Printer, CreditCard, Banknote, Check,
  Loader2, Upload, Sparkles, AlertCircle, Droplet, Zap, Edit3, Trash2, Camera
} from 'lucide-react';
import RoomMeterPhotoInput from './RoomMeterPhotoInput';
import RoomMeterPhotoLightbox from './RoomMeterPhotoLightbox';
import { extractMeterPhotos, getPreviousMeterValues } from '@/services/room/roomMeterPhotoService';

function formatShortThaiMonth(billingMonth) {
  if (!billingMonth || !String(billingMonth).includes('-')) return billingMonth || '-';
  const [yStr, mStr] = String(billingMonth).split('-');
  const shortMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const mIdx = parseInt(mStr, 10) - 1;
  const thaiYr = (parseInt(yStr, 10) + 543) % 100;
  return `${shortMonths[mIdx] || mStr} ${String(thaiYr).padStart(2, '0')}`;
}

function formatThaiShortDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr).slice(0, 10);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String((d.getFullYear() + 543) % 100).padStart(2, '0');
  return `${dd}/${mm}/${yy}`;
}

export default function RoomPaymentHistoryModal({ isOpen, onClose, room, contract, onSelectInvoice }) {
  const { invoices, markInvoicePaid, selectedMonth, meterReadings, saveMeterReading, generateInvoice, fetchAllRoomData, showConfirm, showToast } = useRoom();

  const billingMonth = selectedMonth || new Date().toISOString().slice(0, 7);

  const roomInvoices = useMemo(() => {
    if (!room) return [];
    return (invoices || [])
      .filter(inv => inv.room_id === room.id)
      .sort((a, b) => String(b.billing_month || '').localeCompare(String(a.billing_month || '')));
  }, [invoices, room]);

  const [waterCurr, setWaterCurr] = useState('');
  const [elecCurr, setElecCurr] = useState('');
  const [waterPhotoUrl, setWaterPhotoUrl] = useState(null);
  const [elecPhotoUrl, setElecPhotoUrl] = useState(null);
  const [lightboxReading, setLightboxReading] = useState(null);
  const [savingMeter, setSavingMeter] = useState(false);
  const [error, setError] = useState('');
  const [txns, setTxns] = useState([]);
  const [loadingTxns, setLoadingTxns] = useState(false);

  // Nested Payment Modal state
  const [payModal, setPayModal] = useState({ isOpen: false, invoice: null, isEdit: false });
  const [payDate, setPayDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState(''); // '' = unselected by default
  const [payNote, setPayNote] = useState('');
  const [slipFile, setSlipFile] = useState(null);
  const [slipPreview, setSlipPreview] = useState('');
  const [scanningSlip, setScanningSlip] = useState(false);
  const [paying, setPaying] = useState(false);

  const currentReading = useMemo(
    () => (meterReadings || []).find(r => r.room_id === room?.id && r.billing_month === billingMonth) || null,
    [meterReadings, room, billingMonth]
  );

  const prevMeter = useMemo(
    () => getPreviousMeterValues(meterReadings, room?.id, billingMonth, contract),
    [meterReadings, room?.id, billingMonth, contract]
  );

  const prevWater = prevMeter.prevWater;
  const prevElec = prevMeter.prevElec;
  const waterRate = Number(contract?.water_rate ?? room?.water_rate ?? 18);
  const elecRate = Number(contract?.elec_rate ?? room?.elec_rate ?? 8);
  const rentCost = Number(contract?.rent_amount ?? room?.rent_price ?? 0);
  const waterUsed = Math.max(0, (parseFloat(waterCurr) || prevWater) - prevWater);
  const elecUsed = Math.max(0, (parseFloat(elecCurr) || prevElec) - prevElec);
  const waterCost = Math.round(waterUsed * waterRate * 100) / 100;
  const elecCost = Math.round(elecUsed * elecRate * 100) / 100;
  const utilityTotal = waterCost + elecCost;

  const fetchRoomTxns = useCallback(async () => {
    if (!roomInvoices.length) {
      setTxns([]);
      return;
    }
    setLoadingTxns(true);
    try {
      const invIds = roomInvoices.map(i => i.id).filter(Boolean);
      const { data, error: fetchErr } = await supabase
        .from('transactions')
        .select('id, ref_id, amount, payment_method, created_at, slip_url, note')
        .eq('ref_type', 'room_invoice')
        .in('ref_id', invIds)
        .order('created_at', { ascending: false });
      if (!fetchErr && data) setTxns(data);
    } catch (e) {
      console.warn('fetchRoomTxns fallback:', e.message);
    } finally {
      setLoadingTxns(false);
    }
  }, [roomInvoices]);

  useEffect(() => {
    if (!isOpen) return;
    const photos = extractMeterPhotos(currentReading);
    setWaterCurr(String(currentReading?.curr_water ?? prevWater));
    setElecCurr(String(currentReading?.curr_elec ?? prevElec));
    setWaterPhotoUrl(photos.waterPhotoUrl);
    setElecPhotoUrl(photos.elecPhotoUrl);
    setError('');
    fetchRoomTxns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, room?.id, billingMonth]);

  const hasUnpaidInvoice = useMemo(
    () => roomInvoices.some(inv => inv.payment_status !== 'paid' && Number(inv.paid_amount || 0) < Number(inv.total_amount || 0)),
    [roomInvoices]
  );

  if (!isOpen || !room) return null;

  const handleDeleteInvoice = async (inv) => {
    if (!inv?.id) return;
    const ok = await showConfirm({
      title: 'ยืนยันการลบใบแจ้งหนี้',
      message: 'ยืนยันลบรายการใบแจ้งหนี้และมิเตอร์นี้ออกจากฐานข้อมูลถาวร?',
      confirmText: 'ลบรายการ',
      isDanger: true
    });
    if (!ok) return;
    try {
      await supabase.from('room_invoices').delete().eq('id', inv.id);
      if (inv.reading_id) {
        await supabase.from('room_meter_readings').delete().eq('id', inv.reading_id);
      }
      await fetchAllRoomData?.();
      showToast('ลบรายการใบแจ้งหนี้เรียบร้อยแล้ว', 'สำเร็จ');
    } catch (err) {
      setError(err.message || 'ลบรายการไม่สำเร็จ');
    }
  };

  const handleSaveMeter = async () => {
    if (hasUnpaidInvoice) {
      setError('มีรายการค้างชำระอยู่ กรุณารับชำระหรือลบรายการเดิมก่อนบันทึกมิเตอร์ใหม่');
      return;
    }
    setSavingMeter(true);
    setError('');
    try {
      const wCurr = parseFloat(waterCurr);
      const eCurr = parseFloat(elecCurr);
      const readingRes = await saveMeterReading({
        room_id: room.id,
        contract_id: contract?.id || null,
        billing_month: billingMonth,
        prev_water: prevWater,
        curr_water: Number.isNaN(wCurr) ? prevWater : wCurr,
        water_rate: waterRate,
        prev_elec: prevElec,
        curr_elec: Number.isNaN(eCurr) ? prevElec : eCurr,
        elec_rate: elecRate,
        water_photo_url: waterPhotoUrl,
        elec_photo_url: elecPhotoUrl
      });
      await generateInvoice({
        room_id: room.id,
        room_no: room.room_no || '',
        contract_id: contract?.id || null,
        billing_month: billingMonth,
        rent_amount: rentCost,
        water_amount: waterCost,
        elec_amount: elecCost,
        reading_id: readingRes?.reading?.id || null,
        due_date: `${billingMonth}-05`
      });
      showToast(`บันทึกมิเตอร์และออกใบแจ้งหนี้ห้อง ${room.room_no} เรียบร้อยแล้ว`, 'สำเร็จ');
    } catch (err) {
      setError(err.message || 'บันทึกมิเตอร์ไม่สำเร็จ');
    } finally {
      setSavingMeter(false);
    }
  };

  const openPaymentModal = (inv, isEdit = false) => {
    setPayModal({ isOpen: true, invoice: inv, isEdit });
    setPayDate(new Date().toISOString().split('T')[0]);
    setPayAmount('');
    setPayMethod('');
    setPayNote('');
    setSlipFile(null);
    setSlipPreview('');
    setError('');
  };

  const handleSlipUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSlipFile(file);
    setSlipPreview(URL.createObjectURL(file));
    setScanningSlip(true);
    setError('');
    try {
      const ocr = await scanSlipFile(file);
      if (ocr?.amount && Number(ocr.amount) > 0) {
        setPayAmount(String(ocr.amount));
      }
    } catch (err) {
      console.warn('Slip OCR error:', err);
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
      setError('กรุณากรอกจำนวนเงินที่ชำระให้ถูกต้อง');
      return;
    }
    if (!payMethod) {
      setError('กรุณาเลือกช่องทางการชำระเงิน (เงินสด หรือ โอนจ่าย)');
      return;
    }
    if (payMethod === 'transfer_scb' && !slipFile) {
      setError('กรุณาแนบรูปสลิปโอนเงินก่อนกดบันทึก');
      return;
    }

    setPaying(true);
    setError('');
    try {
      await markInvoicePaid(inv.id, {
        payment_method: payMethod,
        paid_amount: amt,
        paid_at: payDate ? `${payDate}T12:00:00` : new Date().toISOString(),
        note: payNote
      });
      setPayModal({ isOpen: false, invoice: null, isEdit: false });
      await fetchRoomTxns();
    } catch (err) {
      setError(err.message || 'เกิดข้อผิดพลาดในการบันทึกชำระเงิน');
    } finally {
      setPaying(false);
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-purple-200 max-w-5xl w-full overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950 px-5 py-3.5 text-white flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">ชำระเงินค่าเช่า · ห้อง {room.room_no}</h3>
              <p className="text-[11px] text-purple-200">
                ผู้เช่า: {contract?.tenant_name || '-'} · บัญชี SCB 204-1-25235-1
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 text-purple-200 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body: Left (34% Meter) | Right (66% History & Actions) */}
        <div className="flex-1 overflow-y-auto md:overflow-hidden flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-gray-200">
          {/* Left Panel: มิเตอร์น้ำ-ไฟ */}
          <div className="w-full md:w-[34%] p-3.5 overflow-y-auto space-y-3 text-xs bg-gray-50/60 shrink-0">
            <div className="font-extrabold text-purple-950 border-b pb-2 flex items-center justify-between">
              <span>💧⚡ มิเตอร์น้ำ-ไฟ</span>
              <span className="text-[11px] text-purple-700 font-bold">{billingMonth}</span>
            </div>

            <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-2.5 space-y-1.5">
              <div className="flex items-center justify-between font-bold text-blue-900">
                <span className="flex items-center gap-1"><Droplet className="w-3.5 h-3.5 text-blue-600" /> น้ำประปา</span>
                <span className="text-[10px] bg-blue-100 px-1.5 py-0.5 rounded-full">{waterRate} บ./หน่วย</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="block text-[10px] text-gray-500 font-bold mb-0.5">ครั้งก่อน</label>
                  <input type="number" readOnly value={prevWater} className="w-full px-1.5 py-1 bg-gray-100 border border-gray-200 rounded-md font-bold text-gray-600 text-center" />
                </div>
                <div>
                  <label className="block text-[10px] text-blue-800 font-bold mb-0.5">ครั้งนี้</label>
                  <input
                    type="number"
                    step="0.1"
                    onFocus={(e) => e.target.select()}
                    value={waterCurr}
                    onChange={(e) => setWaterCurr(e.target.value)}
                    className="w-full px-1.5 py-1 bg-white border border-blue-300 rounded-md font-bold text-blue-950 text-center"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-500 font-bold mb-0.5">ค่าน้ำ</label>
                  <div className="px-1.5 py-1 bg-white border border-blue-100 rounded-md font-black text-blue-800 text-right">{waterCost.toLocaleString()}.-</div>
                </div>
              </div>
              <RoomMeterPhotoInput
                label="รูปมิเตอร์น้ำ"
                meterType="water"
                roomNo={room.room_no}
                billingMonth={billingMonth}
                photoUrl={waterPhotoUrl}
                onChange={setWaterPhotoUrl}
                onPreview={() => setLightboxReading({
                  ...(currentReading || {}),
                  billing_month: billingMonth,
                  prev_water: prevWater,
                  curr_water: parseFloat(waterCurr) || prevWater,
                  used_water: waterUsed,
                  water_amount: waterCost,
                  prev_elec: prevElec,
                  curr_elec: parseFloat(elecCurr) || prevElec,
                  used_elec: elecUsed,
                  elec_amount: elecCost,
                  water_photo_url: waterPhotoUrl,
                  elec_photo_url: elecPhotoUrl
                })}
                onError={(msg) => setError(msg)}
                compact
              />
            </div>

            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-2.5 space-y-1.5">
              <div className="flex items-center justify-between font-bold text-amber-900">
                <span className="flex items-center gap-1"><Zap className="w-3.5 h-3.5 text-amber-600" /> ไฟฟ้า</span>
                <span className="text-[10px] bg-amber-100 px-1.5 py-0.5 rounded-full">{elecRate} บ./หน่วย</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="block text-[10px] text-gray-500 font-bold mb-0.5">ครั้งก่อน</label>
                  <input type="number" readOnly value={prevElec} className="w-full px-1.5 py-1 bg-gray-100 border border-gray-200 rounded-md font-bold text-gray-600 text-center" />
                </div>
                <div>
                  <label className="block text-[10px] text-amber-800 font-bold mb-0.5">ครั้งนี้</label>
                  <input
                    type="number"
                    step="0.1"
                    onFocus={(e) => e.target.select()}
                    value={elecCurr}
                    onChange={(e) => setElecCurr(e.target.value)}
                    className="w-full px-1.5 py-1 bg-white border border-amber-300 rounded-md font-bold text-amber-950 text-center"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-500 font-bold mb-0.5">ค่าไฟ</label>
                  <div className="px-1.5 py-1 bg-white border border-amber-100 rounded-md font-black text-amber-800 text-right">{elecCost.toLocaleString()}.-</div>
                </div>
              </div>
              <RoomMeterPhotoInput
                label="รูปมิเตอร์ไฟ"
                meterType="elec"
                roomNo={room.room_no}
                billingMonth={billingMonth}
                photoUrl={elecPhotoUrl}
                onChange={setElecPhotoUrl}
                onPreview={() => setLightboxReading({
                  ...(currentReading || {}),
                  billing_month: billingMonth,
                  prev_water: prevWater,
                  curr_water: parseFloat(waterCurr) || prevWater,
                  used_water: waterUsed,
                  water_amount: waterCost,
                  prev_elec: prevElec,
                  curr_elec: parseFloat(elecCurr) || prevElec,
                  used_elec: elecUsed,
                  elec_amount: elecCost,
                  water_photo_url: waterPhotoUrl,
                  elec_photo_url: elecPhotoUrl
                })}
                onError={(msg) => setError(msg)}
                compact
              />
            </div>

            <div className="bg-white border border-purple-200 rounded-xl p-2.5 flex items-center justify-between">
              <span className="font-bold text-gray-700">รวมค่าน้ำ + ค่าไฟ:</span>
              <span className="font-black text-base text-purple-900">{utilityTotal.toLocaleString()}.-</span>
            </div>

            {error && !payModal.isOpen && (
              <div className="p-2 bg-red-50 border border-red-200 rounded-lg text-red-700 font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {hasUnpaidInvoice && (
              <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 font-bold text-[11px]">
                มีรายการค้างชำระอยู่ กรุณารับชำระหรือลบรายการเดิมก่อนบันทึกมิเตอร์ใหม่
              </div>
            )}

            <button
              type="button"
              disabled={savingMeter || hasUnpaidInvoice}
              onClick={handleSaveMeter}
              className="w-full py-2.5 bg-purple-700 hover:bg-purple-800 text-white font-black rounded-xl shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Check className="w-4 h-4" />
              <span>{savingMeter ? 'กำลังบันทึก...' : 'บันทึก'}</span>
            </button>
          </div>

          {/* Right Panel: ประวัติการชำระเงิน (6 Columns) */}
          <div className="w-full md:w-[66%] p-4 overflow-y-auto text-xs bg-white space-y-2.5">
            <div className="font-extrabold text-purple-950 border-b pb-2 flex items-center justify-between">
              <span>ประวัติการชำระเงิน</span>
              <span className="text-[11px] text-gray-500 font-semibold">{roomInvoices.length} รายการ</span>
            </div>

            {loadingTxns ? (
              <div className="py-12 text-center text-gray-400">กำลังโหลดประวัติ...</div>
            ) : roomInvoices.length === 0 ? (
              <div className="py-12 text-center text-gray-400 font-bold">ยังไม่มีรายการ — กรุณาบันทึกมิเตอร์น้ำ-ไฟด้านซ้าย</div>
            ) : (
              <div className="border border-gray-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-purple-900 text-white font-bold text-[11px]">
                    <tr>
                      <th className="p-2">วันบันทึก</th>
                      <th className="p-2 text-right">หน่วย/ค่าน้ำ</th>
                      <th className="p-2 text-right">หน่วย/ค่าไฟ</th>
                      <th className="p-2 text-right">ค่าเช่า</th>
                      <th className="p-2 text-right">รวม</th>
                      <th className="p-2 text-center">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {roomInvoices.map(inv => {
                      const isPaid = inv.payment_status === 'paid' || Number(inv.paid_amount || 0) >= Number(inv.total_amount || 0);
                      const paidDateStr = inv.payment_date ? String(inv.payment_date).split('T')[0] : '';
                      const canEditPaid = isPaid && paidDateStr === todayStr;
                      const wAmt = Number(inv.water_amount || 0);
                      const eAmt = Number(inv.elec_amount || 0);
                      const wUnits = inv.water_units ?? (waterRate > 0 ? Math.round((wAmt / waterRate) * 10) / 10 : 0);
                      const eUnits = inv.elec_units ?? (elecRate > 0 ? Math.round((eAmt / elecRate) * 10) / 10 : 0);
                      const invReading = (meterReadings || []).find(
                        r => r.room_id === room.id && r.billing_month === inv.billing_month
                      ) || null;
                      const invPhotos = extractMeterPhotos(invReading);

                      return (
                        <tr key={inv.id} className="hover:bg-purple-50/40">
                          <td className="p-2 whitespace-nowrap">
                            <div className="font-black text-purple-900">{formatShortThaiMonth(inv.billing_month)}</div>
                            <div className="text-[10px] text-gray-500">บันทึก {formatThaiShortDate(inv.created_at || inv.billing_month)}</div>
                          </td>
                          <td className="p-2 text-right text-blue-700 font-semibold whitespace-nowrap">
                            {wUnits}/{wAmt.toLocaleString()}
                          </td>
                          <td className="p-2 text-right text-amber-700 font-semibold whitespace-nowrap">
                            {eUnits}/{eAmt.toLocaleString()}
                          </td>
                          <td className="p-2 text-right text-gray-700 font-semibold">
                            {Number(inv.rent_amount || 0).toLocaleString()}
                          </td>
                          <td className="p-2 text-right font-black text-purple-950">
                            {Number(inv.total_amount || 0).toLocaleString()}.-
                          </td>
                          <td className="p-2">
                            <div className="flex items-center justify-center gap-1">
                              {invPhotos.count > 0 && invReading && (
                                <button
                                  type="button"
                                  onClick={() => setLightboxReading(invReading)}
                                  title={`ดูรูปมิเตอร์ (${invPhotos.count}/2)`}
                                  className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-md font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Camera className="w-3 h-3" />
                                  <span>{invPhotos.count}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onSelectInvoice?.(inv);
                                }}
                                title="พิมพ์ใบแจ้งหนี้ 80mm"
                                className="px-2 py-1 bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 rounded-md font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Printer className="w-3 h-3" />
                                <span>แจ้งหนี้</span>
                              </button>
                              {!isPaid ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openPaymentModal(inv, false)}
                                    title="รับชำระเงิน"
                                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md font-bold flex items-center gap-1 cursor-pointer"
                                  >
                                    <CreditCard className="w-3 h-3" />
                                    <span>ชำระเงิน</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteInvoice(inv)}
                                    title="ลบรายการนี้"
                                    className="p-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-md cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : canEditPaid ? (
                                <button
                                  type="button"
                                  onClick={() => openPaymentModal(inv, true)}
                                  title="แก้ไขการชำระเงิน (เฉพาะวันนี้)"
                                  className="px-2 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-md font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>แก้ไข</span>
                                </button>
                              ) : (
                                <span className="px-2 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md font-bold">
                                  ✓ ชำระแล้ว
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Nested Payment Modal (เหมือนฝั่งรายเดือน) */}
      {payModal.isOpen && payModal.invoice && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <form onSubmit={handleConfirmPay} className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-gray-200 overflow-hidden text-xs">
            <div className="px-5 py-4 border-b flex items-center justify-between">
              <div>
                <h4 className="font-black text-base text-gray-900">
                  {payModal.isEdit ? 'แก้ไขการชำระเงิน' : 'บันทึกการชำระเงิน'}
                </h4>
                <p className="text-xs text-gray-500">
                  ผู้เช่า: <span className="font-bold text-amber-700">{contract?.tenant_name || '-'}</span> | ห้อง: <span className="font-bold text-amber-700">{room.room_no}</span> | งวด: <span className="font-bold text-purple-800">{formatShortThaiMonth(payModal.invoice.billing_month)}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayModal({ isOpen: false, invoice: null, isEdit: false })}
                className="p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div>
                <label className="block font-bold text-gray-700 mb-1">วันที่ชำระเงิน</label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold text-gray-900"
                />
              </div>

              {(() => {
                const total = Number(payModal.invoice.total_amount || 0);
                const paid = Number(payModal.invoice.paid_amount || 0);
                const remaining = Math.max(0, total - paid);
                return (
                  <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 space-y-2">
                    <div className="flex justify-between items-center font-bold">
                      <span className="text-blue-900">ยอดเต็ม: {total.toLocaleString()}.-</span>
                      <span className="text-red-600">ค้างชำระ: {remaining.toLocaleString()}.-</span>
                    </div>
                    <div className="text-[11px] text-center text-gray-500 font-bold">ตัวช่วยคำนวณยอดชำระ</div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        { label: '25%', val: Math.round(total * 0.25) },
                        { label: '50%', val: Math.round(total * 0.5) },
                        { label: '75%', val: Math.round(total * 0.75) },
                        { label: 'ปิดยอด', val: remaining }
                      ].map(b => (
                        <button
                          key={b.label}
                          type="button"
                          onClick={() => setPayAmount(String(b.val))}
                          className="py-1.5 px-1 bg-white hover:bg-blue-100 border border-blue-200 rounded-lg font-bold text-gray-800 cursor-pointer"
                        >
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
                <input
                  type="number"
                  step="0.01"
                  required
                  onFocus={(e) => e.target.select()}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2.5 border-2 border-emerald-300 bg-emerald-50/30 rounded-xl font-black text-xl text-center text-emerald-600 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1.5">ประเภทการบันทึก</label>
                <div className="grid grid-cols-2 gap-2">
                  <label className={`flex items-center justify-center gap-1.5 p-2.5 rounded-xl border-2 font-bold cursor-pointer ${
                    payMethod === 'cash' ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-gray-200 bg-white text-gray-700'
                  }`}>
                    <input type="radio" name="nestedPayMethod" value="cash" checked={payMethod === 'cash'} onChange={() => setPayMethod('cash')} className="hidden" />
                    <Banknote className="w-4 h-4" />
                    <span>เงินสด</span>
                  </label>
                  <label className={`flex items-center justify-center gap-1.5 p-2.5 rounded-xl border-2 font-bold cursor-pointer ${
                    payMethod === 'transfer_scb' ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-gray-200 bg-white text-gray-700'
                  }`}>
                    <input type="radio" name="nestedPayMethod" value="transfer_scb" checked={payMethod === 'transfer_scb'} onChange={() => setPayMethod('transfer_scb')} className="hidden" />
                    <CreditCard className="w-4 h-4" />
                    <span>โอนจ่าย</span>
                  </label>
                </div>
              </div>

              {payMethod === 'transfer_scb' && (
                <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 space-y-2">
                  <div className="font-bold text-blue-900 flex items-center justify-between">
                    <span>แนบภาพสลิปโอนเงิน (สแกนอัตโนมัติ)</span>
                    {scanningSlip && <span className="text-[10px] text-blue-600 flex items-center gap-1 animate-pulse"><Sparkles className="w-3 h-3" /> กำลังอ่านยอด...</span>}
                  </div>
                  <label className="flex flex-col items-center justify-center p-3 border-2 border-dashed border-blue-300 rounded-xl bg-white hover:bg-blue-50 cursor-pointer">
                    <Upload className="w-5 h-5 text-blue-500 mb-1" />
                    <span className="font-bold text-blue-700">{slipFile ? slipFile.name : 'คลิกเพื่ออัปโหลดไฟล์สลิป'}</span>
                    <input type="file" accept="image/*" onChange={handleSlipUpload} className="hidden" />
                  </label>
                  {slipPreview && (
                    <img src={slipPreview} alt="พรีวิวสลิป" className="max-h-32 mx-auto rounded-lg border border-blue-200" />
                  )}
                </div>
              )}

              <div>
                <label className="block font-bold text-gray-700 mb-1">โน้ต / หมายเหตุ</label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="กรอกรายละเอียดเพิ่มเติม..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-800"
                />
              </div>

              {error && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-red-700 font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPayModal({ isOpen: false, invoice: null, isEdit: false })}
                  className="py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={paying || scanningSlip}
                  className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {paying ? 'กำลังบันทึก...' : 'บันทึก'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
      <RoomMeterPhotoLightbox
        isOpen={Boolean(lightboxReading)}
        onClose={() => setLightboxReading(null)}
        room={room}
        reading={lightboxReading}
        billingMonth={lightboxReading?.billing_month || billingMonth}
      />
    </div>
  );
}
