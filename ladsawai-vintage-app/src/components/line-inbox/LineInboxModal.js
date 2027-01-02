'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { X, RefreshCw, MessageSquare, Receipt, FileX, UserX, Loader2, CheckCircle2, AlertCircle, Copy, Check, ExternalLink } from 'lucide-react';
import { authFetch } from '@/lib/authFetch';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { monthNamesFull } from '@/utils/thaiDateHelper';
import LineInboxSlipsTab from './LineInboxSlipsTab';
import LineInboxNonRenewalTab from './LineInboxNonRenewalTab';
import LineInboxUnconfirmedTab from './LineInboxUnconfirmedTab';

function buildRecentMonthOptions() {
  const now = new Date();
  const list = [];
  for (let offset = -2; offset <= 1; offset++) {
    const dt = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = `${monthNamesFull[dt.getMonth()]} ${dt.getFullYear() + 543}`;
    list.push({ key, label });
  }
  return list;
}

export default function LineInboxModal({ isOpen, onClose, onDataMutated }) {
  const { adminUser } = useAuthAdmin();
  const monthOptions = useMemo(() => buildRecentMonthOptions(), []);
  const defaultMonthKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const [selectedMonth, setSelectedMonth] = useState(defaultMonthKey);
  const [activeTab, setActiveTab] = useState('slips'); // slips | non_renewals | unconfirmed
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [data, setData] = useState(null);
  const [feedback, setFeedback] = useState(null); // { type: 'ok'|'err', text }
  const [replyPack, setReplyPack] = useState(null); // { text, lineDisplayName, customerName }
  const [copiedReply, setCopiedReply] = useState(false);

  const handleCopyReplyText = async (text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (_) {}
      document.body.removeChild(ta);
    }
    setCopiedReply(true);
    setReplyPack(null);
    showToast('ok', 'คัดลอกข้อความแจ้งลูกค้าเรียบร้อยแล้ว พร้อมนำไปวางในแชท LINE OA');
  };

  const showToast = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4500);
  };

  const loadInbox = useCallback(async (month = selectedMonth) => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/line/inbox?month=${encodeURIComponent(month)}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'โหลดข้อมูลไม่สำเร็จ');
      setData(json);
    } catch (err) {
      showToast('err', err.message || 'ไม่สามารถเชื่อมต่อศูนย์รับเรื่อง LINE ได้');
    } finally {
      setLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    if (isOpen && adminUser) {
      loadInbox(selectedMonth);
    }
  }, [isOpen, adminUser, selectedMonth, loadInbox]);

  const runAction = async (idForBusy, payload) => {
    setBusyId(idForBusy);
    try {
      const res = await authFetch('/api/line/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'ดำเนินการไม่สำเร็จ');
      showToast('ok', json.message || 'ดำเนินการเรียบร้อยแล้ว');
      if (json.copyReplyText) {
        setReplyPack({
          text: json.copyReplyText,
          lineDisplayName: json.lineDisplayName || '',
          customerName: json.customerName || ''
        });
        setCopiedReply(false);
      }
      await loadInbox(selectedMonth);
      onDataMutated?.();
    } catch (err) {
      showToast('err', err.message || 'เกิดข้อผิดพลาด');
    } finally {
      setBusyId('');
    }
  };

  if (!isOpen || !adminUser) return null;

  const counts = data?.counts || { pendingSlips: 0, pendingNonRenewals: 0, unconfirmedRenewals: 0 };

  return (
    <div
      className="fixed inset-0 z-[190] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-[#FFFDF9] border-2 border-[#8B4513] rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden text-[#4A3B32]">
        {/* Header */}
        <div className="px-4 py-3 sm:px-6 bg-[#FAEBD7] border-b-2 border-[#8B4513]/20 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#06C755] text-white flex items-center justify-center shadow-sm shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-[#3E2723] leading-tight">
                ศูนย์รับเรื่องจาก LINE &amp; ตรวจการต่อล็อค
              </h2>
              <p className="text-xs text-stone-600 font-medium">
                ตรวจสลิปอนุมัติ 1 คลิก • ปิดคำร้องไม่ต่อล็อค • รีเช็กผู้ค้ายังไม่ต่อล็อค
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="min-h-[40px] px-2.5 py-1 rounded-xl bg-white border border-[#8B4513]/30 text-base sm:text-xs font-bold text-stone-800 cursor-pointer"
            >
              {monthOptions.map(m => (
                <option key={m.key} value={m.key}>รอบ {m.label}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => loadInbox(selectedMonth)}
              disabled={loading}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white border border-stone-300 text-stone-700 hover:bg-stone-100 flex items-center justify-center cursor-pointer"
              aria-label="รีเฟรช"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white border border-stone-300 text-stone-600 hover:bg-stone-100 flex items-center justify-center cursor-pointer"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="px-3 py-2 sm:px-6 bg-[#F5E6D3]/50 border-b border-[#8B4513]/15 flex flex-wrap gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('slips')}
            className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
              activeTab === 'slips'
                ? 'bg-[#06C755] text-white shadow-sm'
                : 'bg-white text-stone-700 border border-stone-200'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>รอตรวจสลิป</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
              activeTab === 'slips' ? 'bg-white/25 text-white' : (counts.pendingSlips > 0 ? 'bg-red-600 text-white' : 'bg-stone-100 text-stone-600')
            }`}>
              {counts.pendingSlips}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('non_renewals')}
            className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
              activeTab === 'non_renewals'
                ? 'bg-red-700 text-white shadow-sm'
                : 'bg-white text-stone-700 border border-stone-200'
            }`}
          >
            <FileX className="w-4 h-4" />
            <span>คำร้องไม่ต่อล็อค</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
              activeTab === 'non_renewals' ? 'bg-white/25 text-white' : (counts.pendingNonRenewals > 0 ? 'bg-red-600 text-white' : 'bg-stone-100 text-stone-600')
            }`}>
              {counts.pendingNonRenewals}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('unconfirmed')}
            className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
              activeTab === 'unconfirmed'
                ? 'bg-[#8B4513] text-white shadow-sm'
                : 'bg-white text-stone-700 border border-stone-200'
            }`}
          >
            <UserX className="w-4 h-4" />
            <span>ยังไม่ต่อล็อค</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
              activeTab === 'unconfirmed' ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-900'
            }`}>
              {counts.unconfirmedRenewals}
            </span>
          </button>
        </div>

        {/* Inline Toast Banner */}
        {feedback && (
          <div
            className={`mx-4 sm:mx-6 mt-3 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border shrink-0 ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-red-50 border-red-300 text-red-800'
            }`}
          >
            {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* 0-Quota Copy Reply + Open LINE OA Chat Pack */}
        {replyPack && (
          <div className="mx-4 sm:mx-6 mt-2.5 p-3 rounded-xl bg-emerald-50/90 border-2 border-emerald-300 flex flex-col gap-2 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-emerald-950 flex flex-wrap items-center gap-2">
                <span>พร้อมส่งแจ้งลูกค้าในแชท 1:1 (ฟรี 0 โควตา)</span>
                {(replyPack.lineDisplayName || replyPack.customerName) && (
                  <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-300 text-[11px] font-bold text-emerald-900">
                    ชื่อ LINE: {replyPack.lineDisplayName || replyPack.customerName}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setReplyPack(null)}
                className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-800 cursor-pointer"
                aria-label="ปิดแถบคัดลอก"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="text-[11px] whitespace-pre-wrap font-sans bg-white border border-emerald-200 rounded-lg p-2.5 text-stone-800 max-h-28 overflow-y-auto">
              {replyPack.text}
            </pre>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleCopyReplyText(replyPack.text)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                {copiedReply ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedReply ? 'คัดลอกข้อความ + ลิงก์ดูตั๋วแล้ว ✓' : 'คัดลอกข้อความ + ลิงก์ดูตั๋ว'}</span>
              </button>
              <a
                href="https://chat.line.biz/"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-400 text-xs font-extrabold flex items-center gap-1.5"
              >
                <ExternalLink className="w-4 h-4" />
                <span>เปิดแชท LINE OA</span>
              </a>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 bg-stone-50">
          {loading && !data ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-stone-500 text-xs font-bold">
              <Loader2 className="w-7 h-7 animate-spin text-[#8B4513]" />
              <span>กำลังโหลดข้อมูลศูนย์รับเรื่องจาก LINE...</span>
            </div>
          ) : (
            <>
              {activeTab === 'slips' && (
                <LineInboxSlipsTab
                  slips={data?.slips || []}
                  busyId={busyId}
                  onApprove={(submissionId, approvedAmount) =>
                    runAction(submissionId, { action: 'approve_slip', submissionId, approvedAmount })
                  }
                  onReject={(submissionId, rejectReason) =>
                    runAction(submissionId, { action: 'reject_slip', submissionId, rejectReason })
                  }
                />
              )}

              {activeTab === 'non_renewals' && (
                <LineInboxNonRenewalTab
                  requests={data?.nonRenewals || []}
                  busyId={busyId}
                  onConfirm={(requestId) =>
                    runAction(requestId, { action: 'confirm_non_renewal', requestId })
                  }
                  onCancel={(requestId) =>
                    runAction(requestId, { action: 'cancel_non_renewal', requestId })
                  }
                />
              )}

              {activeTab === 'unconfirmed' && (
                <LineInboxUnconfirmedTab
                  items={data?.unconfirmedRenewals || []}
                  nextMonthLabel={data?.nextMonthLabel || ''}
                  busyId={busyId}
                  onRelease={(contractId, nextContractId) =>
                    runAction(contractId, {
                      action: 'release_unconfirmed_next_month',
                      contractId,
                      nextContractId
                    })
                  }
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
