'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import { useRoom } from '@/context/RoomContext';
import { supabase } from '@/lib/supabase';
import { scanSlipFile } from '@/services/monthly/monthlyPaymentService';
import {
  X, Search, CreditCard, Banknote, Printer, Droplet, Zap,
  Plus, Upload, Sparkles, AlertCircle, Check, Loader2, FileText, Trash2, Copy, Share2
} from 'lucide-react';

function formatShortThaiMonth(billingMonth) {
  if (!billingMonth || !String(billingMonth).includes('-')) return billingMonth || '-';
  const [yStr, mStr] = String(billingMonth).split('-');
  const shortMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const mIdx = parseInt(mStr, 10) - 1;
  const thaiYr = (parseInt(yStr, 10) + 543) % 100;
  return `${shortMonths[mIdx] || mStr} ${String(thaiYr).padStart(2, '0')}`;
}

export default function RoomBillingManagerModal({ isOpen, onClose, onOpenInvoice }) {
  const {
    rooms, contracts, invoices, meterReadings,
    selectedMonth, setSelectedMonth,
    saveMeterReading, generateInvoice, markInvoicePaid, fetchAllRoomData
  } = useRoom();

  const [search, setSearch] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState(null);
  const [txns, setTxns] = useState([]);
  const [loadingTxns, setLoadingTxns] = useState(false);

  const handleDeletePayment = async (txn) => {
    if (!confirm('ยืนยันลบรายการชำระเงินนี้ (เฉพาะวันนี้)?')) return;
    await supabase.from('room_payments').delete().eq('id', txn.id);
    if (txn.invoice_id) {
      const inv = (invoices || []).find(i => i.id === txn.invoice_id);
      const nextPaid = Math.max(0, Number(inv?.paid_amount || 0) - Number(txn.amount || 0));
      const totalAmt = Number(inv?.total_amount || 0);
      const nextStatus = nextPaid <= 0 ? 'unpaid' : (nextPaid >= totalAmt ? 'paid' : 'partial');
      await supabase
        .from('room_invoices')
        .update({
          payment_status: nextStatus,
          paid_amount: nextPaid,
          updated_at: new Date().toISOString()
        })
        .eq('id', txn.invoice_id);
    }
    await fetchAllRoomData?.();
    if (selectedRow?.room?.id) await fetchTxnsForRoom(selectedRow.room.id);
  };

  const handlePrintReceipt80mm = () => {
    if (!selectedRow?.invoice) return;
    const inv = selectedRow.invoice;
    const w = window.open('', '_blank', 'width=400,height=700');
    if (!w) return;
    const total = Number(inv.total_amount || 0);
    const paid = Number(inv.paid_amount || 0);
    const remaining = Math.max(0, total - paid);
    const wRate = Number(selectedRow.contract?.water_rate ?? selectedRow.room?.water_rate ?? 18);
    const eRate = Number(selectedRow.contract?.elec_rate ?? selectedRow.room?.elec_rate ?? 8);
    const wAmt = Number(inv.water_amount || 0);
    const eAmt = Number(inv.elec_amount || 0);
    const wUnits = wRate > 0 ? Math.round((wAmt / wRate) * 10) / 10 : 0;
    const eUnits = eRate > 0 ? Math.round((eAmt / eRate) * 10) / 10 : 0;
    const historyHtml = (txns || []).map((t, idx) => `
      <div class="row" style="font-size:10px;">
        <span>${idx + 1}. ${String(t.created_at || '').slice(0, 10)} (${t.payment_method === 'cash' ? 'สด' : 'โอน'})</span>
        <span>${Number(t.amount || 0).toLocaleString()}.00</span>
      </div>
    `).join('');

    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>ใบเสร็จรับเงิน</title>
      <style>@page{size:80mm auto;margin:4mm;}body{font-family:sans-serif;font-size:12px;width:72mm;margin:0 auto;color:#111;}
      .c{text-align:center;}.b{font-weight:bold;}.row{display:flex;justify-content:space-between;margin:3px 0;}
      hr{border:none;border-top:1px dashed #999;margin:6px 0;}</style></head><body>
      <div class="c b" style="font-size:14px;">ตลาดนัดลาดสวายวินเทจ</div>
      <div class="c" style="font-size:10px;">เลขที่ 52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
      <div class="c" style="font-size:10px;">โทร. 092-869-7774</div>
      <div class="c b" style="margin:6px 0;border:1px solid #333;padding:3px;">ใบเสร็จรับเงินค่าเช่าห้อง</div>
      <div class="row"><span>ห้องเช่า:</span><span class="b">${selectedRow.room.room_no}</span></div>
      <div class="row"><span>ผู้เช่า:</span><span>${selectedRow.contract.tenant_name}</span></div>
      <div class="row"><span>งวดเดือน:</span><span>${formatShortThaiMonth(inv.billing_month)}</span></div>
      <hr/>
      <div class="row"><span>ค่าเช่าห้อง</span><span>${Number(inv.rent_amount || 0).toLocaleString()}.00</span></div>
      <div class="row"><span>ค่าน้ำ (${wUnits} หน่วย × ${wRate} บ.)</span><span>${wAmt.toLocaleString()}.00</span></div>
      <div class="row"><span>ค่าไฟ (${eUnits} หน่วย × ${eRate} บ.)</span><span>${eAmt.toLocaleString()}.00</span></div>
      <hr/>
      <div class="row b"><span>ยอดรวมบิล</span><span>${total.toLocaleString()}.00 บ.</span></div>
      <div class="row b" style="color:#047857;"><span>ชำระแล้ว</span><span>${paid.toLocaleString()}.00 บ.</span></div>
      <div class="row b"><span>คงเหลือ</span><span>${remaining.toLocaleString()}.00 บ.</span></div>
      ${historyHtml ? `<hr/><div class="b" style="font-size:10px;margin-bottom:3px;">ประวัติการชำระเงิน:</div>${historyHtml}` : ''}
      <hr/>
      <div class="c" style="font-size:10px;margin-top:8px;">ขอบคุณที่ใช้บริการ</div>
      <script>window.onload=()=>{window.print();}</script></body></html>`);
    w.document.close();
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const [meterModal, setMeterModal] = useState({ isOpen: false, room: null, contract: null });
  const [waterCurr, setWaterCurr] = useState('');
  const [elecCurr, setElecCurr] = useState('');
  const [savingMeter, setSavingMeter] = useState(false);
  const [meterErr, setMeterErr] = useState('');

  // Payment sub-modal
  const [payModal, setPayModal] = useState({ isOpen: false, invoice: null });
  const [payDate, setPayDate] = useState(() => new Date().toISOString().split('T')[0]);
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

  const captureReceiptBlob = async () => {
    if (!receiptCardRef.current) return null;
    try {
      const canvas = await html2canvas(receiptCardRef.current, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
      return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    } catch (err) {
      console.warn('captureReceiptBlob fallback:', err);
      return null;
    }
  };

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
      const { data, error } = await supabase
        .from('room_payments')
        .select('*')
        .eq('room_id', roomId)
        .order('payment_date', { ascending: false });
      if (!error && data) {
        setTxns(data.map(p => ({
          id: p.id,
          invoice_id: p.invoice_id,
          amount: Number(p.amount || 0),
          payment_method: p.payment_method || 'cash',
          created_at: p.payment_date || p.created_at,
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

  useEffect(() => {
    if (!isOpen) return;
    if (selectedRow?.room?.id) {
      fetchTxnsForRoom(selectedRow.room.id);
    } else {
      setTxns([]);
    }
  }, [isOpen, selectedRow?.room?.id, fetchTxnsForRoom]);

  if (!isOpen) return null;

  const openMeterModal = (room, contract, reading) => {
    const prevW = Number(reading?.water_prev ?? contract?.init_water_meter ?? 0);
    const prevE = Number(reading?.elec_prev ?? contract?.init_elec_meter ?? 0);
    setWaterCurr(String(reading?.water_curr ?? prevW));
    setElecCurr(String(reading?.elec_curr ?? prevE));
    setMeterErr('');
    setMeterModal({ isOpen: true, room, contract });
  };

  const handleSaveMeter = async (e) => {
    e.preventDefault();
    const { room, contract } = meterModal;
    if (!room) return;
    const prevW = Number(contract?.init_water_meter ?? 0);
    const prevE = Number(contract?.init_elec_meter ?? 0);
    const wRate = Number(contract?.water_rate ?? room?.water_rate ?? 18);
    const eRate = Number(contract?.elec_rate ?? room?.elec_rate ?? 8);
    const wCurr = parseFloat(waterCurr) || prevW;
    const eCurr = parseFloat(elecCurr) || prevE;
    const wCost = Math.max(0, wCurr - prevW) * wRate;
    const eCost = Math.max(0, eCurr - prevE) * eRate;
    const rent = Number(contract?.rent_amount ?? room?.base_rent ?? 0);

    setSavingMeter(true);
    setMeterErr('');
    try {
      const reading = await saveMeterReading({
        room_id: room.id,
        room_no: room.room_no || '',
        billing_month: billingMonth,
        water_prev: prevW,
        water_curr: wCurr,
        water_rate: wRate,
        elec_prev: prevE,
        elec_curr: eCurr,
        elec_rate: eRate
      });
      await generateInvoice({
        room_id: room.id,
        room_no: room.room_no || '',
        contract_id: contract?.id || null,
        billing_month: billingMonth,
        rent_amount: rent,
        water_amount: wCost,
        elec_amount: eCost,
        reading_id: reading?.id || null,
        due_date: `${billingMonth}-05`
      });
      setMeterModal({ isOpen: false, room: null, contract: null });
    } catch (err) {
      setMeterErr(err.message || 'บันทึกมิเตอร์ไม่สำเร็จ');
    } finally {
      setSavingMeter(false);
    }
  };

  const openPayModal = (invoice) => {
    if (!invoice) return;
    setPayDate(new Date().toISOString().split('T')[0]);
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
      const ocr = await scanSlipFile(file);
      if (ocr?.amount && Number(ocr.amount) > 0) setPayAmount(String(ocr.amount));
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
      await markInvoicePaid(inv.id, {
        payment_method: payMethod,
        paid_amount: amt,
        paid_at: payDate ? `${payDate}T12:00:00` : new Date().toISOString(),
        note: payNote
      });
      setPayModal({ isOpen: false, invoice: null });
      await fetchTxnsForRoom(selectedRow?.room?.id);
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

        {/* Body: Left Table + Right History */}
        <div className="flex-1 overflow-hidden flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-gray-200">
          {/* Left Panel */}
          <div className="w-full md:w-[62%] p-4 flex flex-col overflow-hidden bg-gray-50/40">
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
                <option value="2026-10">ตุลาคม 2569</option>
                <option value="2026-11">พฤศจิกายน 2569</option>
                <option value="2026-12">ธันวาคม 2569</option>
                <option value="2027-01">มกราคม 2570</option>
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
                        onClick={() => setSelectedRoomId(room.id)}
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
                          {!invoice ? (
                            <button
                              type="button"
                              onClick={() => openMeterModal(room, contract, reading)}
                              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-md font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Droplet className="w-3 h-3" />
                              <span>จดมิเตอร์</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onOpenInvoice?.(invoice, room, contract, reading)}
                              className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-md font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                              <span>แจ้งหนี้</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Panel: Selected Room Payment History */}
          <div className="w-full md:w-[38%] p-4 flex flex-col overflow-hidden bg-white text-xs">
            {selectedRow ? (
              <>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-3 flex items-center justify-between">
                  <div>
                    <div className="font-black text-amber-950">กำลังเลือก ห้อง {selectedRow.room.room_no} : {selectedRow.contract.tenant_name}</div>
                    <div className="text-[11px] text-amber-800">
                      งวด {formatShortThaiMonth(billingMonth)} · ยอดรวม {Number(selectedRow.invoice?.total_amount ?? selectedRow.contract.rent_amount ?? 0).toLocaleString()}.-
                    </div>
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
                    const isToday = String(t.created_at || '').slice(0, 10) === todayStr;
                    return (
                      <div key={t.id} className="p-3 border border-gray-200 rounded-xl bg-white shadow-2xs space-y-1.5">
                        <div className="flex justify-between items-start">
                          <div>
                            <div className="font-extrabold text-gray-900">ค่าเช่าห้องรายเดือน</div>
                            <div className="text-[10px] text-gray-500">วันที่ {String(t.created_at || '').slice(0, 10)}</div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-black text-sm text-emerald-700">{Number(t.amount || 0).toLocaleString()}.-</span>
                            {isToday && (
                              <button
                                type="button"
                                onClick={() => handleDeletePayment(t)}
                                title="ลบรายการชำระ (เฉพาะวันนี้)"
                                className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="px-2 py-0.5 rounded-full font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {t.payment_method === 'cash' ? 'เงินสด' : 'โอนจ่าย SCB'}
                          </span>
                          <span className="text-gray-500">{t.note}</span>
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

      {/* Meter Sub-Modal */}
      {meterModal.isOpen && meterModal.room && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <form onSubmit={handleSaveMeter} className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-amber-200 overflow-hidden text-xs">
            <div className="bg-amber-600 px-5 py-3.5 text-white flex justify-between items-center">
              <div className="font-black text-sm">💧⚡ จดมิเตอร์น้ำ-ไฟ · ห้อง {meterModal.room.room_no}</div>
              <button type="button" onClick={() => setMeterModal({ isOpen: false, room: null, contract: null })} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block font-bold text-blue-900 mb-1">เลขมิเตอร์น้ำประปา (ครั้งนี้)</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  onFocus={(e) => e.target.select()}
                  value={waterCurr}
                  onChange={(e) => setWaterCurr(e.target.value)}
                  className="w-full px-3 py-2 border border-blue-300 rounded-xl font-bold text-blue-950"
                />
              </div>
              <div>
                <label className="block font-bold text-amber-900 mb-1">เลขมิเตอร์ไฟฟ้า (ครั้งนี้)</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  onFocus={(e) => e.target.select()}
                  value={elecCurr}
                  onChange={(e) => setElecCurr(e.target.value)}
                  className="w-full px-3 py-2 border border-amber-300 rounded-xl font-bold text-amber-950"
                />
              </div>
              {meterErr && <div className="p-2 bg-red-50 text-red-700 rounded-lg font-bold">{meterErr}</div>}
              <div className="grid grid-cols-2 gap-2 pt-2">
                <button type="button" onClick={() => setMeterModal({ isOpen: false, room: null, contract: null })} className="py-2 bg-gray-100 rounded-xl font-bold cursor-pointer">ยกเลิก</button>
                <button type="submit" disabled={savingMeter} className="py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-black cursor-pointer">
                  {savingMeter ? 'กำลังบันทึก...' : 'บันทึกมิเตอร์'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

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
                <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold" />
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
              <input type="text" value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="โน้ต / หมายเหตุ..." className="w-full px-3 py-2 border border-gray-300 rounded-xl" />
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
        const wRate = Number(selectedRow.contract?.water_rate ?? selectedRow.room?.water_rate ?? 18);
        const eRate = Number(selectedRow.contract?.elec_rate ?? selectedRow.room?.elec_rate ?? 8);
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
                      const blob = await captureReceiptBlob();
                      if (blob && navigator.clipboard?.write) {
                        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                        alert('คัดลอกรูปใบเสร็จเรียบร้อยแล้ว (วางส่งใน LINE ได้เลย)');
                      } else {
                        navigator.clipboard?.writeText(copyText);
                        alert('คัดลอกข้อความใบเสร็จแล้ว');
                      }
                    }}
                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold flex items-center gap-1 cursor-pointer text-[11px]"
                  >
                    <Copy className="w-3 h-3" /> คัดลอก
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const blob = await captureReceiptBlob();
                      if (blob) {
                        const file = new File([blob], `receipt-${selectedRow.room.room_no}.png`, { type: 'image/png' });
                        if (navigator.canShare?.({ files: [file] })) {
                          await navigator.share({ files: [file], title: 'ใบเสร็จรับเงินค่าเช่าห้อง' });
                          return;
                        }
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `receipt-${selectedRow.room.room_no}.png`;
                        a.click();
                        URL.revokeObjectURL(url);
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

              <div ref={receiptCardRef} className="p-4 space-y-2 max-h-[78dvh] overflow-y-auto bg-white">
                <div className="text-center space-y-0.5">
                  <img src="/logo.png" alt="Logo" className="w-12 h-12 mx-auto object-contain" />
                  <div className="font-black text-sm">ตลาดนัดลาดสวายวินเทจ</div>
                  <div className="text-[10px] text-gray-500">เลขที่ 52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
                  <div className="text-[10px] text-gray-500">โทร. 092-869-7774</div>
                  <div className="font-black text-xs pt-1">ตั๋ว/ใบเสร็จ (ห้องเช่า)</div>
                </div>

                <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-[11px]">
                  <div className="flex justify-between"><span className="text-gray-500">เลขที่ :</span><span className="font-mono font-bold">{inv.invoice_no || '-'}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">ประจำเดือน :</span><span className="font-bold">{formatShortThaiMonth(inv.billing_month)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">ผู้เช่า :</span><span className="font-bold">{selectedRow.contract.tenant_name}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">ห้องเช่า :</span><span className="font-bold">{selectedRow.room.room_no}</span></div>
                </div>

                <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-[11px]">
                  <div className="flex justify-between font-bold text-purple-800">
                    <span>ค่าเช่าห้องรายเดือน</span>
                    <span>{Number(inv.rent_amount || 0).toLocaleString()}.00</span>
                  </div>
                  <div className="flex justify-between font-bold text-blue-700">
                    <span>ค่าน้ำประปา ({wUnits} หน่วย × {wRate} บ.)</span>
                    <span>{wAmt.toLocaleString()}.00</span>
                  </div>
                  <div className="flex justify-between font-bold text-amber-700">
                    <span>ค่าไฟฟ้า ({eUnits} หน่วย × {eRate} บ.)</span>
                    <span>{eAmt.toLocaleString()}.00</span>
                  </div>
                </div>

                {txns.length > 0 && (
                  <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-[11px]">
                    <div className="grid grid-cols-3 font-bold text-gray-500 text-[10px]">
                      <span>วันชำระ</span>
                      <span className="text-center">ช่องทางชำระ</span>
                      <span className="text-right">จำนวนเงิน</span>
                    </div>
                    {txns.map(t => (
                      <div key={t.id} className="grid grid-cols-3">
                        <span>{String(t.created_at || '').slice(0, 10)}</span>
                        <span className="text-center text-blue-700 font-bold">{t.payment_method === 'cash' ? 'เงินสด' : 'โอนเงิน'}</span>
                        <span className="text-right font-bold">{Number(t.amount || 0).toLocaleString()}.00</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-[11px]">
                  <div className="flex justify-between font-bold"><span>รวมเป็นเงินทั้งสิ้น :</span><span>{total.toLocaleString()}.00</span></div>
                  <div className="flex justify-between font-bold text-emerald-700"><span>ชำระแล้วรวมทั้งสิ้น :</span><span>{paid.toLocaleString()}.00</span></div>
                  <div className="flex justify-between font-bold text-blue-700"><span>คิดเป็นเปอร์เซ็นต์ :</span><span>{pct}%</span></div>
                  <div className={`flex justify-between font-black ${remaining > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                    <span>ค้างชำระ/คงเหลือ :</span><span>{remaining.toLocaleString()}.00</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
