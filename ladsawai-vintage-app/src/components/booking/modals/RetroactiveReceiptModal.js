'use client';

import React, { useState } from 'react';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { isAdminOrAbove } from '@/utils/rolePermissions';
import { searchRetroactivePayments, printRetroactiveCertificateA4 } from '@/services/finance/retroactiveReceiptService';
import { Search, Printer, X, Loader2, FileText, Calendar } from 'lucide-react';

function getDateMonthsAgo(monthsAgo) {
  const d = new Date();
  d.setMonth(d.getMonth() - monthsAgo);
  return d.toISOString().split('T')[0];
}

export default function RetroactiveReceiptModal({ isOpen, onClose }) {
  const { adminUser } = useAuthAdmin();
  const todayStr = new Date().toISOString().split('T')[0];

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('all');
  const [startDate, setStartDate] = useState(() => getDateMonthsAgo(6));
  const [endDate, setEndDate] = useState(todayStr);
  const [rows, setRows] = useState([]);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [searching, setSearching] = useState(false);
  const [searchedOnce, setSearchedOnce] = useState(false);

  if (!isOpen || !isAdminOrAbove(adminUser)) return null;

  const handleSearch = async (e) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setSearchedOnce(true);
    try {
      const found = await searchRetroactivePayments({ query, scope, startDate, endDate });
      setRows(found);
      setSelectedIds(new Set(found.map((r) => r.id)));
    } finally {
      setSearching(false);
    }
  };

  const toggleRow = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedRows = rows.filter((r) => selectedIds.has(r.id));
  const selectedTotal = selectedRows.reduce((sum, r) => sum + Number(r.amount || 0), 0);

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-[#FFFDF9] rounded-2xl shadow-2xl w-full max-w-4xl border-2 border-[#8B4513] overflow-hidden flex flex-col max-h-[90dvh] animate-pop-in text-[#4A3B32]">
        <div className="bg-[#5D4037] text-white px-4 py-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-amber-300" />
            <h3 className="font-extrabold text-sm">ออกใบรับรองการรับชำระเงินย้อนหลังเฉพาะราย</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-amber-200 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSearch} className="p-4 bg-[#FAEBD7]/50 border-b border-amber-200 flex flex-col gap-3 shrink-0">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-amber-800 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาชื่อลูกค้า, เบอร์โทร, เลขล็อค หรือเลขห้อง..."
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg border border-amber-300 bg-white text-base sm:text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-amber-300 bg-white text-base sm:text-xs font-bold text-gray-800"
            >
              <option value="all">ทุกประเภท</option>
              <option value="monthly">ตลาดรายเดือน</option>
              <option value="daily">รายวัน / นอกผัง / ฝากของ</option>
              <option value="room">ห้องเช่า</option>
            </select>
            <button
              type="submit"
              disabled={searching || !query.trim()}
              className="min-h-[44px] px-5 py-2 bg-[#8B4513] hover:bg-[#5D4037] disabled:opacity-50 text-white rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
            >
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>ค้นหาประวัติ</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-gray-700 flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> ช่วงเวลา:</span>
            {[
              { label: '3 เดือน', m: 3 },
              { label: '6 เดือน', m: 6 },
              { label: '1 ปี', m: 12 }
            ].map((p) => (
              <button
                key={p.m}
                type="button"
                onClick={() => {
                  setStartDate(getDateMonthsAgo(p.m));
                  setEndDate(todayStr);
                }}
                className="px-2.5 py-1 rounded-full bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 font-bold text-[11px] cursor-pointer"
              >
                ย้อนหลัง {p.label}
              </button>
            ))}
            <div className="flex items-center gap-1.5 ml-auto">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-2 py-1 border border-amber-300 rounded bg-white text-xs font-bold"
              />
              <span className="text-gray-500">ถึง</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-2 py-1 border border-amber-300 rounded bg-white text-xs font-bold"
              />
            </div>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto p-4">
          {!searchedOnce ? (
            <div className="py-12 text-center text-xs text-gray-500 font-medium">
              กรอกชื่อลูกค้า เบอร์โทร เลขล็อค หรือเลขห้อง เพื่อดึงประวัติการชำระเงินจริงจากฐานข้อมูลสำหรับออกใบรับรองย้อนหลัง
            </div>
          ) : rows.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-500 font-bold">
              ไม่พบรายการรับชำระเงินในช่วงเวลาที่ระบุ
            </div>
          ) : (
            <div className="overflow-x-auto border border-amber-200 rounded-xl bg-white">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-amber-50 text-amber-950 font-extrabold border-b border-amber-200">
                  <tr>
                    <th className="p-2.5 text-center w-10">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === rows.length && rows.length > 0}
                        onChange={(e) => setSelectedIds(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
                      />
                    </th>
                    <th className="p-2.5">วันที่</th>
                    <th className="p-2.5">ประเภท</th>
                    <th className="p-2.5">ผู้ชำระ / ล็อค-ห้อง</th>
                    <th className="p-2.5">รายละเอียด</th>
                    <th className="p-2.5 text-center">ช่องทาง</th>
                    <th className="p-2.5 text-right">จำนวนเงิน (บาท)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-amber-50/40">
                      <td className="p-2.5 text-center">
                        <input type="checkbox" checked={selectedIds.has(r.id)} onChange={() => toggleRow(r.id)} />
                      </td>
                      <td className="p-2.5 font-mono whitespace-nowrap">{r.date}</td>
                      <td className="p-2.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">{r.typeLabel}</span>
                      </td>
                      <td className="p-2.5">
                        <div className="font-bold text-gray-800">{r.customerName}</div>
                        <div className="text-[10px] text-gray-500 font-mono">{r.refLabel}</div>
                      </td>
                      <td className="p-2.5 text-gray-600 max-w-[220px] truncate" title={r.note}>{r.note || '-'}</td>
                      <td className="p-2.5 text-center text-[11px] font-bold text-blue-700">{r.method}</td>
                      <td className="p-2.5 text-right font-mono font-extrabold text-emerald-700">
                        {Number(r.amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-4 py-3 bg-[#FAEBD7] border-t-2 border-[#8B4513] flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0">
          <div className="text-xs font-bold text-[#4A3B32]">
            เลือกแล้ว <span className="text-[#8B4513] font-black">{selectedRows.length.toLocaleString()}</span> รายการ •
            ยอดรวม <span className="text-emerald-800 font-black text-sm">{selectedTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span>
          </div>
          <button
            type="button"
            disabled={selectedRows.length === 0}
            onClick={() =>
              printRetroactiveCertificateA4({
                customerLabel: selectedRows[0]?.customerName || query.trim(),
                startDate,
                endDate,
                rows: selectedRows,
                officerName: adminUser?.name
              })
            }
            className="w-full sm:w-auto min-h-[44px] px-5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 shadow cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>พิมพ์ใบรับรองการรับชำระเงินย้อนหลัง (A4)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
