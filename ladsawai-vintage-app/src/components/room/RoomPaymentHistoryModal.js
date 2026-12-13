'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRoom } from '@/context/RoomContext';
import { supabase } from '@/lib/supabase';
import { scanSlipFile } from '@/services/monthly/monthlyPaymentService';
import {
  X, History, Printer, CreditCard, Banknote, Check,
  Loader2, Upload, Sparkles, AlertCircle, Droplet, Zap, FileText
} from 'lucide-react';

function formatShortThaiMonth(billingMonth) {
  if (!billingMonth || !String(billingMonth).includes('-')) return billingMonth || '-';
  const [yStr, mStr] = String(billingMonth).split('-');
  const shortMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const mIdx = parseInt(mStr, 10) - 1;
  const thaiYr = (parseInt(yStr, 10) + 543) % 100;
  return `${shortMonths[mIdx] || mStr} ${String(thaiYr).padStart(2, '0')}`;
}

export default function RoomPaymentHistoryModal({ isOpen, onClose, room, contract, onSelectInvoice }) {
  const { invoices, markInvoicePaid, selectedMonth, meterReadings, saveMeterReading, generateInvoice } = useRoom();

  const roomInvoices = useMemo(() => {
    if (!room) return [];
    return (invoices || [])
      .filter(inv => inv.room_id === room.id)
      .sort((a, b) => String(b.billing_month || '').localeCompare(String(a.billing_month || '')));
  }, [invoices, room]);

  const [selectedId, setSelectedId] = useState(null);
  const [leftMode, setLeftMode] = useState('payment'); // 'invoice' | 'payment'
  const [waterCurr, setWaterCurr] = useState('');
  const [elecCurr, setElecCurr] = useState('');
  const [savingInvoice, setSavingInvoice] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState(''); // '' = unselected by default
  const [slipFile, setSlipFile] = useState(null);
  const [slipPreview, setSlipPreview] = useState('');
  const [scanningSlip, setScanningSlip] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');
  const [txns, setTxns] = useState([]);
  const [loadingTxns, setLoadingTxns] = useState(false);

  const selectedInvoice = roomInvoices.find(i => i.id === selectedId) || roomInvoices[0] || null;

  const currentReading = useMemo(
    () => (meterReadings || []).find(r => r.room_id === room?.id && r.billing_month === selectedMonth) || null,
    [meterReadings, room, selectedMonth]
  );

  const prevWater = currentReading?.water_prev ?? contract?.init_water_meter ?? 0;
  const prevElec = currentReading?.elec_prev ?? contract?.init_elec_meter ?? 0;
  const waterRate = Number(contract?.water_rate ?? room?.water_rate ?? 18);
  const elecRate = Number(contract?.elec_rate ?? room?.elec_rate ?? 8);
  const waterUsed = Math.max(0, (parseFloat(waterCurr) || prevWater) - prevWater);
  const elecUsed = Math.max(0, (parseFloat(elecCurr) || prevElec) - prevElec);
  const waterCost = waterUsed * waterRate;
  const elecCost = elecUsed * elecRate;
  const rentCost = Number(contract?.rent_amount ?? room?.base_rent ?? 0);
  const estTotal = rentCost + waterCost + elecCost;

  useEffect(() => {
    if (!isOpen) return;
    setLeftMode(selectedInvoice ? 'payment' : 'invoice');
    setWaterCurr(String(currentReading?.water_curr ?? prevWater));
    setElecCurr(String(currentReading?.elec_curr ?? prevElec));
  }, [isOpen, room?.id]);

  const handleSaveAndPrintInvoice = async () => {
    if (!room) return;
    setSavingInvoice(true);
    setError('');
    try {
      const reading = await saveMeterReading({
        room_id: room.id,
        room_no: room.room_no,
        billing_month: selectedMonth,
        water_prev: prevWater,
        water_curr: parseFloat(waterCurr) || prevWater,
        water_rate: waterRate,
        elec_prev: prevElec,
        elec_curr: parseFloat(elecCurr) || prevElec,
        elec_rate: elecRate
      });
      const inv = await generateInvoice(room, contract, reading);
      if (inv?.id) setSelectedId(inv.id);
      setLeftMode('payment');
      onSelectInvoice?.(inv);
    } catch (err) {
      setError(err.message || 'บันทึกใบแจ้งหนี้ไม่สำเร็จ');
    } finally {
      setSavingInvoice(false);
    }
  };

  const fetchRoomTxns = useCallback(async () => {
    if (!roomInvoices.length) {
      setTxns([]);
      return;
    }
    setLoadingTxns(true);
    try {
      const invIds = roomInvoices.map(i => i.id);
      const { data, error: qErr } = await supabase
        .from('transactions')
        .select('*')
        .in('booking_ref', invIds)
        .order('timestamp', { ascending: false });
      if (!qErr && Array.isArray(data)) {
        setTxns(data);
      }
    } catch (e) {
      console.warn('Could not fetch room transactions:', e?.message);
    } finally {
      setLoadingTxns(false);
    }
  }, [roomInvoices]);

  useEffect(() => {
    if (isOpen && roomInvoices.length > 0) {
      const firstUnpaid = roomInvoices.find(i => i.payment_status !== 'paid' && i.status !== 'paid');
      setSelectedId((firstUnpaid || roomInvoices[0]).id);
      setPayAmount('');
      setPayMethod('');
      setSlipFile(null);
      setSlipPreview('');
      setError('');
      fetchRoomTxns();
    } else if (!isOpen) {
      setSelectedId(null);
    }
  }, [isOpen, roomInvoices, fetchRoomTxns]);

  if (!isOpen || !room) return null;

  const paidForSelected = txns
    .filter(t => t.booking_ref === selectedInvoice?.id)
    .reduce((sum, t) => sum + (parseFloat(t.total_amount) || 0), 0);
  const totalBill = parseFloat(selectedInvoice?.total_amount || 0);
  const remaining = Math.max(0, totalBill - paidForSelected);

  const handleSlipSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setSlipFile(file);
    const reader = new FileReader();
    reader.onload = () => setSlipPreview(reader.result);
    reader.readAsDataURL(file);

    setScanningSlip(true);
    try {
      const ocrRes = await scanSlipFile(file);
      if (ocrRes?.amount && parseFloat(ocrRes.amount) > 0) {
        setPayAmount(String(ocrRes.amount));
      }
    } catch (ocrErr) {
      console.warn('OCR slip scan notice:', ocrErr?.message);
    } finally {
      setScanningSlip(false);
    }
  };

  const handleConfirmPay = async (e) => {
    e.preventDefault();
    setError('');
    if (!selectedInvoice) {
      setError('กรุณาเลือกบิลที่ต้องการชำระ');
      return;
    }
    const amt = parseFloat(payAmount);
    if (!amt || amt <= 0) {
      setError('กรุณากรอกยอดเงินที่ชำระให้ถูกต้อง');
      return;
    }
    if (!payMethod) {
      setError('กรุณาเลือกช่องทางชำระเงิน (เงินสด หรือ โอนเงิน)');
      return;
    }
    if (payMethod === 'transfer_scb' && !slipFile && !slipPreview) {
      setError('กรณีโอนเงิน กรุณาแนบภาพสลิปการโอนเงินทุกครั้ง');
      return;
    }

    setPaying(true);
    try {
      const methodLabel = payMethod === 'cash' ? 'เงินสด' : 'โอนจ่าย';
      const txnPayload = {
        id: `TXN-RM-${Date.now()}`,
        booking_ref: selectedInvoice.id,
        date: new Date().toISOString().split('T')[0],
        category: 'ค่าเช่าห้อง',
        total_amount: amt,
        method: methodLabel,
        note: `ห้อง ${room.room_no} (${selectedInvoice.billing_month})`,
        officer: contract?.tenant_name || 'Admin',
        timestamp: new Date().toISOString(),
        slip_url: payMethod === 'transfer_scb' ? slipPreview : null,
        bill_type: 'Room'
      };

      const { error: insErr } = await supabase.from('transactions').insert([txnPayload]);
      if (insErr) throw insErr;

      if (paidForSelected + amt >= totalBill) {
        await markInvoicePaid(selectedInvoice.id, {
          payment_method: payMethod,
          payment_date: new Date().toISOString()
        });
      }

      // Clear form inputs immediately
      setPayAmount('');
      setPayMethod('');
      setSlipFile(null);
      setSlipPreview('');
      await fetchRoomTxns();
    } catch (err) {
      setError(err.message || 'เกิดข้อผิดพลาดในการบันทึกชำระเงิน');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-purple-200 max-w-4xl w-full overflow-hidden flex flex-col max-h-[92dvh]">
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

        {/* Body: 2-Column Split (Left = Invoice/Payment Switch, Right = 3-Column History Table) */}
        <div className="flex-1 overflow-y-auto md:overflow-hidden flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-gray-200">
          {/* Left Panel */}
          <div className="w-full md:w-1/2 p-4 overflow-y-auto space-y-3.5 text-xs bg-gray-50/50">
            {/* Mode Switch */}
            <div className="grid grid-cols-2 gap-1.5 bg-gray-200/80 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setLeftMode('invoice')}
                className={`py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  leftMode === 'invoice' ? 'bg-white text-purple-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>ใบแจ้งหนี้</span>
              </button>
              <button
                type="button"
                onClick={() => setLeftMode('payment')}
                className={`py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  leftMode === 'payment' ? 'bg-white text-emerald-800 shadow-xs' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>รับชำระเงิน</span>
              </button>
            </div>

            {leftMode === 'invoice' ? (
              <div className="space-y-3">
                <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between font-bold text-blue-900">
                    <span className="flex items-center gap-1"><Droplet className="w-3.5 h-3.5 text-blue-600" /> มิเตอร์น้ำประปา</span>
                    <span className="text-[11px] bg-blue-100 px-2 py-0.5 rounded-full">หน่วยละ {waterRate} บ.</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-gray-500 font-bold mb-0.5">ครั้งก่อน</label>
                      <input type="number" readOnly value={prevWater} className="w-full px-2 py-1.5 bg-gray-100 border border-gray-200 rounded-lg font-bold text-gray-600" />
                    </div>
                    <div>
                      <label className="block text-[10px] text-blue-800 font-bold mb-0.5">ครั้งนี้</label>
                      <input
                        type="number"
                        step="0.1"
                        onFocus={(e) => e.target.select()}
                        value={waterCurr}
                        onChange={(e) => setWaterCurr(e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-blue-300 rounded-lg font-bold text-blue-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-gray-500 font-bold mb-0.5">ค่าน้ำ</label>
                      <div className="px-2 py-1.5 bg-white border border-blue-100 rounded-lg font-black text-blue-800 text-right">{waterCost.toLocaleString()}.-</div>
                    </div>
                  </div>
                </div>

                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between font-bold text-amber-900">
                    <span className="flex items-center gap-1"><Zap className="w-3.5 h-3.5 text-amber-600" /> มิเตอร์ไฟฟ้า</span>
                    <span className="text-[11px] bg-amber-100 px-2 py-0.5 rounded-full">หน่วยละ {elecRate} บ.</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-gray-500 font-bold mb-0.5">ครั้งก่อน</label>
                      <input type="number" readOnly value={prevElec} className="w-full px-2 py-1.5 bg-gray-100 border border-gray-200 rounded-lg font-bold text-gray-600" />
                    </div>
                    <div>
                      <label className="block text-[10px] text-amber-800 font-bold mb-0.5">ครั้งนี้</label>
                      <input
                        type="number"
                        step="0.1"
                        onFocus={(e) => e.target.select()}
                        value={elecCurr}
                        onChange={(e) => setElecCurr(e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-amber-300 rounded-lg font-bold text-amber-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-gray-500 font-bold mb-0.5">ค่าไฟ</label>
                      <div className="px-2 py-1.5 bg-white border border-amber-100 rounded-lg font-black text-amber-800 text-right">{elecCost.toLocaleString()}.-</div>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-purple-200 rounded-xl p-3 flex items-center justify-between">
                  <span className="font-bold text-gray-700">ยอดรวมสุทธิ (ค่าเช่า {rentCost.toLocaleString()} + น้ำ/ไฟ):</span>
                  <span className="font-black text-base text-purple-900">{estTotal.toLocaleString()}.-</span>
                </div>

                {error && (
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={savingInvoice}
                  onClick={handleSaveAndPrintInvoice}
                  className="w-full py-2.5 bg-purple-700 hover:bg-purple-800 text-white font-black rounded-xl shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-4 h-4" />
                  <span>{savingInvoice ? 'กำลังบันทึก...' : 'บันทึก & พิมพ์ใบแจ้งหนี้ (80mm)'}</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleConfirmPay} className="space-y-3.5">
            {selectedInvoice && (
              <div className="bg-white border border-purple-200 rounded-xl p-3 space-y-1.5 shadow-2xs">
                <div className="flex justify-between items-center">
                  <span className="font-extrabold text-purple-950">งวด {formatShortThaiMonth(selectedInvoice.billing_month)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectInvoice?.(selectedInvoice);
                    }}
                    className="text-[11px] text-purple-700 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> พิมพ์ 80mm
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 border-t text-center">
                  <div>
                    <div className="text-[10px] text-gray-500">ยอดบิล</div>
                    <div className="font-black text-gray-900">{totalBill.toLocaleString()}.-</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-gray-500">ชำระแล้ว</div>
                    <div className="font-black text-emerald-700">{paidForSelected.toLocaleString()}.-</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-gray-500">คงเหลือ</div>
                    <div className="font-black text-red-600">{remaining.toLocaleString()}.-</div>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="font-extrabold text-gray-800 block">ยอดเงินที่ชำระ (บาท) *</label>
              <input
                type="number"
                step="any"
                value={payAmount}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder="กรอกจำนวนเงิน เช่น 3000"
                className="w-full p-2.5 border border-gray-300 rounded-xl bg-white font-black text-base text-purple-950 focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-extrabold text-gray-800 block">ช่องทางการชำระเงิน *</label>
              <div className="grid grid-cols-2 gap-2">
                <label className={`p-2.5 rounded-xl border-2 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  payMethod === 'cash'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                    : 'border-gray-200 bg-white text-gray-600'
                }`}>
                  <input
                    type="radio"
                    name="roomPayMethod"
                    value="cash"
                    checked={payMethod === 'cash'}
                    onChange={() => {
                      setPayMethod('cash');
                      setSlipFile(null);
                      setSlipPreview('');
                    }}
                    className="accent-emerald-600"
                  />
                  <Banknote className="w-4 h-4" />
                  <span>เงินสด</span>
                </label>

                <label className={`p-2.5 rounded-xl border-2 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  payMethod === 'transfer_scb'
                    ? 'border-purple-600 bg-purple-50 text-purple-900'
                    : 'border-gray-200 bg-white text-gray-600'
                }`}>
                  <input
                    type="radio"
                    name="roomPayMethod"
                    value="transfer_scb"
                    checked={payMethod === 'transfer_scb'}
                    onChange={() => setPayMethod('transfer_scb')}
                    className="accent-purple-600"
                  />
                  <CreditCard className="w-4 h-4" />
                  <span>โอนเงิน SCB</span>
                </label>
              </div>
            </div>

            {payMethod === 'transfer_scb' && (
              <div className="bg-purple-50/70 border border-purple-200 rounded-xl p-3 space-y-2">
                <div className="font-extrabold text-purple-950 flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Upload className="w-3.5 h-3.5" /> แนบสลิปโอนเงิน (บังคับ) *
                  </span>
                  {scanningSlip && (
                    <span className="text-[10px] text-purple-700 flex items-center gap-1 animate-pulse">
                      <Sparkles className="w-3 h-3" /> กำลังอ่านยอด OCR...
                    </span>
                  )}
                </div>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleSlipSelect}
                  className="text-xs w-full file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-purple-100 file:text-purple-900 cursor-pointer"
                />
                {slipPreview && (
                  <img src={slipPreview} alt="Slip" className="max-h-32 mx-auto rounded-lg border border-purple-200 object-contain bg-white" />
                )}
              </div>
            )}

            {error && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-1.5 font-bold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={paying || scanningSlip}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-sm shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {paying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>{paying ? 'กำลังบันทึก...' : 'ยืนยันรับชำระเงิน'}</span>
            </button>
              </form>
            )}
          </div>

          {/* Right Panel: 3-Column Payment History Table */}
          <div className="w-full md:w-1/2 p-4 overflow-y-auto text-xs bg-white space-y-2.5">
            <div className="font-extrabold text-purple-950 border-b pb-2 flex items-center justify-between">
              <span>ประวัติการชำระเงิน</span>
              <span className="text-[11px] text-gray-500 font-semibold">{txns.length} รายการ</span>
            </div>

            {loadingTxns ? (
              <div className="py-12 text-center text-gray-400">กำลังโหลดประวัติ...</div>
            ) : txns.length === 0 ? (
              <div className="py-12 text-center text-gray-400 font-bold">ยังไม่มีประวัติการชำระเงิน</div>
            ) : (
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-purple-900 text-white font-bold text-[11px]">
                    <tr>
                      <th className="p-2.5">เดือน</th>
                      <th className="p-2.5 text-center">ชำระ</th>
                      <th className="p-2.5 text-right">จำนวน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {txns.map((t, idx) => {
                      const invMatch = roomInvoices.find(i => i.id === t.booking_ref);
                      const monthLabel = formatShortThaiMonth(invMatch?.billing_month || t.date?.slice(0, 7));
                      const isCash = String(t.method || '').includes('สด');
                      return (
                        <tr key={t.id || idx} className="hover:bg-purple-50/40 font-semibold">
                          <td className="p-2.5 text-gray-900">{monthLabel}</td>
                          <td className="p-2.5 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isCash ? 'bg-emerald-100 text-emerald-800' : 'bg-purple-100 text-purple-800'
                            }`}>
                              {isCash ? 'สด' : 'โอน'}
                            </span>
                          </td>
                          <td className="p-2.5 text-right font-black text-emerald-700">
                            {Number(t.total_amount || 0).toLocaleString()}.-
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
    </div>
  );
}
