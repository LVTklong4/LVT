'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { X, CalendarOff, CheckCircle2, AlertCircle, Loader2, Clock } from 'lucide-react';

function fmtThaiMarketDate(dateStr) {
  if (!dateStr) return '-';
  try {
    const dt = new Date(`${dateStr}T00:00:00`);
    return dt.toLocaleDateString('th-TH', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: '2-digit'
    });
  } catch (e) {
    return dateStr;
  }
}

export default function LineLeaveModal({ contract, authTokens, onClose, onSuccess }) {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [busyDate, setBusyDate] = useState('');
  const [confirmTarget, setConfirmTarget] = useState(null); // { date, action: 'leave'|'cancel_leave', stalls }

  const bearer = authTokens?.idToken || authTokens?.accessToken || '';

  const fetchSchedule = useCallback(async () => {
    if (!contract?.id) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/line/leave', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {})
        },
        body: JSON.stringify({
          action: 'list',
          contractId: contract.id,
          idToken: authTokens?.idToken || '',
          accessToken: authTokens?.accessToken || ''
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'โหลดตารางวันขายไม่สำเร็จ');
      setItems(data.items || []);
    } catch (err) {
      setErrorMsg(err.message || 'ไม่สามารถโหลดตารางวันขายได้');
    } finally {
      setLoading(false);
    }
  }, [contract?.id, bearer, authTokens?.idToken, authTokens?.accessToken]);

  useEffect(() => {
    fetchSchedule();
  }, [fetchSchedule]);

  const executeLeaveAction = async (target) => {
    if (!target) return;
    setBusyDate(target.date);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch('/api/line/leave', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {})
        },
        body: JSON.stringify({
          action: target.action,
          contractId: contract.id,
          date: target.date,
          idToken: authTokens?.idToken || '',
          accessToken: authTokens?.accessToken || ''
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'ดำเนินการไม่สำเร็จ');
      setSuccessMsg(data.message || 'บันทึกเรียบร้อยแล้ว');
      setConfirmTarget(null);
      await fetchSchedule();
      onSuccess?.();
    } catch (err) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาด');
    } finally {
      setBusyDate('');
    }
  };

  if (!contract) return null;

  return (
    <div
      className="fixed inset-0 bg-[#22130A]/65 flex items-end sm:items-center justify-center p-2 sm:p-4 z-50"
      role="dialog"
      aria-modal="true"
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div className="lvt-vintage-modal w-full max-w-[420px] max-h-[88dvh] flex flex-col overflow-hidden text-[#2A190E]">
        {/* Header */}
        <div className="bg-gradient-to-b from-[#3A2214] to-[#28160C] text-[#FAF3E3] px-4 py-3.5 border-b-[3px] border-[#C89B4B] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarOff className="w-5 h-5 text-[#F7E3B5] shrink-0" />
            <div className="min-w-0">
              <div className="font-bold text-sm leading-tight truncate">แจ้งลาหยุดล่วงหน้า</div>
              <div className="text-[11px] text-[#F7E3B5] truncate">
                ล็อค {contract.stalls} • {contract.bookingMonth}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-lg bg-white/10 text-white flex items-center justify-center cursor-pointer"
            aria-label="ปิด"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto flex-1 flex flex-col gap-3">
          <div className="px-3 py-2 rounded-xl bg-[#F7E3B5]/70 border border-[#C89B4B] text-xs text-[#4D3012] flex items-start gap-2">
            <Clock className="w-4 h-4 shrink-0 mt-0.5 text-[#7A4B1A]" />
            <span>
              <strong>กติกาการลาหยุด:</strong> แจ้งลาล่วงหน้าได้ถึง <strong>ก่อน 12:00 น. ของวันตลาด</strong> ล็อคในวันนั้นจะถูกปล่อยเป็นล็อคว่างขายรายวันทันที
            </span>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#FCECE9] border border-[#B93824]/40 text-xs font-bold text-[#B93824] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-[#E9F4ED] border border-[#1D5C3B]/40 text-xs font-bold text-[#1D5C3B] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {loading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-[#6B5747]">
              <Loader2 className="w-6 h-6 animate-spin text-[#8A5A2B]" />
              <span>กำลังโหลดตารางวันขาย...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6B5747] bg-[#FCF9F2] rounded-xl border border-[#DDD0B8]">
              ไม่พบวันลงขายที่เหลืออยู่สำหรับรอบเดือนนี้
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {items.map((row) => {
                const isConfirming = confirmTarget?.date === row.date;
                const isBusy = busyDate === row.date;

                return (
                  <div
                    key={row.date}
                    className={`rounded-xl border-[1.5px] p-3 flex flex-col gap-2 ${
                      row.isOnLeave
                        ? 'bg-[#FCECE9]/60 border-[#B93824]/40'
                        : 'bg-[#FCF9F2] border-[#DDD0B8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#2A190E]">{fmtThaiMarketDate(row.date)}</div>
                        <div className="text-xs text-[#6B5747] font-semibold">
                          ล็อค {row.stalls.join(', ')}
                          {row.isOnLeave && (
                            <span className="ml-1.5 text-[#B93824] font-bold">• แจ้งลาแล้ว</span>
                          )}
                        </div>
                      </div>

                      {row.canLeave ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmTarget({ date: row.date, action: 'leave', stalls: row.stalls })}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#B93824] hover:bg-[#992c1b] text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          แจ้งลาหยุด
                        </button>
                      ) : row.canCancelLeave ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmTarget({ date: row.date, action: 'cancel_leave', stalls: row.stalls })}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#3A2214] text-[#FAF3E3] text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          ยกเลิกการลา
                        </button>
                      ) : (
                        <span className="text-[11px] font-bold px-2 py-1 rounded-lg bg-[#EFE6D5] text-[#8C7866] shrink-0">
                          {row.isRebooked
                            ? 'มีรายวันลงแทนแล้ว'
                            : !row.beforeCutoff
                              ? 'เลย 12:00 น. แล้ว'
                              : 'ไม่สามารถแก้ไข'}
                        </span>
                      )}
                    </div>

                    {isConfirming && (
                      <div className="pt-2 border-t border-[#D7C7AC] flex items-center justify-between gap-2 bg-[#FFFDF7] p-2 rounded-lg">
                        <span className="text-xs font-bold text-[#2A190E]">
                          {confirmTarget.action === 'leave'
                            ? 'ยืนยันแจ้งลาและคืนล็อควันนี้?'
                            : 'ยืนยันยกเลิกการลาและกลับมาขาย?'}
                        </span>
                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmTarget(null)}
                            className="min-h-[36px] px-2.5 rounded-lg bg-[#F4EDE0] border border-[#4A3222] text-xs font-bold cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => executeLeaveAction(confirmTarget)}
                            className="min-h-[36px] px-3 rounded-lg bg-[#1D5C3B] text-white text-xs font-bold cursor-pointer flex items-center gap-1"
                          >
                            {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>ยืนยัน</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
