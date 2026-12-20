'use client';

import React, { useMemo, useState } from 'react';
import {
  X, BarChart3, Download, FileText, CalendarCheck, Printer,
  Image as ImageIcon, CreditCard, Wallet, ShieldCheck, AlertTriangle
} from 'lucide-react';
import { useRoom } from '@/context/RoomContext';
import {
  computeRoomFinanceSummary,
  exportRoomPaymentsCsv,
  formatRoomPaymentType
} from '@/services/room/roomFinanceExportService';
import { formatThaiDate } from '@/services/room/roomContractExpiryService';
import { printRoomContractA4 } from '@/services/room/roomContractPrintService';
import { printRoomMoveOutSettlementA4 } from '@/services/room/roomMoveOutPrintService';

export default function RoomFinanceSummaryModal({
  isOpen,
  onClose,
  onOpenRoomBilling,
  onConvertReservation
}) {
  const {
    rooms, contracts, invoices, roomPayments, reservations, moveOutSettlements,
    selectedMonth, showToast
  } = useRoom();

  const [activeTab, setActiveTab] = useState('finance'); // 'finance' | 'contracts' | 'reservations'
  const [periodMode, setPeriodMode] = useState('month'); // 'month' | 'year'
  const [selectedYear, setSelectedYear] = useState(() => String(selectedMonth || new Date().toISOString()).slice(0, 4));
  const [typeFilter, setTypeFilter] = useState('all');
  const [contractStatusFilter, setContractStatusFilter] = useState('all');
  const [contractRoomFilter, setContractRoomFilter] = useState('all');
  const [slipModalUrl, setSlipModalUrl] = useState(null);

  const summary = useMemo(
    () =>
      computeRoomFinanceSummary({
        rooms,
        contracts,
        invoices,
        roomPayments,
        reservations,
        periodMode,
        selectedMonth,
        selectedYear,
        paymentTypeFilter: typeFilter
      }),
    [rooms, contracts, invoices, roomPayments, reservations, periodMode, selectedMonth, selectedYear, typeFilter]
  );

  const yearOptions = useMemo(() => {
    const currY = new Date().getFullYear();
    return [currY - 1, currY, currY + 1, currY + 2].map((y) => ({
      val: String(y),
      label: `พ.ศ. ${y + 543}`
    }));
  }, []);

  const filteredContracts = useMemo(() => {
    return (contracts || []).filter((c) => {
      if (contractStatusFilter !== 'all' && c.status !== contractStatusFilter) return false;
      if (contractRoomFilter !== 'all' && c.room_id !== contractRoomFilter) return false;
      return true;
    });
  }, [contracts, contractStatusFilter, contractRoomFilter]);

  if (!isOpen) return null;

  const settlementByContractId = new Map((moveOutSettlements || []).map((s) => [s.contract_id, s]));

  const handleExportCsv = () => {
    if (!summary.payments.length) {
      showToast('ไม่มีรายการรับเงินในช่วงเวลาที่เลือกสำหรับส่งออก', 'แจ้งเตือน', true);
      return;
    }
    const label = periodMode === 'year' ? `year-${selectedYear}` : selectedMonth;
    exportRoomPaymentsCsv(summary.payments, label);
    showToast(`ส่งออกไฟล์ CSV จำนวน ${summary.payments.length.toLocaleString()} รายการเรียบร้อยแล้ว`, 'ส่งออกสำเร็จ');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-4 text-gray-900 text-xs">
      <div className="bg-white w-full max-w-6xl rounded-2xl shadow-2xl border border-purple-200 overflow-hidden flex flex-col h-[92dvh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-black text-sm sm:text-base">สรุปบัญชีห้องเช่า (SCB) & ประวัติสัญญา</h3>
              <p className="text-[11px] text-purple-200">แยกบัญชีเฉพาะระบบห้องเช่า 52/34-01 ถึง 52/34-15</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 py-2 bg-purple-50 border-b border-purple-200 flex items-center gap-2 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('finance')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl font-black whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'finance' ? 'bg-purple-800 text-white shadow-xs' : 'bg-white text-purple-900 border border-purple-200'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>สรุปรายรับ-ค้างชำระ</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('contracts')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl font-black whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'contracts' ? 'bg-purple-800 text-white shadow-xs' : 'bg-white text-purple-900 border border-purple-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>ประวัติสัญญาทั้งหมด ({(contracts || []).length.toLocaleString()})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reservations')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl font-black whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'reservations' ? 'bg-purple-800 text-white shadow-xs' : 'bg-white text-purple-900 border border-purple-200'
            }`}
          >
            <CalendarCheck className="w-4 h-4" />
            <span>รายการจองล่วงหน้า ({summary.activeReservationsCount.toLocaleString()})</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeTab === 'finance' && (
            <>
              {/* Period & Export Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 p-3 rounded-xl border border-gray-200">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setPeriodMode('month')}
                    className={`min-h-[36px] px-3 py-1 rounded-lg font-bold cursor-pointer ${periodMode === 'month' ? 'bg-purple-700 text-white' : 'bg-white border border-gray-300 text-gray-700'}`}
                  >
                    รายเดือน ({selectedMonth})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPeriodMode('year')}
                    className={`min-h-[36px] px-3 py-1 rounded-lg font-bold cursor-pointer ${periodMode === 'year' ? 'bg-purple-700 text-white' : 'bg-white border border-gray-300 text-gray-700'}`}
                  >
                    สรุปทั้งปี
                  </button>
                  {periodMode === 'year' && (
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(e.target.value)}
                      className="min-h-[36px] px-2.5 py-1 bg-white border border-gray-300 rounded-lg font-bold text-purple-900"
                    >
                      {yearOptions.map((y) => (
                        <option key={y.val} value={y.val}>{y.label}</option>
                      ))}
                    </select>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>ส่งออก Excel / CSV</span>
                </button>
              </div>

              {/* 4 KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1">
                  <div className="text-[11px] font-bold text-emerald-800 flex items-center gap-1"><CreditCard className="w-3.5 h-3.5" /> รับเงินแล้วรวม</div>
                  <div className="text-xl font-black text-emerald-950 font-mono">{summary.totalCollected.toLocaleString()} บาท</div>
                  <div className="text-[10px] text-emerald-700 font-bold">
                    โอน SCB {summary.totalTransfer.toLocaleString()} · เงินสด {summary.totalCash.toLocaleString()}
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-1">
                  <div className="text-[11px] font-bold text-amber-800 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> ยอดค้างชำระ</div>
                  <div className="text-xl font-black text-red-700 font-mono">{summary.totalOutstanding.toLocaleString()} บาท</div>
                  <div className="text-[10px] text-amber-800 font-bold">
                    จากบิลรวม {summary.totalInvoiced.toLocaleString()} บาท ({summary.unpaidInvoices.length} รายการค้าง)
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200 space-y-1">
                  <div className="text-[11px] font-bold text-purple-800 flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" /> เงินประกันถือครองรวม</div>
                  <div className="text-xl font-black text-purple-950 font-mono">{summary.totalDepositsHeld.toLocaleString()} บาท</div>
                  <div className="text-[10px] text-purple-700 font-bold">
                    คืนเงินประกันช่วงนี้ {summary.totalRefunded.toLocaleString()} บาท
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 space-y-1">
                  <div className="text-[11px] font-bold text-sky-800 flex items-center gap-1"><Wallet className="w-3.5 h-3.5" /> มัดจำจองห้องคงค้าง</div>
                  <div className="text-xl font-black text-sky-950 font-mono">{summary.totalReservationDeposits.toLocaleString()} บาท</div>
                  <div className="text-[10px] text-sky-700 font-bold">
                    กำลังติดจองอยู่ {summary.activeReservationsCount.toLocaleString()} ห้อง
                  </div>
                </div>
              </div>

              {/* Unpaid Rooms Quick Strip */}
              {summary.unpaidInvoices.length > 0 && (
                <div className="rounded-xl border border-red-200 bg-red-50/50 p-3 space-y-2">
                  <div className="font-extrabold text-red-900">รายการบิลที่ยังค้างชำระ ({summary.unpaidInvoices.length} รายการ)</div>
                  <div className="flex flex-wrap gap-2">
                    {summary.unpaidInvoices.map(({ invoice, room, contract, remaining }) => (
                      <button
                        key={invoice.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenRoomBilling?.(room?.id || invoice.room_id);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-red-100 border border-red-200 text-red-900 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span className="font-mono">ห้อง {room?.room_no || '-'}</span>
                        <span>({contract?.tenant_name || '-'})</span>
                        <span className="text-red-700 font-black">ค้าง {remaining.toLocaleString()} บ.</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Payment Type Filter + Ledger */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { key: 'all', label: 'ทั้งหมด' },
                    { key: 'monthly_rent', label: 'ค่าเช่ารายเดือน' },
                    { key: 'move_in_deposit', label: 'เงินประกันแรกเข้า' },
                    { key: 'booking_deposit', label: 'มัดจำจอง' },
                    { key: 'deposit_refund', label: 'คืนเงินประกัน' }
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setTypeFilter(f.key)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg font-bold cursor-pointer border ${
                        typeFilter === f.key ? 'bg-purple-700 text-white border-purple-700' : 'bg-white text-gray-700 border-gray-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="border border-gray-200 rounded-xl overflow-x-auto bg-white">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-purple-900 text-white font-bold">
                      <tr>
                        <th className="p-2.5">วันที่</th>
                        <th className="p-2.5">ห้อง</th>
                        <th className="p-2.5">ผู้เช่า</th>
                        <th className="p-2.5">หมวดหมู่</th>
                        <th className="p-2.5">ช่องทาง</th>
                        <th className="p-2.5 text-right">จำนวนเงิน</th>
                        <th className="p-2.5">หลักฐาน / หมายเหตุ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {summary.payments.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-gray-400 font-bold">
                            ยังไม่มีรายการเคลื่อนไหวทางการเงินในช่วงเวลานี้
                          </td>
                        </tr>
                      ) : (
                        summary.payments.map((p) => {
                          const isOut = p.payment_type === 'deposit_refund' || Number(p.amount) < 0;
                          return (
                            <tr key={p.id} className="hover:bg-purple-50/40">
                              <td className="p-2.5 whitespace-nowrap font-mono">{formatThaiDate(p.payment_date || p.created_at)}</td>
                              <td className="p-2.5 whitespace-nowrap font-mono font-bold text-purple-900">{p.room_no}</td>
                              <td className="p-2.5 font-bold">{p.tenant_name}</td>
                              <td className="p-2.5 whitespace-nowrap">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${isOut ? 'bg-red-50 text-red-700' : 'bg-purple-50 text-purple-800'}`}>
                                  {formatRoomPaymentType(p.payment_type || 'monthly_rent')}
                                </span>
                              </td>
                              <td className="p-2.5 whitespace-nowrap">{p.payment_method_label}</td>
                              <td className={`p-2.5 text-right font-mono font-black whitespace-nowrap ${isOut ? 'text-red-600' : 'text-emerald-700'}`}>
                                {isOut ? '-' : '+'}{Math.abs(Number(p.amount || 0)).toLocaleString()} บาท
                              </td>
                              <td className="p-2.5">
                                <div className="flex items-center gap-2">
                                  {p.slip_url && (
                                    <button
                                      type="button"
                                      onClick={() => setSlipModalUrl(p.slip_url)}
                                      className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                                    >
                                      <ImageIcon className="w-3 h-3" /> สลิป
                                    </button>
                                  )}
                                  <span className="text-gray-600 truncate max-w-[220px]">{p.note || '-'}</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {activeTab === 'contracts' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={contractRoomFilter}
                  onChange={(e) => setContractRoomFilter(e.target.value)}
                  className="min-h-[38px] px-3 py-1.5 bg-white border border-gray-300 rounded-xl font-bold"
                >
                  <option value="all">ทุกห้องเช่า</option>
                  {(rooms || []).map((r) => (
                    <option key={r.id} value={r.id}>ห้อง {r.room_no}</option>
                  ))}
                </select>
                {[
                  { key: 'all', label: 'ทุกสถานะ' },
                  { key: 'active', label: 'มีผลปัจจุบัน' },
                  { key: 'renewed', label: 'ต่อสัญญาแล้ว' },
                  { key: 'terminated', label: 'ย้ายออกแล้ว' }
                ].map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setContractStatusFilter(s.key)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg font-bold cursor-pointer border ${
                      contractStatusFilter === s.key ? 'bg-purple-700 text-white border-purple-700' : 'bg-white text-gray-700 border-gray-200'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredContracts.length === 0 ? (
                  <div className="md:col-span-2 py-10 text-center text-gray-400 font-bold bg-gray-50 rounded-xl border border-dashed">
                    ไม่พบประวัติสัญญาในเงื่อนไขที่เลือก
                  </div>
                ) : (
                  filteredContracts.map((c) => {
                    const settlement = settlementByContractId.get(c.id);
                    const statusBadge =
                      c.status === 'active'
                        ? { text: 'มีผลปัจจุบัน', cls: 'bg-emerald-100 text-emerald-800' }
                        : c.status === 'renewed'
                        ? { text: 'ต่อสัญญาแล้ว', cls: 'bg-sky-100 text-sky-800' }
                        : { text: 'ย้ายออกแล้ว', cls: 'bg-gray-200 text-gray-700' };

                    return (
                      <div key={c.id} className="p-3.5 rounded-xl border border-gray-200 bg-white space-y-2 shadow-2xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-mono font-black text-purple-950 text-sm">ห้อง {c.room_no} · {c.contract_no}</div>
                            <div className="font-bold text-gray-800 mt-0.5">{c.tenant_name} ({c.phone})</div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${statusBadge.cls}`}>
                            {statusBadge.text}
                          </span>
                        </div>
                        <div className="text-[11px] text-gray-600">
                          ระยะเวลา: <strong>{formatThaiDate(c.start_date)}</strong> ถึง <strong>{formatThaiDate(c.end_date)}</strong> · ค่าเช่า {Number(c.rent_amount || 0).toLocaleString()} บ. · เงินประกันรวม {(Number(c.advance_rent || 0) + Number(c.deposit_amount || 0)).toLocaleString()} บ.
                        </div>
                        <div className="flex items-center gap-2 pt-1 flex-wrap">
                          <button
                            type="button"
                            onClick={() => printRoomContractA4(c)}
                            className="min-h-[36px] px-3 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" /> พิมพ์สัญญา A4
                          </button>
                          {settlement && (
                            <button
                              type="button"
                              onClick={() => printRoomMoveOutSettlementA4(settlement, c)}
                              className="min-h-[36px] px-3 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" /> ใบคืนเงินประกัน ({Number(settlement.net_refund_amount || 0).toLocaleString()} บ.)
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {activeTab === 'reservations' && (
            <div className="space-y-3">
              {(reservations || []).length === 0 ? (
                <div className="py-10 text-center text-gray-400 font-bold bg-gray-50 rounded-xl border border-dashed">
                  ยังไม่มีรายการจองห้องเช่าล่วงหน้า
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {reservations.map((r) => {
                    const room = (rooms || []).find((rm) => rm.id === r.room_id);
                    const badge =
                      r.status === 'reserved'
                        ? { text: 'ติดจองอยู่', cls: 'bg-sky-600 text-white' }
                        : r.status === 'converted'
                        ? { text: 'ทำสัญญาเข้าอยู่แล้ว', cls: 'bg-emerald-100 text-emerald-800' }
                        : { text: 'ยกเลิกการจอง', cls: 'bg-gray-200 text-gray-600' };

                    return (
                      <div key={r.id} className="p-3.5 rounded-xl border border-sky-200 bg-sky-50/30 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-mono font-black text-sky-950 text-sm">ห้อง {r.room_no}</div>
                            <div className="font-bold text-gray-900">{r.customer_name} ({r.phone})</div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${badge.cls}`}>{badge.text}</span>
                        </div>
                        <div className="text-[11px] text-gray-700">
                          วันที่จอง {formatThaiDate(r.booking_date)} · นัดเข้าอยู่ {formatThaiDate(r.expected_move_in_date)} · มัดจำ <strong>{Number(r.deposit_amount || 0).toLocaleString()} บาท</strong>
                        </div>
                        {r.status === 'reserved' && room && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onConvertReservation?.(room, r);
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" /> ทำสัญญาเข้าอยู่ทันที
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {slipModalUrl && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4" onClick={() => setSlipModalUrl(null)}>
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-3 bg-purple-950 text-white flex justify-between items-center">
              <span className="font-extrabold text-sm">หลักฐานสลิปโอนเงิน</span>
              <button type="button" onClick={() => setSlipModalUrl(null)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 bg-slate-950 flex justify-center">
              <img src={slipModalUrl} alt="สลิป" className="max-h-[70dvh] object-contain rounded-lg" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
