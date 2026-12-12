'use client';

import React, { useState } from 'react';
import { useRoom } from '@/context/RoomContext';
import { BANK_ACCOUNTS } from '@/config/bankConfig';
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
  AlertCircle
} from 'lucide-react';

export default function RoomInvoiceModal({ isOpen, onClose, invoice, room, contract, reading }) {
  const { markInvoicePaid } = useRoom();

  const [markingPaid, setMarkingPaid] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  if (!isOpen || !invoice || !room) return null;

  const handleMarkAsPaid = async () => {
    if (confirm(`ยืนยันการรับชำระเงินค่าเช่าห้อง ${room.room_no} จำนวน ${invoice.total_amount.toLocaleString()} บาท?`)) {
      setMarkingPaid(true);
      await markInvoicePaid(invoice.id, {
        payment_method: 'transfer_scb',
        payment_date: new Date().toISOString()
      });
      setPaymentSuccess(true);
      setMarkingPaid(false);
    }
  };

  const handlePrint = () => {
    window.print();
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
          <div className="border border-gray-200 rounded-xl p-5 shadow-2xs space-y-4 bg-white print:border-none print:p-0">
            {/* Header / Logo */}
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <h2 className="font-black text-base sm:text-lg text-purple-950">ตลาดนัดลาดสวายวินเทจ</h2>
                <div className="text-[11px] text-gray-600 mt-0.5">
                  เลขที่ 52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150 • โทร. 092-869-7774
                </div>
              </div>
              <div className="text-right">
                <div className="font-extrabold text-xs text-purple-900">ใบแจ้งหนี้ค่าห้องเช่า</div>
                <div className="text-[10px] text-gray-500 font-mono mt-0.5">{invoice.invoice_no}</div>
                <div className="text-[10px] text-gray-600">วันที่: {invoice.issue_date}</div>
              </div>
            </div>

            {/* Room & Tenant Meta */}
            <div className="grid grid-cols-2 gap-3 bg-purple-50/50 p-3 rounded-lg border border-purple-100 text-xs">
              <div>
                <span className="text-gray-500 text-[10px]">ห้องเช่าเพื่อการค้า:</span>
                <div className="font-extrabold text-purple-950 text-sm">
                  ห้อง {room.room_no} ({room.container_size || (room.room_no >= '52/34-09' ? 'ขนาด 6 เมตร' : 'ขนาด 3 เมตร')})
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
                    {reading ? reading.used_water.toFixed(1) : '-'}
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
                    {reading ? reading.used_elec.toFixed(1) : '-'}
                  </td>
                  <td className="py-2 px-3 text-right font-mono">
                    {reading ? reading.elec_rate : 8}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold">
                    {invoice.elec_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                </tr>

                {invoice.common_fee > 0 && (
                  <tr>
                    <td className="py-2 px-3">ค่าส่วนกลาง / ค่าบริการ</td>
                    <td className="py-2 px-3 text-center">-</td>
                    <td className="py-2 px-3 text-right">-</td>
                    <td className="py-2 px-3 text-right font-mono font-bold">
                      {invoice.common_fee.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                )}

                {invoice.discount > 0 && (
                  <tr className="text-emerald-700">
                    <td className="py-2 px-3">ส่วนลดพิเศษ</td>
                    <td className="py-2 px-3 text-center">-</td>
                    <td className="py-2 px-3 text-right">-</td>
                    <td className="py-2 px-3 text-right font-mono font-bold">
                      -{invoice.discount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-purple-900 bg-purple-100/70 font-black text-purple-950">
                  <td colSpan="3" className="py-2.5 px-3 text-right text-xs">
                    ยอดรวมสุทธิที่ต้องชำระ (Total):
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

              <div className="bg-white/10 p-3 rounded-lg backdrop-blur-xs flex items-center justify-between">
                <div>
                  <div className="text-[10px] text-purple-200">ธนาคาร:</div>
                  <div className="font-black text-xs text-white">{BANK_ACCOUNTS.ROOM.bankName}</div>
                  <div className="text-[10px] text-purple-200 mt-1">ชื่อบัญชี:</div>
                  <div className="font-bold text-xs text-amber-200">{BANK_ACCOUNTS.ROOM.accountName}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-purple-200">เลขที่บัญชี:</div>
                  <div className="font-mono font-black text-base tracking-wider text-amber-300">
                    {BANK_ACCOUNTS.ROOM.accountNo}
                  </div>
                  <div className="text-[10px] text-purple-300 mt-0.5">{BANK_ACCOUNTS.ROOM.branch}</div>
                </div>
              </div>

              <p className="text-[10px] text-purple-200 italic text-center">
                * กรุณาแจ้งหลักฐานการโอนเงิน (สลิป) ทาง LINE หรือแจ้งเจ้าหน้าที่ดูแลห้องเช่าทุกครั้งหลังชำระ
              </p>
            </div>
          </div>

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
                onClick={handlePrint}
                className="flex-1 sm:flex-none px-4 py-2 bg-gray-700 hover:bg-gray-800 text-white font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shadow-xs"
              >
                <Printer className="w-4 h-4" />
                พิมพ์บิล
              </button>

              {!isPaid && (
                <button
                  type="button"
                  onClick={handleMarkAsPaid}
                  disabled={markingPaid}
                  className="flex-1 sm:flex-none px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-md cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  {markingPaid ? 'กำลังบันทึก...' : 'บันทึกชำระเงิน'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
