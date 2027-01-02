'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  X, LogOut, Droplet, Zap, Printer, CheckCircle2, AlertCircle, Banknote, CreditCard
} from 'lucide-react';
import { useRoom } from '@/context/RoomContext';
import { DEFAULT_ROOM_WATER_RATE, DEFAULT_ROOM_ELEC_RATE } from '@/config/roomRatesConfig';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { getBangkokTodayIso } from '@/services/room/roomContractExpiryService';
import { printRoomMoveOutSettlementA4 } from '@/services/room/roomMoveOutPrintService';
import RoomMeterPhotoInput from './RoomMeterPhotoInput';

export default function RoomMoveOutModal({ isOpen, onClose, room, contract, onCompleted }) {
  const { meterReadings, invoices, completeMoveOutSettlement, showConfirm, showToast } = useRoom();
  const { adminUser } = useAuthAdmin();

  const [moveOutDate, setMoveOutDate] = useState(getBangkokTodayIso);
  const [finalWater, setFinalWater] = useState('0');
  const [finalElec, setFinalElec] = useState('0');
  const [waterPhotoUrl, setWaterPhotoUrl] = useState(null);
  const [elecPhotoUrl, setElecPhotoUrl] = useState(null);
  const [unpaidRent, setUnpaidRent] = useState('0');
  const [damageFee, setDamageFee] = useState('0');
  const [cleaningFee, setCleaningFee] = useState('0');
  const [otherDeduction, setOtherDeduction] = useState('0');
  const [refundMethod, setRefundMethod] = useState('transfer_scb');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedSettlement, setSavedSettlement] = useState(null);

  const latestReading = useMemo(() => {
    if (!room?.id) return null;
    return (meterReadings || [])
      .filter((r) => r.room_id === room.id)
      .sort((a, b) => String(b.billing_month || '').localeCompare(String(a.billing_month || '')))[0] || null;
  }, [meterReadings, room?.id]);

  const prevWater = Number(latestReading?.curr_water ?? contract?.init_water_meter ?? 0);
  const prevElec = Number(latestReading?.curr_elec ?? contract?.init_elec_meter ?? 0);
  const waterRate = Number(contract?.water_rate ?? room?.water_rate ?? DEFAULT_ROOM_WATER_RATE);
  const elecRate = Number(contract?.elec_rate ?? room?.elec_rate ?? DEFAULT_ROOM_ELEC_RATE);
  const contractDepositHeld = Number(contract?.advance_rent ?? 0);
  const damageDepositHeld = Number(contract?.deposit_amount ?? 0);
  const depositHeld = contractDepositHeld + damageDepositHeld;

  const roomUnpaidBalance = useMemo(() => {
    if (!room?.id) return 0;
    return (invoices || [])
      .filter((inv) => inv.room_id === room.id && inv.payment_status !== 'paid')
      .reduce((sum, inv) => sum + Math.max(0, Number(inv.total_amount || 0) - Number(inv.paid_amount || 0)), 0);
  }, [invoices, room?.id]);

  useEffect(() => {
    if (!isOpen || !room || !contract) return;
    setMoveOutDate(getBangkokTodayIso());
    setFinalWater(String(prevWater));
    setFinalElec(String(prevElec));
    setWaterPhotoUrl(null);
    setElecPhotoUrl(null);
    setUnpaidRent(String(roomUnpaidBalance));
    setDamageFee('0');
    setCleaningFee('0');
    setOtherDeduction('0');
    setRefundMethod('transfer_scb');
    setNote('');
    setError('');
    setSavedSettlement(null);
  }, [isOpen, room, contract, prevWater, prevElec, roomUnpaidBalance]);

  if (!isOpen || !room || !contract) return null;

  const numFinalWater = parseFloat(finalWater);
  const numFinalElec = parseFloat(finalElec);
  const usedWater = Math.max(0, (Number.isNaN(numFinalWater) ? prevWater : numFinalWater) - prevWater);
  const usedElec = Math.max(0, (Number.isNaN(numFinalElec) ? prevElec : numFinalElec) - prevElec);
  const waterCost = Math.round(usedWater * waterRate * 100) / 100;
  const elecCost = Math.round(usedElec * elecRate * 100) / 100;

  const numUnpaid = Math.max(0, parseFloat(unpaidRent) || 0);
  const numDamage = Math.max(0, parseFloat(damageFee) || 0);
  const numCleaning = Math.max(0, parseFloat(cleaningFee) || 0);
  const numOther = Math.max(0, parseFloat(otherDeduction) || 0);

  const totalDeductions = Math.round((waterCost + elecCost + numUnpaid + numDamage + numCleaning + numOther) * 100) / 100;
  const netRefund = Math.round((depositHeld - totalDeductions) * 100) / 100;
  const isRefund = netRefund >= 0;

  const handleConfirmMoveOut = async (e) => {
    e.preventDefault();
    const ok = await showConfirm({
      title: 'ยืนยันการแจ้งย้ายออกและสิ้นสุดสัญญา',
      message: `ยืนยันย้ายออกห้อง ${room.room_no} (${contract.tenant_name})? ${
        isRefund
          ? `ยอดคืนเงินประกันสุทธิ ${netRefund.toLocaleString()} บาท`
          : `ยอดที่ผู้เช่าต้องชำระเพิ่ม ${Math.abs(netRefund).toLocaleString()} บาท`
      } และห้องจะถูกเปลี่ยนเป็นสถานะ "ว่าง"`,
      confirmText: 'ยืนยันย้ายออก',
      isDanger: true
    });
    if (!ok) return;

    setSaving(true);
    setError('');
    try {
      const res = await completeMoveOutSettlement({
        contract_id: contract.id,
        room_id: room.id,
        room_no: room.room_no,
        tenant_name: contract.tenant_name,
        move_out_date: moveOutDate,
        prev_water: prevWater,
        final_water: Number.isNaN(numFinalWater) ? prevWater : numFinalWater,
        water_amount: waterCost,
        prev_elec: prevElec,
        final_elec: Number.isNaN(numFinalElec) ? prevElec : numFinalElec,
        elec_amount: elecCost,
        unpaid_rent_amount: numUnpaid,
        damage_fee: numDamage,
        cleaning_fee: numCleaning,
        other_deduction: numOther,
        deposit_held: depositHeld,
        total_deductions: totalDeductions,
        net_refund_amount: netRefund,
        refund_method: refundMethod,
        water_photo_url: waterPhotoUrl,
        elec_photo_url: elecPhotoUrl,
        note: note.trim(),
        processed_by: adminUser?.name || adminUser?.email || 'Admin'
      });
      setSavedSettlement(res.settlement);
      showToast(`บันทึกการย้ายออกและสรุปเงินประกันห้อง ${room.room_no} เรียบร้อยแล้ว`, 'สำเร็จ');
      onCompleted?.(res.settlement);
    } catch (err) {
      setError(err?.message || 'บันทึกการย้ายออกไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 backdrop-blur-xs p-2 sm:p-4">
      <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-red-200 overflow-hidden flex flex-col max-h-[92dvh] text-gray-900 text-xs">
        <div className="bg-gradient-to-r from-red-800 via-rose-800 to-purple-950 px-4 py-3.5 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <LogOut className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-black text-sm sm:text-base">แจ้งย้ายออก & สรุปคืนเงินประกัน · ห้อง {room.room_no}</h3>
              <p className="text-[11px] text-rose-100">ผู้เช่า: {contract.tenant_name} · เงินประกัน {depositHeld.toLocaleString()} บาท</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {savedSettlement ? (
            <div className="space-y-4 py-4 text-center">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <div>
                <h4 className="font-black text-base text-gray-900">บันทึกการย้ายออกเรียบร้อยแล้ว</h4>
                <p className="text-xs text-gray-600 mt-1">
                  ห้อง {room.room_no} ถูกเปลี่ยนเป็นสถานะว่างแล้ว และบันทึกยอดสรุปเงินประกันลงระบบเรียบร้อย
                </p>
              </div>
              <div className={`p-4 rounded-xl border-2 ${isRefund ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-red-50 border-red-300 text-red-900'}`}>
                <div className="font-bold">{isRefund ? 'ยอดคืนเงินประกันสุทธิให้ผู้เช่า' : 'ยอดส่วนต่างที่ต้องเก็บเพิ่มจากผู้เช่า'}</div>
                <div className="text-2xl font-black font-mono mt-1">{Math.abs(netRefund).toLocaleString()} บาท</div>
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => printRoomMoveOutSettlementA4(savedSettlement, contract)}
                  className="min-h-[44px] py-2.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>พิมพ์ใบคืนเงินประกัน A4</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl font-bold cursor-pointer"
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleConfirmMoveOut} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">วันที่ย้ายออก / คืนห้อง</label>
                  <input type="date" required value={moveOutDate} onChange={(e) => setMoveOutDate(e.target.value)} className="w-full px-3 py-2 text-base border border-gray-300 rounded-xl font-bold" />
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col justify-center">
                  <span className="text-[10px] font-bold text-emerald-700">
                    รวมเงินประกันที่วางไว้ (สัญญา {contractDepositHeld.toLocaleString()} + ความเสียหาย {damageDepositHeld.toLocaleString()})
                  </span>
                  <span className="text-lg font-black text-emerald-900 font-mono">{depositHeld.toLocaleString()} บาท</span>
                </div>
              </div>

              {/* Final Meters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-2">
                  <div className="flex justify-between font-extrabold text-blue-900">
                    <span className="flex items-center gap-1"><Droplet className="w-3.5 h-3.5 text-blue-600" /> น้ำประปาวันออก</span>
                    <span>{waterCost.toLocaleString()} บ.</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-gray-500 font-bold">เลขเดิม</span>
                      <input type="text" readOnly value={prevWater.toLocaleString()} className="w-full px-2 py-1.5 bg-gray-100 border border-gray-200 rounded-lg font-bold text-gray-600" />
                    </div>
                    <div>
                      <span className="text-[10px] text-blue-900 font-bold">เลขวันออก</span>
                      <input type="number" step="0.1" onFocus={(e) => e.target.select()} value={finalWater} onChange={(e) => setFinalWater(e.target.value)} className="w-full px-2 py-1.5 text-base bg-white border border-blue-300 rounded-lg font-black text-blue-950" />
                    </div>
                  </div>
                  <RoomMeterPhotoInput
                    label="รูปมิเตอร์น้ำวันย้ายออก"
                    meterType="water"
                    roomNo={room.room_no}
                    billingMonth={`moveout-${String(moveOutDate).slice(0, 7)}`}
                    photoUrl={waterPhotoUrl}
                    onChange={setWaterPhotoUrl}
                    onError={(msg) => setError(msg)}
                    compact
                  />
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-2">
                  <div className="flex justify-between font-extrabold text-amber-900">
                    <span className="flex items-center gap-1"><Zap className="w-3.5 h-3.5 text-amber-600" /> ไฟฟ้าวันออก</span>
                    <span>{elecCost.toLocaleString()} บ.</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-gray-500 font-bold">เลขเดิม</span>
                      <input type="text" readOnly value={prevElec.toLocaleString()} className="w-full px-2 py-1.5 bg-gray-100 border border-gray-200 rounded-lg font-bold text-gray-600" />
                    </div>
                    <div>
                      <span className="text-[10px] text-amber-900 font-bold">เลขวันออก</span>
                      <input type="number" step="0.1" onFocus={(e) => e.target.select()} value={finalElec} onChange={(e) => setFinalElec(e.target.value)} className="w-full px-2 py-1.5 text-base bg-white border border-amber-300 rounded-lg font-black text-amber-950" />
                    </div>
                  </div>
                  <RoomMeterPhotoInput
                    label="รูปมิเตอร์ไฟวันย้ายออก"
                    meterType="elec"
                    roomNo={room.room_no}
                    billingMonth={`moveout-${String(moveOutDate).slice(0, 7)}`}
                    photoUrl={elecPhotoUrl}
                    onChange={setElecPhotoUrl}
                    onError={(msg) => setError(msg)}
                    compact
                  />
                </div>
              </div>

              {/* Deductions */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">บิลค้างชำระ</label>
                  <input type="number" min="0" onFocus={(e) => e.target.select()} value={unpaidRent} onChange={(e) => setUnpaidRent(e.target.value)} className="w-full px-2.5 py-2 text-base border border-gray-300 rounded-xl font-bold" />
                </div>
                <div>
                  <label className="block font-bold text-red-700 mb-1">ค่าซ่อมแซม</label>
                  <input type="number" min="0" onFocus={(e) => e.target.select()} value={damageFee} onChange={(e) => setDamageFee(e.target.value)} className="w-full px-2.5 py-2 text-base border border-red-200 rounded-xl font-bold text-red-800" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">ค่าทำความสะอาด</label>
                  <input type="number" min="0" onFocus={(e) => e.target.select()} value={cleaningFee} onChange={(e) => setCleaningFee(e.target.value)} className="w-full px-2.5 py-2 text-base border border-gray-300 rounded-xl font-bold" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">หักอื่นๆ</label>
                  <input type="number" min="0" onFocus={(e) => e.target.select()} value={otherDeduction} onChange={(e) => setOtherDeduction(e.target.value)} className="w-full px-2.5 py-2 text-base border border-gray-300 rounded-xl font-bold" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className={`min-h-[44px] flex items-center justify-center gap-1.5 p-2 rounded-xl border-2 font-bold cursor-pointer ${refundMethod === 'cash' ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-gray-200'}`}>
                  <input type="radio" name="refundMethod" value="cash" checked={refundMethod === 'cash'} onChange={() => setRefundMethod('cash')} className="hidden" />
                  <Banknote className="w-4 h-4" /><span>คืน/รับเป็นเงินสด</span>
                </label>
                <label className={`min-h-[44px] flex items-center justify-center gap-1.5 p-2 rounded-xl border-2 font-bold cursor-pointer ${refundMethod === 'transfer_scb' ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-gray-200'}`}>
                  <input type="radio" name="refundMethod" value="transfer_scb" checked={refundMethod === 'transfer_scb'} onChange={() => setRefundMethod('transfer_scb')} className="hidden" />
                  <CreditCard className="w-4 h-4" /><span>โอนผ่าน SCB</span>
                </label>
              </div>

              <textarea
                rows="2"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="บันทึกสภาพห้อง กุญแจ หรือรายละเอียดค่าเสียหาย..."
                className="w-full px-3 py-2 text-base border border-gray-300 rounded-xl"
              />

              {/* Live Settlement Summary */}
              <div className={`p-3.5 rounded-xl border-2 space-y-1 ${isRefund ? 'bg-emerald-50 border-emerald-300' : 'bg-red-50 border-red-300'}`}>
                <div className="flex justify-between text-gray-700 font-bold">
                  <span>รวมรายการหักทั้งหมด (น้ำ-ไฟ + ค้างชำระ + ค่าเสียหาย):</span>
                  <span className="text-red-700 font-mono">-{totalDeductions.toLocaleString()} บาท</span>
                </div>
                <div className={`flex justify-between items-center text-sm font-black pt-1 border-t ${isRefund ? 'border-emerald-200 text-emerald-900' : 'border-red-200 text-red-900'}`}>
                  <span>{isRefund ? 'ยอดคืนเงินประกันสุทธิให้ผู้เช่า' : 'ผู้เช่าต้องชำระส่วนต่างเพิ่ม'}</span>
                  <span className="text-lg font-mono">{Math.abs(netRefund).toLocaleString()} บาท</span>
                </div>
              </div>

              {error && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button type="button" onClick={onClose} className="min-h-[44px] py-2 bg-gray-100 rounded-xl font-bold cursor-pointer">ยกเลิก</button>
                <button type="submit" disabled={saving} className="min-h-[44px] py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-black cursor-pointer disabled:opacity-50">
                  {saving ? 'กำลังบันทึก...' : 'ยืนยันย้ายออกและคืนเงินประกัน'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
