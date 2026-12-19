'use client';

import React, { useMemo, useState } from 'react';
import {
  BellRing, ChevronDown, ChevronUp, Copy, Send, CheckCircle2,
  Phone, RefreshCw, Calendar, Loader2, Check
} from 'lucide-react';
import { useRoom } from '@/context/RoomContext';
import { useAuthAdmin } from '@/context/AuthAdminContext';
import { authFetch } from '@/lib/authFetch';
import {
  EXPIRY_MILESTONES,
  getExpiringContractsSummary,
  formatThaiDate,
  buildExpiryReminderMessage,
  copyTextReliable
} from '@/services/room/roomContractExpiryService';

const MILESTONE_TABS = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 0, label: 'หมดแล้ว' },
  { key: 7, label: '7 วัน' },
  { key: 15, label: '15 วัน' },
  { key: 20, label: '20 วัน' },
  { key: 30, label: '30 วัน' },
  { key: 60, label: '60 วัน' },
  { key: 90, label: '90 วัน' }
];

function getSeverityStyles(severity) {
  switch (severity) {
    case 'expired':
      return { card: 'border-red-300 bg-red-50/70', badge: 'bg-red-700 text-white' };
    case 'critical':
      return { card: 'border-red-200 bg-red-50/40', badge: 'bg-red-600 text-white' };
    case 'high':
      return { card: 'border-orange-200 bg-orange-50/40', badge: 'bg-orange-600 text-white' };
    case 'medium':
      return { card: 'border-amber-200 bg-amber-50/40', badge: 'bg-amber-600 text-white' };
    case 'notice':
      return { card: 'border-amber-200 bg-yellow-50/40', badge: 'bg-amber-500 text-white' };
    default:
      return { card: 'border-sky-200 bg-sky-50/40', badge: 'bg-sky-600 text-white' };
  }
}

export default function RoomExpiryAlertsPanel({ onRenewContract }) {
  const {
    rooms, contracts, contractAlertLogs,
    alertsExpanded, setAlertsExpanded,
    logContractExpiryAlert, unlogContractExpiryAlert, showToast
  } = useRoom();
  const { adminUser } = useAuthAdmin();

  const [selectedMilestone, setSelectedMilestone] = useState('all');
  const [sendingId, setSendingId] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const summary = useMemo(
    () => getExpiringContractsSummary(rooms, contracts, contractAlertLogs),
    [rooms, contracts, contractAlertLogs]
  );

  const filteredAlerts = useMemo(() => {
    if (selectedMilestone === 'all') return summary.alerts;
    return summary.alerts.filter((item) => item.milestone === selectedMilestone);
  }, [summary.alerts, selectedMilestone]);

  if (summary.alerts.length === 0) return null;

  const handleCopyReminder = async (item) => {
    const text = buildExpiryReminderMessage(item);
    const ok = await copyTextReliable(text);
    if (ok) {
      setCopiedId(item.contract.id);
      setTimeout(() => setCopiedId(null), 2500);
      showToast(`คัดลอกข้อความแจ้งเตือนห้อง ${item.room?.room_no || item.contract.room_no} แล้ว พร้อมวางส่งใน LINE OA`, 'คัดลอกสำเร็จ');
    } else {
      showToast('ไม่สามารถคัดลอกข้อความได้', 'ข้อผิดพลาด', true);
    }
  };

  const handleSendLine = async (item) => {
    const cId = item.contract.id;
    setSendingId(cId);
    try {
      const res = await authFetch('/api/room/notify-expiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contractId: cId,
          roomId: item.room?.id || item.contract.room_id || null,
          roomNo: item.room?.room_no || item.contract.room_no,
          contractNo: item.contract.contract_no,
          tenantName: item.contract.tenant_name,
          phone: item.contract.phone,
          endDate: item.contract.end_date,
          daysRemaining: item.daysRemaining,
          milestoneDays: item.milestone
        })
      });
      const data = await res.json();
      if (data.success) {
        try {
          await logContractExpiryAlert({
            contract_id: cId,
            room_id: item.room?.id || null,
            milestone_days: item.milestone,
            channel: 'line',
            notified_by: adminUser?.name || adminUser?.email || 'Admin',
            note: `ส่ง LINE ระยะ ${item.milestone} วัน`
          });
        } catch {
          // Ignore if log table not migrated yet; LINE already sent
        }
        showToast(data.message || 'ส่งแจ้งเตือนทาง LINE เรียบร้อยแล้ว', 'ส่ง LINE สำเร็จ');
      } else {
        showToast(data.error || 'ส่งแจ้งเตือน LINE ไม่สำเร็จ', 'แจ้งเตือน', true);
      }
    } catch (err) {
      showToast(err?.message || 'เชื่อมต่อระบบส่ง LINE ไม่สำเร็จ', 'ข้อผิดพลาด', true);
    } finally {
      setSendingId(null);
    }
  };

  const handleToggleNotified = async (item) => {
    const cId = item.contract.id;
    setTogglingId(cId);
    try {
      if (item.isCurrentMilestoneNotified) {
        await unlogContractExpiryAlert(cId, item.milestone);
        showToast(`ยกเลิกสถานะแจ้งเตือนระยะ ${item.milestone === 0 ? 'หมดสัญญา' : `${item.milestone} วัน`} แล้ว`, 'อัปเดตสำเร็จ');
      } else {
        await logContractExpiryAlert({
          contract_id: cId,
          room_id: item.room?.id || null,
          milestone_days: item.milestone,
          channel: 'manual',
          notified_by: adminUser?.name || adminUser?.email || 'Admin',
          note: `เจ้าหน้าที่แจ้งเตือนผู้เช่าแล้ว (เหลือ ${item.daysRemaining} วัน)`
        });
        showToast(`บันทึกว่าแจ้งเตือนห้อง ${item.room?.room_no || item.contract.room_no} แล้ว`, 'บันทึกสำเร็จ');
      }
    } catch (err) {
      showToast(err?.message || 'บันทึกสถานะไม่สำเร็จ', 'แจ้งเตือน', true);
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <section
      id="room-expiry-alerts-panel"
      className="bg-white rounded-2xl border-2 border-amber-300 shadow-sm overflow-hidden scroll-mt-24"
    >
      {/* Header Bar */}
      <button
        type="button"
        onClick={() => setAlertsExpanded(!alertsExpanded)}
        className="w-full px-4 py-3 bg-gradient-to-r from-amber-50 via-orange-50 to-red-50 border-b border-amber-200 flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${summary.urgentCount > 0 ? 'bg-red-600 text-white animate-pulse' : 'bg-amber-500 text-white'}`}>
            <BellRing className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-black text-sm text-gray-900">
                แจ้งเตือนสัญญาเช่าใกล้หมดอายุ (90 / 60 / 30 / 20 / 15 / 7 วัน)
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-red-600 text-white">
                {summary.alerts.length.toLocaleString()} ห้อง
              </span>
              {summary.unacknowledgedCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-200 text-amber-950">
                  รอแจ้งผู้เช่า {summary.unacknowledgedCount.toLocaleString()} รายการ
                </span>
              )}
            </div>
            <p className="text-[11px] text-gray-600 mt-0.5">
              ติดตามและแจ้งผู้เช่าล่วงหน้าเพื่อวางแผนต่อสัญญาหรือรับมอบห้องคืน
            </p>
          </div>
        </div>
        <div className="p-1.5 rounded-lg bg-white/80 text-gray-700 shrink-0">
          {alertsExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {alertsExpanded && (
        <div className="p-3.5 sm:p-4 space-y-3">
          {/* Milestone Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {MILESTONE_TABS.map((tab) => {
              const count = summary.counts[tab.key] || 0;
              const active = selectedMilestone === tab.key;
              return (
                <button
                  key={String(tab.key)}
                  type="button"
                  onClick={() => setSelectedMilestone(tab.key)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer border ${
                    active
                      ? 'bg-purple-800 text-white border-purple-800 shadow-xs'
                      : count > 0
                      ? 'bg-amber-50 text-amber-950 border-amber-200 hover:bg-amber-100'
                      : 'bg-gray-50 text-gray-400 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {tab.label} ({count.toLocaleString()})
                </button>
              );
            })}
          </div>

          {/* Alert Items */}
          {filteredAlerts.length === 0 ? (
            <div className="py-6 text-center text-xs font-bold text-gray-400 bg-gray-50 rounded-xl border border-dashed border-gray-200">
              ไม่มีสัญญาเช่าในช่วงระยะเวลานี้
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {filteredAlerts.map((item) => {
                const styles = getSeverityStyles(item.severity);
                const roomNo = item.room?.room_no || item.contract.room_no;
                const isSending = sendingId === item.contract.id;
                const isToggling = togglingId === item.contract.id;
                const isCopied = copiedId === item.contract.id;

                return (
                  <div key={item.contract.id} className={`rounded-xl border p-3.5 space-y-2.5 ${styles.card}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-black text-sm text-gray-900">ห้อง {roomNo}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${styles.badge}`}>
                            {item.badgeText}
                          </span>
                          {item.isExactMilestoneDay && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-700 text-white">
                              ครบระยะวันนี้
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-gray-800 mt-1">
                          {item.contract.tenant_name}
                          {item.contract.phone && (
                            <a
                              href={`tel:${item.contract.phone}`}
                              className="ml-2 inline-flex items-center gap-1 text-purple-700 hover:underline font-mono"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{item.contract.phone}</span>
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-[10px] text-gray-500 flex items-center justify-end gap-1">
                          <Calendar className="w-3 h-3" />
                          <span>สิ้นสุดสัญญา</span>
                        </div>
                        <div className="text-xs font-black text-red-700">
                          {formatThaiDate(item.contract.end_date)}
                        </div>
                      </div>
                    </div>

                    {/* 6-Milestone Progress Tracker */}
                    <div className="flex items-center gap-1 flex-wrap text-[10px]">
                      <span className="text-gray-500 font-bold mr-1">รอบเตือน:</span>
                      {EXPIRY_MILESTONES.map((m) => {
                        const reached = item.daysRemaining <= m;
                        const notified = item.notifiedMilestones.has(m);
                        return (
                          <span
                            key={m}
                            className={`px-1.5 py-0.5 rounded font-bold border ${
                              notified
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : reached
                                ? 'bg-amber-200 text-amber-950 border-amber-300'
                                : 'bg-white/70 text-gray-400 border-gray-200'
                            }`}
                          >
                            {m} วัน{notified ? ' ✓' : ''}
                          </span>
                        );
                      })}
                    </div>

                    {/* Action Buttons */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleCopyReminder(item)}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-white hover:bg-gray-100 border border-gray-300 text-gray-800 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{isCopied ? 'คัดลอกแล้ว' : 'คัดลอกข้อความ'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => handleSendLine(item)}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95 disabled:opacity-50"
                      >
                        {isSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>ส่ง LINE</span>
                      </button>

                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={() => handleToggleNotified(item)}
                        className={`min-h-[40px] px-2.5 py-1.5 rounded-lg text-[11px] font-bold border inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95 disabled:opacity-50 ${
                          item.isCurrentMilestoneNotified
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                            : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-50'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{item.isCurrentMilestoneNotified ? 'แจ้งแล้ว ✓' : 'ทำเครื่องหมายแจ้งแล้ว'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRenewContract?.(item.room, item.contract)}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>ต่อสัญญา</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
