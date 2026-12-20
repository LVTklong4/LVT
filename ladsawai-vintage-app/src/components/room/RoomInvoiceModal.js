'use client';

import React, { useState, useRef } from 'react';
import { useRoom } from '@/context/RoomContext';
import { BANK_ACCOUNTS } from '@/config/bankConfig';
import { copyReceiptImage, shareReceiptImage } from '@/utils/receiptImageHelper';
import { extractMeterPhotos } from '@/services/room/roomMeterPhotoService';
import RoomMeterPhotoLightbox from './RoomMeterPhotoLightbox';
import {
  X,
  FileText,
  Printer,
  CreditCard,
  CheckCircle,
  Clock,
  QrCode,
  Share2,
  Building,
  Check,
  Copy,
  Loader2,
  AlertCircle,
  Camera
} from 'lucide-react';

export default function RoomInvoiceModal({ isOpen, onClose, invoice, room, contract, reading }) {
  const { markInvoicePaid, showToast, showConfirm } = useRoom();
  const invoiceCardRef = useRef(null);

  const [markingPaid, setMarkingPaid] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [photoLightboxOpen, setPhotoLightboxOpen] = useState(false);

  if (!isOpen || !invoice || !room) return null;
  const meterPhotos = extractMeterPhotos(reading);

  const handleMarkAsPaid = async () => {
    const ok = await showConfirm({
      title: 'ยืนยันการรับชำระเงินค่าเช่าห้อง',
      message: `ยืนยันการรับชำระเงินค่าเช่าห้อง ${room.room_no} จำนวน ${invoice.total_amount.toLocaleString()} บาท?`,
      confirmText: 'ยืนยันรับชำระ'
    });
    if (ok) {
      setMarkingPaid(true);
      await markInvoicePaid(invoice.id, {
        payment_method: 'transfer_scb',
        payment_date: new Date().toISOString()
      });
      setPaymentSuccess(true);
      setMarkingPaid(false);
      showToast(`บันทึกการรับชำระห้อง ${room.room_no} เรียบร้อยแล้ว`, 'สำเร็จ');
    }
  };

  const handlePrint = () => {
    const paidFlag = invoice.payment_status === 'paid' || invoice.status === 'paid' || paymentSuccess;
    const fmt = (n) => Number(n || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${paidFlag ? 'ใบเสร็จรับเงิน' : 'ใบแจ้งหนี้'} - ห้อง ${room.room_no}</title>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page { size: 80mm auto; margin: 3mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Sarabun', sans-serif;
      width: 74mm;
      margin: 0 auto;
      padding: 2mm 0;
      font-size: 12px;
      line-height: 1.4;
      color: #111;
    }
    .center { text-align: center; }
    .bold { font-weight: 800; }
    .divider { border-top: 1px dashed #333; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 2px 0; vertical-align: top; }
    .right { text-align: right; }
    .total-row { font-size: 15px; font-weight: 800; }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border: 1px solid #111;
      border-radius: 4px;
      font-weight: 800;
      font-size: 12px;
      margin: 4px 0;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="center">
    <div class="bold" style="font-size:15px;">ตลาดนัดลาดสวายวินเทจ</div>
    <div style="font-size:10px;">52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150</div>
    <div style="font-size:10px;">โทร. 092-869-7774</div>
    <div class="badge">${paidFlag ? 'ใบเสร็จรับเงิน (ชำระแล้ว)' : 'ใบแจ้งหนี้ค่าเช่าห้อง'}</div>
  </div>
  <div class="divider"></div>
  <table style="font-size:11px;">
    <tr><td>เลขที่:</td><td class="right bold">${invoice.invoice_no || '-'}</td></tr>
    <tr><td>ประจำเดือน:</td><td class="right bold">${monthThaiDisplay}</td></tr>
    <tr><td>ห้องเช่า:</td><td class="right bold">${room.room_no}</td></tr>
    <tr><td>ผู้เช่า:</td><td class="right bold">${contract?.tenant_name || '-'}</td></tr>
  </table>
  <div class="divider"></div>
  <table>
    <tr>
      <td>ค่าเช่าห้องรายเดือน</td>
      <td class="right bold">${fmt(invoice.rent_amount)}</td>
    </tr>
    <tr>
      <td>ค่าน้ำประปา ${reading ? `(${reading.used_water || 0} หน่วย)` : ''}</td>
      <td class="right bold">${fmt(invoice.water_amount)}</td>
    </tr>
    <tr>
      <td>ค่าไฟฟ้า ${reading ? `(${reading.used_elec || 0} หน่วย)` : ''}</td>
      <td class="right bold">${fmt(invoice.elec_amount)}</td>
    </tr>
    ${Number(invoice.common_fee || 0) > 0 ? `<tr><td>ค่าส่วนกลาง</td><td class="right bold">${fmt(invoice.common_fee)}</td></tr>` : ''}
    ${Number(invoice.other_fees || 0) > 0 ? `<tr><td>ค่าใช้จ่ายอื่นๆ</td><td class="right bold">${fmt(invoice.other_fees)}</td></tr>` : ''}
    ${Number(invoice.discount || 0) > 0 ? `<tr><td>ส่วนลด</td><td class="right bold">-${fmt(invoice.discount)}</td></tr>` : ''}
  </table>
  <div class="divider"></div>
  <table>
    <tr class="total-row">
      <td>ยอดรวมสุทธิ</td>
      <td class="right">${fmt(invoice.total_amount)} บ.</td>
    </tr>
  </table>
  <div class="divider"></div>
  ${!paidFlag ? `
    <div class="center" style="font-size:11px;">
      <div class="bold">ชำระเงินผ่านบัญชี SCB (เฉพาะห้องเช่า)</div>
      <div>${BANK_ACCOUNTS.ROOM.accountName}</div>
      <div class="bold" style="font-size:13px;">${BANK_ACCOUNTS.ROOM.accountNumber || '429-233518-4'}</div>
      <img src="/scb-qr.jpg" alt="SCB QR" style="width:58mm; height:auto; margin:6px auto 4px; display:block;" />
      <div style="display:inline-block; border:1px solid #003d6b; padding:1px 8px; border-radius:3px; font-weight:800; font-size:11px; color:#003d6b; margin-bottom:4px;">
        PromptPay พร้อมเพย์
      </div>
      <div style="font-size:10px;">* กรุณาส่งสลิปหลังชำระเงินทุกครั้ง</div>
    </div>
  ` : `
    <div class="center" style="font-size:11px;">
      <div class="bold">ชำระเงินเรียบร้อยแล้ว</div>
      <div style="font-size:10px;">ขอบคุณที่ใช้บริการ ตลาดนัดลาดสวายวินเทจ</div>
    </div>
  `}
</body>
</html>`;

    const printWin = window.open('', '_blank', 'width=380,height=650');
    if (!printWin) {
      showToast('กรุณาอนุญาตป๊อปอัพเพื่อพิมพ์ใบเสร็จ 80mm', 'แจ้งเตือน', true);
      return;
    }
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.onload = () => {
      setTimeout(() => {
        printWin.focus();
        printWin.print();
      }, 300);
    };
  };

  const isPaid = invoice.payment_status === 'paid' || paymentSuccess;

  // Format month to Thai
  const thaiMonths = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ];
  const [yearStr, monthStr] = (invoice.billing_month || '').split('-');
  const thaiYear = parseInt(yearStr, 10) + 543;
  const thaiMonthName = thaiMonths[parseInt(monthStr, 10) - 1] || '';
  const monthThaiDisplay = `${thaiMonthName} ${thaiYear}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4 animate-fade-in overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-purple-200 max-w-xl w-full my-4 overflow-hidden flex flex-col max-h-[95vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950 px-5 py-3.5 text-white flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">
                ใบแจ้งหนี้ค่าเช่าห้อง {room.room_no}
              </h3>
              <div className="text-[11px] text-purple-200">
                เลขที่: {invoice.invoice_no} • ประจำเดือน {monthThaiDisplay}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
              isPaid
                ? 'bg-emerald-500 text-white'
                : 'bg-amber-400 text-amber-950 animate-pulse'
            }`}>
              {isPaid ? 'ชำระแล้ว' : 'รอชำระ'}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="text-purple-300 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Invoice Body (Clean printable format) */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 text-xs text-gray-800 space-y-4">
          {actionNotice && (
            <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs text-center">
              {actionNotice}
            </div>
          )}
          <div ref={invoiceCardRef} className="border border-gray-200 rounded-xl p-5 shadow-2xs space-y-4 bg-white print:border-none print:p-0">
            {/* Header / Logo */}
            <div className="flex items-start justify-between gap-2 border-b pb-3">
              <div>
                <h2 className="font-black text-base sm:text-lg text-purple-950">ตลาดนัดลาดสวายวินเทจ</h2>
                <div className="text-[11px] text-gray-600 mt-0.5 leading-snug">
                  เลขที่ 52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150<br />
                  โทร. 092-869-7774
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-extrabold text-xs text-purple-900">ใบแจ้งหนี้ค่าห้องเช่า</div>
                <div className="text-[10px] text-gray-500 font-mono mt-0.5 whitespace-nowrap">{invoice.invoice_no}</div>
                <div className="text-[10px] text-gray-600 whitespace-nowrap">วันที่: {invoice.issue_date}</div>
              </div>
            </div>

            {/* Room & Tenant Meta */}
            <div className="grid grid-cols-2 gap-3 bg-purple-50/50 p-3 rounded-lg border border-purple-100 text-xs">
              <div>
                <div className="font-extrabold text-purple-950 text-xs sm:text-sm whitespace-nowrap">
                  <span className="text-gray-500 font-bold text-[11px]">ห้องเช่าเพื่อการค้า: </span>
                  ห้อง {room.room_no} ({room.container_size || (room.room_no >= '52/34-09' ? '6 เมตร' : '3 เมตร')})
                </div>
                <div className="text-[11px] text-gray-700 font-medium mt-0.5">
                  ผู้เช่า: <strong>{contract?.tenant_name || 'ผู้เช่าห้องเช่า'}</strong>
                  {contract?.business_type && (
                    <span className="text-gray-500 block text-[10px]">กิจการ: {contract.business_type}</span>
                  )}
                </div>
                {contract?.phone && (
                  <div className="text-[10px] text-gray-600">โทร: {contract.phone}</div>
                )}
              </div>

              <div className="text-right">
                <span className="text-gray-500 text-[10px]">รอบบิลประจำเดือน:</span>
                <div className="font-black text-purple-950 text-sm">{monthThaiDisplay}</div>
                <div className="text-[11px] text-red-600 font-bold mt-0.5">
                  กำหนดชำระภายใน: {invoice.due_date || 'วันที่ 5 ของเดือน'}
                </div>
              </div>
            </div>

            {/* Itemized Table */}
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-purple-200 text-purple-950 font-extrabold text-[11px] bg-purple-50/70">
                  <th className="py-2 px-3">รายการ</th>
                  <th className="py-2 px-3 text-center">หน่วยที่ใช้</th>
                  <th className="py-2 px-3 text-right">ราคา/หน่วย</th>
                  <th className="py-2 px-3 text-right">จำนวนเงิน (บาท)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-medium">
                <tr>
                  <td className="py-2 px-3">ค่าเช่าห้องเช่า</td>
                  <td className="py-2 px-3 text-center">-</td>
                  <td className="py-2 px-3 text-right">-</td>
                  <td className="py-2 px-3 text-right font-mono font-bold">
                    {invoice.rent_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                </tr>

                <tr>
                  <td className="py-2 px-3">
                    ค่าน้ำประปา
                    {reading && (
                      <span className="block text-[10px] text-gray-500 font-mono">
                        (เลข {reading.prev_water} ถึง {reading.curr_water})
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-center font-mono">
                    {(reading?.used_water > 0 ? reading.used_water : (Number(invoice.water_amount || 0) / Number(contract?.water_rate || room?.water_rate || 18))).toFixed(1)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono">
                    {reading ? reading.water_rate : 18}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold">
                    {invoice.water_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                </tr>

                <tr>
                  <td className="py-2 px-3">
                    ค่ากระแสไฟฟ้า
                    {reading && (
                      <span className="block text-[10px] text-gray-500 font-mono">
                        (เลข {reading.prev_elec} ถึง {reading.curr_elec})
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-center font-mono">
                    {(reading?.used_elec > 0 ? reading.used_elec : (Number(invoice.elec_amount || 0) / Number(contract?.elec_rate || room?.elec_rate || 8))).toFixed(1)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono">
                    {reading ? reading.elec_rate : 8}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold">
                    {invoice.elec_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                </tr>

                {Number(invoice.common_fee || 0) > 0 && (
                  <tr>
                    <td className="py-2 px-3">ค่าส่วนกลาง / ค่าบริการ</td>
                    <td className="py-2 px-3 text-center">-</td>
                    <td className="py-2 px-3 text-right">-</td>
                    <td className="py-2 px-3 text-right font-mono font-bold">
                      {Number(invoice.common_fee).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                )}

                {Number(invoice.other_fees || 0) > 0 && (
                  <tr>
                    <td className="py-2 px-3">ค่าใช้จ่ายอื่นๆ</td>
                    <td className="py-2 px-3 text-center">-</td>
                    <td className="py-2 px-3 text-right">-</td>
                    <td className="py-2 px-3 text-right font-mono font-bold">
                      {Number(invoice.other_fees).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                )}

                {Number(invoice.discount || 0) > 0 && (
                  <tr className="text-emerald-700">
                    <td className="py-2 px-3">ส่วนลดพิเศษ</td>
                    <td className="py-2 px-3 text-center">-</td>
                    <td className="py-2 px-3 text-right">-</td>
                    <td className="py-2 px-3 text-right font-mono font-bold">
                      -{Number(invoice.discount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-purple-900 bg-purple-100/70 font-black text-purple-950">
                  <td colSpan="3" className="py-2.5 px-3 text-right text-xs">
                    ยอดรวมสุทธิที่ต้องชำระ:
                  </td>
                  <td className="py-2.5 px-3 text-right text-sm font-mono text-purple-900">
                    ฿{invoice.total_amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              </tfoot>
            </table>

            {/* Dedicated SCB Payment Card */}
            <div className="bg-gradient-to-r from-purple-900 to-indigo-900 text-white p-4 rounded-xl shadow-md space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-xs flex items-center gap-1.5 text-amber-300">
                  <CreditCard className="w-4 h-4" />
                  ช่องทางชำระเงินเฉพาะห้องเช่า (โอน SCB)
                </span>
                <span className="text-[10px] bg-purple-800 text-purple-200 px-2 py-0.5 rounded-full font-bold">
                  PromptPay / App SCB
                </span>
              </div>

              <div className="bg-white/10 px-3 py-2.5 rounded-lg backdrop-blur-xs text-center text-[11px] font-bold text-white">
                {BANK_ACCOUNTS.ROOM.bankName} เลขที่บัญชี{' '}
                <span className="font-mono font-black text-amber-300">
                  {BANK_ACCOUNTS.ROOM.accountNumber || '429-233518-4'}
                </span>{' '}
                ชื่อบัญชี <span className="text-amber-200">{BANK_ACCOUNTS.ROOM.accountName}</span>
              </div>

              <div className="bg-white rounded-xl p-3 flex flex-col items-center justify-center shadow-sm gap-2">
                <img
                  src="/scb-qr.jpg"
                  alt="SCB Thai QR Payment"
                  className="w-56 sm:w-64 h-auto object-contain rounded-lg"
                />
                <span className="px-3 py-0.5 border border-[#003d6b] rounded text-[11px] font-black text-[#003d6b] tracking-wide">
                  PromptPay พร้อมเพย์
                </span>
              </div>

              {invoice.note && (
                <div className="bg-amber-50/15 border border-amber-200/30 rounded-lg px-3 py-1.5 text-[11px] text-amber-100 text-center font-medium">
                  หมายเหตุ: {invoice.note}
                </div>
              )}

              <p className="text-[10px] text-purple-200 italic text-center">
                * กรุณาแจ้งหลักฐานการโอนเงิน (สลิป) ทาง LINE หรือแจ้งเจ้าหน้าที่ดูแลห้องเช่าทุกครั้งหลังชำระ
              </p>
            </div>
          </div>

          {/* Attached Meter Photos Evidence Strip (outside receipt image capture) */}
          {meterPhotos.count > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-amber-950 text-xs flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-amber-600" />
                  หลักฐานรูปถ่ายหน้าปัดมิเตอร์ ({meterPhotos.count} รูป)
                </span>
                <button
                  type="button"
                  onClick={() => setPhotoLightboxOpen(true)}
                  className="text-[11px] font-bold text-purple-700 hover:underline cursor-pointer"
                >
                  ดูภาพขยาย / คัดลอกลิงก์
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {meterPhotos.waterPhotoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoLightboxOpen(true)}
                    className="rounded-lg overflow-hidden border border-blue-200 bg-white text-left cursor-pointer"
                  >
                    <img src={meterPhotos.waterPhotoUrl} alt="รูปมิเตอร์น้ำประปา" className="w-full h-24 object-cover" />
                    <div className="px-2 py-1 text-[10px] font-bold text-blue-900 bg-blue-50">มิเตอร์น้ำประปา</div>
                  </button>
                )}
                {meterPhotos.elecPhotoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoLightboxOpen(true)}
                    className="rounded-lg overflow-hidden border border-amber-200 bg-white text-left cursor-pointer"
                  >
                    <img src={meterPhotos.elecPhotoUrl} alt="รูปมิเตอร์ไฟฟ้า" className="w-full h-24 object-cover" />
                    <div className="px-2 py-1 text-[10px] font-bold text-amber-900 bg-amber-50">มิเตอร์ไฟฟ้า</div>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2 border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded-lg transition-all cursor-pointer"
            >
              ปิด
            </button>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                disabled={copying}
                onClick={async () => {
                  if (!invoiceCardRef.current) return;
                  setCopying(true);
                  try {
                    const summaryText = `ใบแจ้งหนี้ค่าเช่าห้อง ${room.room_no} (${monthThaiDisplay}) ผู้เช่า ${contract?.tenant_name || '-'} ยอดรวม ${Number(invoice.total_amount || 0).toLocaleString()} บาท`;
                    const res = await copyReceiptImage(invoiceCardRef.current, {
                      summaryText,
                      category: 'room',
                      successMessage: 'คัดลอกรูปใบแจ้งหนี้แล้ว สามารถกดวางส่งใน LINE ได้ทันที',
                      mobileSuccessMessage: 'คัดลอกลิงก์ใบแจ้งหนี้แล้ว สามารถกดวางใน LINE OA ได้ทันที'
                    });
                    setCopied(true);
                    setActionNotice(res.message);
                    setTimeout(() => { setCopied(false); setActionNotice(''); }, 3000);
                  } catch (err) {
                    showToast(err?.message || 'คัดลอกใบแจ้งหนี้ไม่สำเร็จ', 'ข้อผิดพลาด', true);
                  } finally {
                    setCopying(false);
                  }
                }}
                className="flex-1 sm:flex-none px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shadow-xs"
              >
                {copying ? <Loader2 className="w-4 h-4 animate-spin" /> : copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
              </button>
              <button
                type="button"
                disabled={sharing}
                onClick={async () => {
                  if (!invoiceCardRef.current) return;
                  setSharing(true);
                  try {
                    const res = await shareReceiptImage(invoiceCardRef.current, `room-invoice-${room.room_no}.png`, {
                      title: `ใบแจ้งหนี้ค่าเช่าห้อง ${room.room_no}`
                    });
                    if (res?.type !== 'cancelled' && res?.message) {
                      setActionNotice(res.message);
                      setTimeout(() => setActionNotice(''), 3000);
                    }
                  } catch (err) {
                    showToast(err?.message || 'แชร์ใบแจ้งหนี้ไม่สำเร็จ', 'ข้อผิดพลาด', true);
                  } finally {
                    setSharing(false);
                  }
                }}
                className="flex-1 sm:flex-none px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shadow-xs"
              >
                {sharing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                <span>แชร์</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="flex-1 sm:flex-none px-5 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shadow-xs"
              >
                <Printer className="w-4 h-4" />
                พิมพ์
              </button>
            </div>
          </div>
        </div>
      </div>

      <RoomMeterPhotoLightbox
        isOpen={photoLightboxOpen}
        onClose={() => setPhotoLightboxOpen(false)}
        room={room}
        reading={reading}
        billingMonth={invoice.billing_month}
      />
    </div>
  );
}
