'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Banknote, CreditCard, Upload, Printer, Copy, Share2, CheckCircle2, AlertCircle, Sparkles } from 'lucide-react';
import { useRoom } from '@/context/RoomContext';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { copyReceiptImage, shareReceiptImage } from '@/utils/receiptImageHelper';
import { scanRoomSlipFile, uploadRoomSlipPhoto } from '@/services/room/roomSlipService';
import { formatThaiDate, getBangkokTodayIso } from '@/services/room/roomContractExpiryService';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtMoney(n) {
  return Number(n || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function parseAmountFromNote(note, label) {
  if (!note) return null;
  const re = new RegExp(`${label}\\s+([0-9,]+(?:\\.[0-9]+)?)`);
  const m = String(note).match(re);
  if (!m) return null;
  const val = parseFloat(m[1].replace(/,/g, ''));
  return Number.isNaN(val) ? null : val;
}

export default function RoomMoveInReceiptModal({ isOpen, onClose, room, contract }) {
  const { roomPayments, reservations, recordRoomPayment, updateContractDeposits, showToast } = useRoom();
  const { adminUser } = useAuthAdmin();
  const receiptRef = useRef(null);

  const [payDate, setPayDate] = useState(getBangkokTodayIso);
  const [contractDepositAmt, setContractDepositAmt] = useState('0');
  const [damageDepositAmt, setDamageDepositAmt] = useState('0');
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
    const rawDamageDep = Number(contract.deposit_amount || 0);
    const rawContractDep = Number(contract.advance_rent || 0);
    const fallbackUnit = rawDamageDep || Number(contract.rent_amount || room?.rent_price || 0);
    const defaultDamageDep = rawDamageDep > 0 ? rawDamageDep : fallbackUnit;
    const defaultContractDep = rawContractDep > 0 ? rawContractDep : fallbackUnit;
    setPayDate(getBangkokTodayIso());
    setContractDepositAmt(String(defaultContractDep));
    setDamageDepositAmt(String(defaultDamageDep));
    setBookingDeduction(String(linkedBookingDeposit));
    setPayMethod('');
    setSlipFile(null);
    setSlipPreview('');
    setNote('');
    setError('');
    setSavedPayment(existingMoveInPayment || null);
  }, [isOpen, contract, room?.rent_price, existingMoveInPayment, linkedBookingDeposit]);

  if (!isOpen || !room || !contract) return null;

  const numContractDep = Math.max(0, parseFloat(contractDepositAmt) || 0);
  const numDamageDep = Math.max(0, parseFloat(damageDepositAmt) || 0);
  const numDeduct = Math.max(0, parseFloat(bookingDeduction) || 0);
  const totalDeposit = numContractDep + numDamageDep;
  const netPayable = Math.max(0, totalDeposit - numDeduct);

  // Resolve exact breakdown for already-saved receipts (handles legacy contracts where advance_rent was 0 in DB)
  const noteContractDep = parseAmountFromNote(savedPayment?.note, 'เงินประกันสัญญา');
  const noteDamageDep = parseAmountFromNote(savedPayment?.note, 'เงินประกันความเสียหาย');
  const noteBookingDed = parseAmountFromNote(savedPayment?.note, 'หักมัดจำจอง');
  const displayNetAmount = Number(savedPayment?.amount ?? netPayable);
  const displayDeduct = savedPayment ? (noteBookingDed ?? 0) : numDeduct;

  let displayDamageDep = savedPayment
    ? (noteDamageDep ?? (Number(contract.deposit_amount || 0) || numDamageDep))
    : numDamageDep;
  let displayContractDep = savedPayment
    ? (noteContractDep ?? Number(contract.advance_rent || 0))
    : numContractDep;

  if (savedPayment && displayContractDep === 0 && displayNetAmount + displayDeduct > displayDamageDep) {
    displayContractDep = Math.max(0, displayNetAmount + displayDeduct - displayDamageDep);
  }

  const displayDateStr = formatThaiDate(savedPayment?.payment_date || payDate);
  const displayMethodStr = (savedPayment?.payment_method || payMethod) === 'cash' ? 'เงินสด' : 'โอนจ่าย SCB';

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
      setError('ยอดรับเงินประกันต้องมากกว่า 0 บาท');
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
        `เงินประกันสัญญา ${numContractDep.toLocaleString()} บ.`,
        `เงินประกันความเสียหาย ${numDamageDep.toLocaleString()} บ.`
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

      // Keep contract advance_rent & deposit_amount synced in DB so reports & move-out match 100%
      if (
        Number(contract.advance_rent || 0) !== numContractDep ||
        Number(contract.deposit_amount || 0) !== numDamageDep
      ) {
        await updateContractDeposits?.(contract.id, {
          advance_rent: numContractDep,
          deposit_amount: numDamageDep
        });
      }

      setSavedPayment(res.payment);
      showToast(`บันทึกใบเสร็จรับเงินประกันห้อง ${room.room_no} เรียบร้อยแล้ว`, 'สำเร็จ');
    } catch (err) {
      setError(err?.message || 'บันทึกรับเงินประกันไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  // Crisp pure-black (#000000) native HTML with absolute logo URL for 80mm thermal receipt printers
  const handlePrint80mm = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const logoUrl = `${origin}/logo.png`;
    const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>ใบเสร็จรับเงินประกัน - ห้อง ${escapeHtml(room.room_no)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page { size: 80mm auto; margin: 2mm; }
    * { box-sizing: border-box; color: #000 !important; }
    body {
      font-family: 'Sarabun', sans-serif;
      width: 74mm;
      margin: 0 auto;
      padding: 2mm 0;
      font-size: 13px;
      font-weight: 700;
      line-height: 1.45;
      color: #000;
      background: #fff;
    }
    .center { text-align: center; }
    .bold { font-weight: 800; }
    .logo {
      width: 18mm;
      height: 18mm;
      object-fit: contain;
      display: block;
      margin: 0 auto 4px;
      filter: grayscale(100%) contrast(1.4);
    }
    .divider { border-top: 1.5px dashed #000; margin: 7px 0; }
    .solid-divider { border-top: 2px solid #000; margin: 7px 0; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 2.5px 0; vertical-align: top; }
    .right { text-align: right; white-space: nowrap; }
    .badge {
      display: inline-block;
      padding: 3px 10px;
      border: 2px solid #000;
      border-radius: 4px;
      font-weight: 800;
      font-size: 14px;
      margin: 5px 0 2px;
    }
    .total-row { font-size: 16px; font-weight: 800; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="center">
    <img id="rcpt-logo" src="${escapeHtml(logoUrl)}" alt="โลโก้" class="logo" />
    <div class="bold" style="font-size:17px;">ตลาดนัดลาดสวายวินเทจ</div>
    <div style="font-size:11.5px;">52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
    <div style="font-size:11.5px;">โทร. 092-869-7774</div>
    <div class="badge">ใบเสร็จรับเงินประกันห้องเช่า</div>
  </div>
  <div class="divider"></div>
  <table style="font-size:12.5px;">
    <tr><td>เลขที่สัญญา:</td><td class="right bold">${escapeHtml(contract.contract_no || '-')}</td></tr>
    <tr><td>วันที่รับเงิน:</td><td class="right bold">${escapeHtml(displayDateStr)}</td></tr>
    <tr><td>ห้องเช่า:</td><td class="right bold">${escapeHtml(room.room_no)}</td></tr>
    <tr><td>ผู้เช่า:</td><td class="right bold">${escapeHtml(contract.tenant_name)}</td></tr>
  </table>
  <div class="divider"></div>
  <table style="font-size:13px;">
    <tr>
      <td>1. เงินประกันสัญญา</td>
      <td class="right bold">${fmtMoney(displayContractDep)}</td>
    </tr>
    <tr>
      <td>2. เงินประกันความเสียหาย</td>
      <td class="right bold">${fmtMoney(displayDamageDep)}</td>
    </tr>
    ${displayDeduct > 0 ? `<tr><td>หัก เงินมัดจำจองห้องเดิม</td><td class="right bold">-${fmtMoney(displayDeduct)}</td></tr>` : ''}
  </table>
  <div class="solid-divider"></div>
  <table>
    <tr class="total-row">
      <td>ยอดรับชำระสุทธิ</td>
      <td class="right">${fmtMoney(displayNetAmount)} บ.</td>
    </tr>
  </table>
  <div class="divider"></div>
  <table style="font-size:12.5px;">
    <tr><td>ช่องทางรับชำระ:</td><td class="right bold">${escapeHtml(displayMethodStr)}</td></tr>
    ${savedPayment?.recorded_by ? `<tr><td>ผู้รับเงิน:</td><td class="right bold">${escapeHtml(savedPayment.recorded_by)}</td></tr>` : ''}
  </table>
  ${savedPayment?.note ? `<div style="font-size:11.5px; margin-top:4px;">หมายเหตุ: ${escapeHtml(savedPayment.note)}</div>` : ''}
  <div class="divider"></div>
  <div class="center" style="font-size:11.5px;">
    <div class="bold">* เฉพาะเงินประกันตามสัญญา (ไม่รวมค่าเช่ารายเดือน)</div>
    <div>กรุณาเก็บใบเสร็จไว้เป็นหลักฐานวันคืนเงินประกัน</div>
  </div>
  <script>
    (function () {
      var printed = false;
      function doPrint() {
        if (printed) return;
        printed = true;
        window.focus();
        window.print();
      }
      var img = document.getElementById('rcpt-logo');
      if (img && !img.complete) {
        img.onload = function () { setTimeout(doPrint, 200); };
        img.onerror = function () { setTimeout(doPrint, 200); };
        setTimeout(doPrint, 1800);
      } else {
        setTimeout(doPrint, 300);
      }
    })();
  </script>
</body>
</html>`;

    const w = window.open('', '_blank', 'width=390,height=680');
    if (!w) {
      showToast('กรุณาอนุญาตป๊อปอัพเพื่อพิมพ์ใบเสร็จ 80mm', 'แจ้งเตือน', true);
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-purple-200 overflow-hidden flex flex-col max-h-[92dvh] text-gray-900 text-xs">
        <div className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950 px-4 py-3.5 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-black text-sm">ใบเสร็จรับเงินประกันห้องเช่า</h3>
            <p className="text-[11px] text-purple-200">ห้อง {room.room_no} · {contract.tenant_name}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {savedPayment ? (
            <>
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>บันทึกใบเสร็จรับเงินประกันลงระบบบัญชีห้องเช่าแล้ว</span>
              </div>

              {/* High-Contrast Black 80mm Receipt Preview (for LINE PNG copy & preview) */}
              <div ref={receiptRef} className="border-2 border-black rounded-xl p-4 bg-white text-black space-y-2.5">
                <div className="text-center space-y-0.5">
                  <img src="/logo.png" alt="โลโก้" className="w-12 h-12 mx-auto object-contain" />
                  <div className="font-black text-base text-black">ตลาดนัดลาดสวายวินเทจ</div>
                  <div className="text-[11px] font-bold text-black">52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
                  <div className="text-[11px] font-bold text-black">โทร. 092-869-7774</div>
                  <div className="inline-block mt-1 px-3 py-0.5 border-2 border-black rounded font-black text-xs text-black">
                    ใบเสร็จรับเงินประกันห้องเช่า
                  </div>
                </div>

                <div className="border-t-2 border-dashed border-black pt-2 space-y-1 text-xs font-bold text-black">
                  <div className="flex justify-between"><span>เลขที่สัญญา:</span><span className="font-mono font-black">{contract.contract_no || '-'}</span></div>
                  <div className="flex justify-between"><span>วันที่รับเงิน:</span><span className="font-black">{displayDateStr}</span></div>
                  <div className="flex justify-between"><span>ห้องเช่า:</span><span className="font-black">{room.room_no}</span></div>
                  <div className="flex justify-between"><span>ผู้เช่า:</span><span className="font-black">{contract.tenant_name}</span></div>
                </div>

                <div className="border-t-2 border-dashed border-black pt-2 space-y-1.5 text-xs font-bold text-black">
                  <div className="flex justify-between">
                    <span>1. เงินประกันสัญญา</span>
                    <span className="font-mono font-black">{fmtMoney(displayContractDep)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>2. เงินประกันความเสียหาย</span>
                    <span className="font-mono font-black">{fmtMoney(displayDamageDep)}</span>
                  </div>
                  {displayDeduct > 0 && (
                    <div className="flex justify-between">
                      <span>หัก เงินมัดจำจองห้องเดิม</span>
                      <span className="font-mono font-black">-{fmtMoney(displayDeduct)}</span>
                    </div>
                  )}
                </div>

                <div className="border-t-2 border-black pt-2 space-y-1 text-black">
                  <div className="flex justify-between font-black text-sm">
                    <span>ยอดรับชำระสุทธิ:</span>
                    <span className="font-mono">{fmtMoney(displayNetAmount)} บาท</span>
                  </div>
                  <div className="flex justify-between text-xs font-bold">
                    <span>ช่องทางรับชำระ:</span>
                    <span className="font-black">{displayMethodStr}</span>
                  </div>
                  {savedPayment.note && (
                    <div className="text-[11px] font-bold pt-1">หมายเหตุ: {savedPayment.note}</div>
                  )}
                </div>

                <div className="border-t-2 border-dashed border-black pt-2 text-center text-[11px] font-bold text-black">
                  <div>* เฉพาะเงินประกันตามสัญญา (ไม่รวมค่าเช่ารายเดือน)</div>
                  <div>กรุณาเก็บใบเสร็จไว้เป็นหลักฐานวันคืนเงินประกัน</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    if (!receiptRef.current) return;
                    try {
                      const summaryText = `ใบเสร็จรับเงินประกันห้อง ${room.room_no} ผู้เช่า ${contract.tenant_name} ยอดสุทธิ ${displayNetAmount.toLocaleString()} บาท`;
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
                      const res = await shareReceiptImage(receiptRef.current, `deposit-${room.room_no}.png`, {
                        title: `ใบเสร็จรับเงินประกัน ห้อง ${room.room_no}`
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
                  <Printer className="w-3.5 h-3.5" /> พิมพ์ 80mm
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 font-bold text-[11px]">
                ใบเสร็จนี้ใช้บันทึกเฉพาะเงินประกันตามสัญญา (เงินประกันสัญญา + เงินประกันความเสียหาย) ส่วนค่าเช่ารายเดือนให้รับชำระแยกในเมนู &quot;ค่าเช่า &amp; ชำระเงิน&quot;
              </div>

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
                  <label className="block font-bold text-gray-700 mb-1">เงินประกันสัญญา (บาท)</label>
                  <input
                    type="number"
                    min="0"
                    onFocus={(e) => e.target.select()}
                    value={contractDepositAmt}
                    onChange={(e) => setContractDepositAmt(e.target.value)}
                    className="w-full px-3 py-2 text-base border border-purple-300 rounded-xl font-bold text-purple-950"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">เงินประกันความเสียหาย (บาท)</label>
                  <input
                    type="number"
                    min="0"
                    onFocus={(e) => e.target.select()}
                    value={damageDepositAmt}
                    onChange={(e) => setDamageDepositAmt(e.target.value)}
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
                <div>
                  <div className="font-extrabold text-purple-900">ยอดรับเงินประกันสุทธิ</div>
                  <div className="text-[10px] text-purple-700">
                    ประกันสัญญา {numContractDep.toLocaleString()} + ประกันความเสียหาย {numDamageDep.toLocaleString()}
                  </div>
                </div>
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
                    <span>แนบสลิปโอนเงินประกัน</span>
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
                placeholder="หมายเหตุเพิ่มเติม (เช่น โอนรวมค่าเช่าเดือนแรก)..."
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
