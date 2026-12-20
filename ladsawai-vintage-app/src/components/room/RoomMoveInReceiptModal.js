'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { X, Banknote, CreditCard, Upload, Printer, Copy, Share2, CheckCircle2, AlertCircle, Sparkles } from 'lucide-react';
import { useRoom } from '@/context/RoomContext';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { copyReceiptImage, shareReceiptImage } from '@/utils/receiptImageHelper';
import { scanRoomSlipFile, uploadRoomSlipPhoto } from '@/services/room/roomSlipService';
import { formatThaiDate, getBangkokTodayIso } from '@/services/room/roomContractExpiryService';

export default function RoomMoveInReceiptModal({ isOpen, onClose, room, contract }) {
  const { roomPayments, reservations, recordRoomPayment, showToast } = useRoom();
  const { adminUser } = useAuthAdmin();
  const receiptRef = useRef(null);

  const [payDate, setPayDate] = useState(getBangkokTodayIso);
  const [depositAmt, setDepositAmt] = useState('0');
  const [advanceAmt, setAdvanceAmt] = useState('0');
  const [bookingDeduction, setBookingDeduction] = useState('0');
  const [payMethod, setPayMethod] = useState('');
  const [slipFile, setSlipFile] = useState(null);
  const [slipPreview, setSlipPreview] = useState('');
  const [scanning, setScanning] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedPayment, setSavedPayment] = useState(null);

  const existingMoveInPayment = useMemo(() => {
    if (!contract?.id) return null;
    return (roomPayments || []).find(
      (p) => p.contract_id === contract.id && p.payment_type === 'move_in_deposit'
    ) || null;
  }, [roomPayments, contract?.id]);

  const linkedBookingDeposit = useMemo(() => {
    if (!room?.id || !contract?.tenant_name) return 0;
    const match = (reservations || []).find(
      (r) =>
        r.room_id === room.id &&
        (r.status === 'converted' || r.status === 'reserved') &&
        String(r.phone || '').replace(/\D/g, '') === String(contract.phone || '').replace(/\D/g, '')
    );
    return Number(match?.deposit_amount || 0);
  }, [reservations, room?.id, contract?.tenant_name, contract?.phone]);

  useEffect(() => {
    if (!isOpen || !contract) return;
    setPayDate(getBangkokTodayIso());
    setDepositAmt(String(Number(contract.deposit_amount || 0)));
    setAdvanceAmt(String(Number(contract.advance_rent || contract.rent_amount || 0)));
    setBookingDeduction(String(linkedBookingDeposit));
    setPayMethod('');
    setSlipFile(null);
    setSlipPreview('');
    setNote('');
    setError('');
    setSavedPayment(existingMoveInPayment || null);
  }, [isOpen, contract, existingMoveInPayment, linkedBookingDeposit]);

  if (!isOpen || !room || !contract) return null;

  const numDeposit = Math.max(0, parseFloat(depositAmt) || 0);
  const numAdvance = Math.max(0, parseFloat(advanceAmt) || 0);
  const numDeduct = Math.max(0, parseFloat(bookingDeduction) || 0);
  const netPayable = Math.max(0, numDeposit + numAdvance - numDeduct);

  const handleSlipChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSlipFile(file);
    setSlipPreview(URL.createObjectURL(file));
    setScanning(true);
    try {
      await scanRoomSlipFile(file);
    } catch {
      // Optional OCR assist only
    } finally {
      setScanning(false);
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (netPayable <= 0) {
      setError('ยอดรับเงินแรกเข้าต้องมากกว่า 0 บาท');
      return;
    }
    if (!payMethod) {
      setError('กรุณาเลือกช่องทางการรับชำระ (เงินสด หรือ โอนจ่าย SCB)');
      return;
    }
    if (payMethod === 'transfer_scb' && !slipFile) {
      setError('กรุณาแนบรูปสลิปโอนเงินก่อนบันทึก');
      return;
    }

    setSaving(true);
    setError('');
    try {
      let slipUrl = null;
      if (payMethod === 'transfer_scb' && slipFile) {
        const uploaded = await uploadRoomSlipPhoto({
          roomNo: room.room_no,
          billingMonth: String(payDate).slice(0, 7),
          file: slipFile
        });
        slipUrl = uploaded.url;
      }

      const detailParts = [
        `เงินประกัน ${numDeposit.toLocaleString()} บ.`,
        `ค่าเช่าล่วงหน้า ${numAdvance.toLocaleString()} บ.`
      ];
      if (numDeduct > 0) detailParts.push(`หักมัดจำจอง ${numDeduct.toLocaleString()} บ.`);
      if (note.trim()) detailParts.push(note.trim());

      const res = await recordRoomPayment({
        invoice_id: null,
        contract_id: contract.id,
        room_id: room.id,
        amount: netPayable,
        payment_method: payMethod,
        payment_date: `${payDate}T12:00:00`,
        payment_type: 'move_in_deposit',
        slip_url: slipUrl,
        note: detailParts.join(' · '),
        recorded_by: adminUser?.name || adminUser?.email || 'Admin'
      });

      setSavedPayment(res.payment);
      showToast(`บันทึกใบเสร็จเงินแรกเข้าห้อง ${room.room_no} เรียบร้อยแล้ว`, 'สำเร็จ');
    } catch (err) {
      setError(err?.message || 'บันทึกรับเงินแรกเข้าไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const handlePrint80mm = async () => {
    if (!receiptRef.current) return;
    const w = window.open('', '_blank', 'width=400,height=700');
    if (!w) return;
    try {
      const dataUrl = await toPng(receiptRef.current, { pixelRatio: 2, backgroundColor: '#ffffff' });
      w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>ใบเสร็จเงินแรกเข้า</title>
        <style>@page{size:80mm auto;margin:3mm;}body{margin:0;padding:0;background:#fff;display:flex;justify-content:center;}
        img{width:74mm;max-width:100%;height:auto;display:block;}</style></head><body>
        <img src="${dataUrl}" onload="window.print()" /></body></html>`);
      w.document.close();
    } catch (err) {
      w.close();
      showToast('ไม่สามารถพิมพ์ใบเสร็จได้', 'ข้อผิดพลาด', true);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-purple-200 overflow-hidden flex flex-col max-h-[92dvh] text-gray-900 text-xs">
        <div className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950 px-4 py-3.5 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-black text-sm">ใบเสร็จรับเงินแรกเข้า (ประกัน + ล่วงหน้า)</h3>
            <p className="text-[11px] text-purple-200">ห้อง {room.room_no} · {contract.tenant_name}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {savedPayment ? (
            <>
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>บันทึกการรับเงินแรกเข้าลงระบบบัญชีห้องเช่าแล้ว</span>
              </div>

              {/* 80mm Receipt Card */}
              <div ref={receiptRef} className="border border-gray-200 rounded-xl p-4 bg-white space-y-2.5">
                <div className="text-center space-y-0.5">
                  <img src="/logo.png" alt="โลโก้" className="w-12 h-12 mx-auto object-contain" />
                  <div className="font-black text-sm">ตลาดนัดลาดสวายวินเทจ</div>
                  <div className="text-[10px] text-gray-500">52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
                  <div className="text-[10px] text-gray-500">โทร. 092-869-7774</div>
                  <div className="font-black text-xs pt-1 text-purple-950">ใบเสร็จรับเงินประกันและค่าเช่าแรกเข้า</div>
                </div>

                <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-[11px]">
                  <div className="flex justify-between"><span className="text-gray-500">เลขที่สัญญา:</span><span className="font-mono font-bold">{contract.contract_no || '-'}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">วันที่รับเงิน:</span><span className="font-bold">{formatThaiDate(savedPayment.payment_date || payDate)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">ห้องเช่า:</span><span className="font-bold">{room.room_no}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">ผู้เช่า:</span><span className="font-bold">{contract.tenant_name}</span></div>
                </div>

                <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span>เงินประกันความเสียหาย</span>
                    <span className="font-bold">{Number(contract.deposit_amount || numDeposit).toLocaleString()}.00</span>
                  </div>
                  <div className="flex justify-between">
                    <span>ค่าเช่าล่วงหน้าแรกเข้า</span>
                    <span className="font-bold">{Number(contract.advance_rent || numAdvance).toLocaleString()}.00</span>
                  </div>
                  {numDeduct > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>หัก เงินมัดจำจองห้องที่ชำระไว้</span>
                      <span className="font-bold">-{numDeduct.toLocaleString()}.00</span>
                    </div>
                  )}
                </div>

                <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 text-xs">
                  <div className="flex justify-between font-black text-purple-950">
                    <span>ยอดรับชำระสุทธิ:</span>
                    <span>{Number(savedPayment.amount || netPayable).toLocaleString()}.00 บาท</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-gray-600">
                    <span>ช่องทางรับชำระ:</span>
                    <span className="font-bold">{savedPayment.payment_method === 'cash' ? 'เงินสด' : 'โอนจ่าย SCB'}</span>
                  </div>
                  {savedPayment.note && (
                    <div className="text-[10px] text-gray-500 pt-1">หมายเหตุ: {savedPayment.note}</div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    if (!receiptRef.current) return;
                    try {
                      const summaryText = `ใบเสร็จรับเงินแรกเข้า ห้อง ${room.room_no} ผู้เช่า ${contract.tenant_name} ยอดสุทธิ ${Number(savedPayment.amount || netPayable).toLocaleString()} บาท`;
                      const res = await copyReceiptImage(receiptRef.current, { summaryText, category: 'room' });
                      showToast(res.message, 'สำเร็จ');
                    } catch (err) {
                      showToast(err?.message || 'คัดลอกไม่สำเร็จ', 'ข้อผิดพลาด', true);
                    }
                  }}
                  className="min-h-[44px] px-2 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> คัดลอก
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!receiptRef.current) return;
                    try {
                      const res = await shareReceiptImage(receiptRef.current, `movein-${room.room_no}.png`, {
                        title: `ใบเสร็จรับเงินแรกเข้า ห้อง ${room.room_no}`
                      });
                      if (res?.type !== 'cancelled' && res?.message) showToast(res.message, 'สำเร็จ');
                    } catch (err) {
                      showToast(err?.message || 'แชร์ไม่สำเร็จ', 'ข้อผิดพลาด', true);
                    }
                  }}
                  className="min-h-[44px] px-2 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" /> แชร์
                </button>
                <button
                  type="button"
                  onClick={handlePrint80mm}
                  className="min-h-[44px] px-2 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label className="block font-bold text-gray-700 mb-1">วันที่รับเงิน</label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full px-3 py-2 text-base border border-gray-300 rounded-xl font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">เงินประกันความเสียหาย</label>
                  <input
                    type="number"
                    min="0"
                    onFocus={(e) => e.target.select()}
                    value={depositAmt}
                    onChange={(e) => setDepositAmt(e.target.value)}
                    className="w-full px-3 py-2 text-base border border-purple-300 rounded-xl font-bold text-purple-950"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">ค่าเช่าล่วงหน้า</label>
                  <input
                    type="number"
                    min="0"
                    onFocus={(e) => e.target.select()}
                    value={advanceAmt}
                    onChange={(e) => setAdvanceAmt(e.target.value)}
                    className="w-full px-3 py-2 text-base border border-purple-300 rounded-xl font-bold text-purple-950"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-emerald-800 mb-1">หักเงินมัดจำจองห้องเดิม (ถ้ามี)</label>
                <input
                  type="number"
                  min="0"
                  onFocus={(e) => e.target.select()}
                  value={bookingDeduction}
                  onChange={(e) => setBookingDeduction(e.target.value)}
                  className="w-full px-3 py-2 text-base border border-emerald-300 rounded-xl font-bold text-emerald-900"
                />
              </div>

              <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-between">
                <span className="font-extrabold text-purple-900">ยอดรับชำระสุทธิวันทำสัญญา</span>
                <span className="text-lg font-black text-purple-950 font-mono">{netPayable.toLocaleString()} บาท</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className={`min-h-[44px] flex items-center justify-center gap-1.5 p-2 rounded-xl border-2 font-bold cursor-pointer ${payMethod === 'cash' ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-gray-200'}`}>
                  <input type="radio" name="moveInMethod" value="cash" checked={payMethod === 'cash'} onChange={() => setPayMethod('cash')} className="hidden" />
                  <Banknote className="w-4 h-4" /><span>เงินสด</span>
                </label>
                <label className={`min-h-[44px] flex items-center justify-center gap-1.5 p-2 rounded-xl border-2 font-bold cursor-pointer ${payMethod === 'transfer_scb' ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-gray-200'}`}>
                  <input type="radio" name="moveInMethod" value="transfer_scb" checked={payMethod === 'transfer_scb'} onChange={() => setPayMethod('transfer_scb')} className="hidden" />
                  <CreditCard className="w-4 h-4" /><span>โอนจ่าย SCB</span>
                </label>
              </div>

              {payMethod === 'transfer_scb' && (
                <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 space-y-2">
                  <div className="font-bold text-blue-900 flex justify-between">
                    <span>แนบสลิปโอนเงินแรกเข้า</span>
                    {scanning && <span className="text-[10px] text-blue-600 flex items-center gap-1 animate-pulse"><Sparkles className="w-3 h-3" /> กำลังตรวจสอบ...</span>}
                  </div>
                  <label className="min-h-[44px] flex flex-col items-center justify-center p-2.5 border-2 border-dashed border-blue-300 rounded-xl bg-white cursor-pointer">
                    <Upload className="w-4 h-4 text-blue-500 mb-1" />
                    <span className="font-bold text-blue-700">{slipFile ? slipFile.name : 'แตะเพื่ออัปโหลดรูปสลิป'}</span>
                    <input type="file" accept="image/*" onChange={handleSlipChange} className="hidden" />
                  </label>
                  {slipPreview && <img src={slipPreview} alt="พรีวิวสลิป" className="max-h-28 mx-auto rounded-lg border" />}
                </div>
              )}

              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="หมายเหตุเพิ่มเติม (ถ้ามี)..."
                className="w-full px-3 py-2 text-base border border-gray-300 rounded-xl"
              />

              {error && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button type="button" onClick={onClose} className="min-h-[44px] py-2 bg-gray-100 hover:bg-gray-200 rounded-xl font-bold cursor-pointer">ปิด</button>
                <button type="submit" disabled={saving || scanning} className="min-h-[44px] py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black cursor-pointer disabled:opacity-50">
                  {saving ? 'กำลังบันทึก...' : 'บันทึกรับเงินและออกใบเสร็จ'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
