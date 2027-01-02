'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Link2,
  Copy,
  Check,
  ExternalLink,
  Unlink,
  Clock,
  ShieldCheck,
  Loader2,
  AlertCircle,
  CheckCircle2,
  MessageSquare
} from 'lucide-react';
import { authFetch } from '@/lib/authFetch';

/**
 * Reusable Staff Modal to generate a 1-time 30-minute LINE Member Invite Link
 * (with Thailand PDPA verification) or unlink a customer's LINE account on device switch / wrong tap.
 * Works cleanly on both PC and Mobile.
 */
export default function LineInviteLinkModal({ isOpen, onClose, customer }) {
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [busy, setBusy] = useState(false);
  const [binding, setBinding] = useState(null);
  const [invitePack, setInvitePack] = useState(null); // { inviteUrl, copyText, expiresAt }
  const [copiedKey, setCopiedKey] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const phone = String(customer?.phone || '').replace(/[^0-9]/g, '');
  const customerName = customer?.booker_name || customer?.customerName || customer?.tenant_name || 'ผู้ค้า';

  const loadStatus = useCallback(async () => {
    if (!phone || phone.length < 9) {
      setBinding(null);
      return;
    }
    setLoadingStatus(true);
    setErrorMsg('');
    try {
      const res = await authFetch(`/api/line/invite?phone=${encodeURIComponent(phone)}`);
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setBinding(json.binding || { isBound: false });
      }
    } catch (_) {
      // ignore non-critical status load error
    } finally {
      setLoadingStatus(false);
    }
  }, [phone]);

  useEffect(() => {
    if (isOpen && customer) {
      setInvitePack(null);
      setCopiedKey('');
      setErrorMsg('');
      setSuccessMsg('');
      loadStatus();
    }
  }, [isOpen, customer, loadStatus]);

  if (!isOpen || !customer) return null;

  const copyTextToClipboard = async (text, key) => {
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
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 2500);
  };

  const handleGenerateInvite = async () => {
    if (!phone || phone.length < 9) {
      setErrorMsg('กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลักของผู้ค้าในรายการเช่าล็อครายเดือนก่อนสร้างลิงก์ผูก LINE');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await authFetch('/api/line/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_invite',
          phone,
          customerName,
          contractId: customer.id || null,
          targetType: customer.targetType || 'monthly'
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'สร้างลิงก์ผูกบัญชี LINE ไม่สำเร็จ');
      }
      setInvitePack({
        inviteUrl: json.inviteUrl,
        copyText: json.copyText,
        expiresAt: json.expiresAt
      });
      setSuccessMsg('สร้างลิงก์ใช้ครั้งเดียว (30 นาที) เรียบร้อยแล้ว นำไปวางส่งในแชท LINE OA ได้เลย (ฟรี 0 โควตา)');
    } catch (err) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาด');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlinkLine = async () => {
    if (!phone) return;
    const confirmed = window.confirm(
      `ยืนยันปลดผูกบัญชี LINE ของคุณ "${customerName}" (${phone}) หรือไม่?\n\nระบบจะถอดเมนูสมาชิกกลับเป็นลูกค้าทั่วไป และสามารถสร้างลิงก์ผูกบัญชีใหม่ให้เจ้าของเครื่องตัวจริงได้ทันที`
    );
    if (!confirmed) return;

    setBusy(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await authFetch(`/api/line/invite?phone=${encodeURIComponent(phone)}&reason=${encodeURIComponent('เจ้าหน้าที่ปลดผูกบัญชี (เปลี่ยนเครื่อง/เปลี่ยนบัญชี)')}`, {
        method: 'DELETE'
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'ปลดผูกบัญชี LINE ไม่สำเร็จ');
      }
      setBinding({ isBound: false });
      setInvitePack(null);
      setSuccessMsg(json.message || 'ปลดผูกบัญชี LINE เรียบร้อยแล้ว');
    } catch (err) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาด');
    } finally {
      setBusy(false);
    }
  };

  const expiresTimeLabel = invitePack?.expiresAt
    ? new Date(invitePack.expiresAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })
    : '';

  return (
    <div
      className="fixed inset-0 z-[220] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-[#FFFDF9] border-t-2 sm:border-2 border-[#06C755] rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-md overflow-hidden text-[#3E2723] max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="px-4 py-3.5 bg-emerald-900 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#06C755] text-white flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black leading-tight truncate">ลิงก์ผูก LINE สมาชิก &amp; PDPA</h3>
              <p className="text-[11px] text-emerald-100 truncate">
                {customerName} • {phone || 'ยังไม่ระบุเบอร์โทร'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 text-white cursor-pointer shrink-0"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 flex flex-col gap-3 overflow-y-auto">
          {/* Current LINE Binding Status */}
          <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 flex flex-col gap-2">
            <div className="text-[11px] font-bold text-stone-500">สถานะการผูกบัญชี LINE ปัจจุบัน</div>
            {loadingStatus ? (
              <div className="flex items-center gap-2 text-xs text-stone-500 font-bold">
                <Loader2 className="w-4 h-4 animate-spin" /> กำลังตรวจสอบ...
              </div>
            ) : binding?.isBound ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-black text-emerald-900 truncate">
                        ผูกแล้ว: {binding.displayName}
                      </div>
                      {binding.pdpaAcceptedAt && (
                        <div className="text-[10.5px] text-emerald-700 flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" />
                          <span>ยืนยัน PDPA แล้ว ({new Date(binding.pdpaAcceptedAt).toLocaleDateString('th-TH')})</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleUnlinkLine}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    <span>ปลดผูก LINE</span>
                  </button>
                </div>
                <p className="text-[10.5px] text-stone-500">
                  *กรณีเปลี่ยนเครื่องหรือญาติเผลอกดผูกแทน ให้กด <strong>ปลดผูก LINE</strong> ก่อน แล้วออกลิงก์ใหม่ให้เจ้าของล็อคตัวจริง
                </p>
              </div>
            ) : (
              <div className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>ยังไม่ได้ผูกบัญชี LINE สมาชิก</span>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Generate 30-Minute One-Time Link Button */}
          <button
            type="button"
            disabled={busy || !phone || phone.length < 9}
            onClick={handleGenerateInvite}
            className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-[#06C755] hover:bg-[#05b24c] text-white font-black text-xs shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
            <span>{invitePack ? 'สร้างลิงก์ใหม่ (ยกเลิกลิงก์เก่าอัตโนมัติ)' : 'สร้างลิงก์ผูก LINE (ใช้ครั้งเดียว 30 นาที)'}</span>
          </button>

          {/* Generated One-Time Link & Copy Box */}
          {invitePack && (
            <div className="p-3 rounded-xl bg-emerald-50/80 border-2 border-emerald-300 flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-emerald-900">
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> ใช้ได้ครั้งเดียว หมดอายุ {expiresTimeLabel} น.
                </span>
                <span className="text-emerald-700">ฟรี 0 โควตา</span>
              </div>

              <pre className="text-[11px] whitespace-pre-wrap break-all font-sans bg-white border border-emerald-200 rounded-lg p-2.5 text-stone-800 max-h-40 overflow-y-auto">
                {invitePack.copyText}
              </pre>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => copyTextToClipboard(invitePack.copyText, 'full')}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'full' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedKey === 'full' ? 'คัดลอกข้อความแล้ว ✓' : 'คัดลอกข้อความ + ลิงก์'}</span>
                </button>
                <a
                  href="https://chat.line.biz/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-400 text-xs font-extrabold flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>เปิดแชท LINE OA</span>
                </a>
              </div>
            </div>
          )}

          <p className="text-[11px] text-stone-500 leading-relaxed">
            * เมื่อลูกค้าแตะลิงก์จากแอป LINE จะเห็นรายละเอียดการเช่าล็อครายเดือนทั้งหมดภายใต้เบอร์นี้ พร้อมประกาศ PDPA ตลาดนัดลาดสวายวินเทจ พอกดยืนยันระบบจะผูกบัญชี ปิดลิงก์ทันที และสลับ Rich Menu เป็นชุดสมาชิกอัตโนมัติ
          </p>
        </div>
      </div>
    </div>
  );
}
