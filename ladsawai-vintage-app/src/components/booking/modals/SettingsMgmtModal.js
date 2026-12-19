'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useBooking } from '@/context/BookingContext';
import { canManageSettings } from '@/utils/rolePermissions';
import { getReceiptStorageStats, cleanupExpiredReceipts } from '@/services/storage/receiptCleanupService';
import { Settings, Loader2, X, CloudUpload, ExternalLink, Trash2, CheckCircle2, ShieldAlert, Image as ImageIcon } from 'lucide-react';

const EMPTY_FORM = { email: '', name: '', role: 'Admin', employee_id: '', status: 'เปิด' };

export default function SettingsMgmtModal() {
  const {
    adminUser,
    adminForm,
    adminRolesList,
    handleSaveAdminRole,
    handleDeleteAdminRole,
    loadingSettings,
    setAdminForm,
    setShowSettingsMgmtModal,
    showSettingsMgmtModal,
    archiveWebhookUrl,
    setArchiveWebhookUrl,
    archivingMonth,
    archiveSelectedMonth,
    setArchiveSelectedMonth,
    handleArchiveMonthToGoogleSheets,
    showAlert,
    showConfirm
  } = useBooking();

  const [editingOriginalEmail, setEditingOriginalEmail] = useState(null);
  const [savingRole, setSavingRole] = useState(false);
  const [archiveLogs, setArchiveLogs] = useState([]);
  const [receiptStats, setReceiptStats] = useState(null);
  const [cleaningReceipts, setCleaningReceipts] = useState(false);

  const loadMaintenanceMeta = useCallback(async () => {
    try {
      const [{ data: logs }, stats] = await Promise.all([
        supabase
          .from('activity_logs')
          .select('id, timestamp, officer_name, details')
          .eq('action_type', 'สำรองข้อมูล Google Drive')
          .order('timestamp', { ascending: false })
          .limit(24),
        getReceiptStorageStats().catch(() => null)
      ]);
      const parsed = (logs || []).map((row) => {
        let meta = {};
        try { meta = JSON.parse(row.details || '{}'); } catch {}
        return { id: row.id, timestamp: row.timestamp, officer: row.officer_name, ...meta };
      });
      setArchiveLogs(parsed);
      if (stats) setReceiptStats(stats);
    } catch (e) {}
  }, []);

  useEffect(() => {
    if (showSettingsMgmtModal && canManageSettings(adminUser)) {
      loadMaintenanceMeta();
    }
  }, [showSettingsMgmtModal, adminUser, loadMaintenanceMeta]);

  const archivedMonthSet = new Set(archiveLogs.map((a) => a.monthStr).filter(Boolean));

  if (!showSettingsMgmtModal || !canManageSettings(adminUser)) return null;

  const onSubmitAdminRole = async (e) => {
    e.preventDefault();
    const email = String(adminForm.email || '').trim().toLowerCase();
    const name = String(adminForm.name || '').trim();
    if (!email || !email.includes('@')) {
      showAlert('กรุณากรอกอีเมลล็อกอิน Google ให้ถูกต้อง', 'ข้อมูลไม่ครบถ้วน', true);
      return;
    }
    if (!name) {
      showAlert('กรุณากรอกชื่อแอดมิน/ชื่อเล่น', 'ข้อมูลไม่ครบถ้วน', true);
      return;
    }
    setSavingRole(true);
    try {
      const res = await handleSaveAdminRole(email, { ...adminForm, email, name }, editingOriginalEmail);
      if (res?.success) {
        showAlert(`บันทึกสิทธิ์ของ ${name} (${email}) เรียบร้อยแล้ว`, 'บันทึกสำเร็จ');
        setAdminForm(EMPTY_FORM);
        setEditingOriginalEmail(null);
      } else {
        showAlert(res?.error || 'ไม่สามารถบันทึกข้อมูลสิทธิ์แอดมินได้', 'บันทึกไม่สำเร็จ', true);
      }
    } finally {
      setSavingRole(false);
    }
  };

  const onDeleteAdmin = async (item) => {
    const confirmed = await showConfirm({
      title: 'ยืนยันการลบสิทธิ์แอดมิน',
      message: `ต้องการลบบัญชี ${item.name} (${item.email}) ออกจากระบบใช่หรือไม่?`,
      confirmText: 'ลบสิทธิ์',
      isDanger: true
    });
    if (!confirmed) return;
    const res = await handleDeleteAdminRole(item.email);
    if (res?.success) {
      showAlert(`ลบสิทธิ์ของ ${item.email} เรียบร้อยแล้ว`, 'ลบสำเร็จ');
      if (editingOriginalEmail === item.email) {
        setAdminForm(EMPTY_FORM);
        setEditingOriginalEmail(null);
      }
    } else {
      showAlert(res?.error || 'ไม่สามารถลบสิทธิ์ได้', 'เกิดข้อผิดพลาด', true);
    }
  };

  const getRoleLabel = (role) => {
    if (role === 'Super Admin' || role === 'SuperAdmin') return 'ผู้ดูแลสูงสุด';
    if (role === 'Admin') return 'ผู้ดูแลหลัก';
    return 'พนักงาน';
  };

  const getRoleBadgeClass = (role) => {
    if (role === 'Super Admin' || role === 'SuperAdmin') return 'bg-amber-50 text-amber-900 border border-amber-300';
    if (role === 'Admin') return 'bg-red-50 text-red-800 border border-red-200';
    return 'bg-blue-50 text-blue-800 border border-blue-200';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl border-2 border-stone-800 overflow-hidden animate-pop-in flex flex-col max-h-[90vh]">
            <div className="bg-stone-800 text-white px-4 py-3 flex justify-between items-center shrink-0">
              <h3 className="font-bold text-sm flex items-center gap-1.5">⚙️ จัดการสิทธิ์แอดมิน (Admin Roles Settings)</h3>
              <button onClick={() => setShowSettingsMgmtModal(false)} className="text-stone-200 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            
            <div className="p-5 overflow-y-auto flex flex-col md:flex-row gap-5">
              {/* Form panel */}
              <form onSubmit={onSubmitAdminRole} className="flex flex-col gap-3 w-full md:w-80 shrink-0 bg-stone-50 p-4 border border-stone-200 rounded-lg">
                <div className="flex items-center justify-between border-b pb-1">
                  <h4 className="font-bold text-xs text-stone-900">
                    {editingOriginalEmail ? 'แก้ไขสิทธิ์แอดมิน' : 'เพิ่ม/แก้ไข สิทธิ์แอดมิน'}
                  </h4>
                  {editingOriginalEmail && (
                    <button
                      type="button"
                      onClick={() => {
                        setAdminForm(EMPTY_FORM);
                        setEditingOriginalEmail(null);
                      }}
                      className="text-[10px] font-bold text-stone-500 hover:text-stone-800 underline cursor-pointer"
                    >
                      ยกเลิกแก้ไข
                    </button>
                  )}
                </div>
                
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-gray-700">อีเมลล็อกอิน Gmail *</label>
                  <input 
                    type="email" 
                    required
                    value={adminForm.email || ''} 
                    onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
                    placeholder="example@gmail.com"
                    className="p-2 border border-stone-300 rounded text-sm sm:text-xs focus:ring-1 focus:ring-stone-500 bg-white" 
                  />
                </div>
                
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-gray-700">ชื่อแอดมิน/ชื่อเล่น *</label>
                  <input 
                    type="text" 
                    required
                    value={adminForm.name || ''} 
                    onChange={(e) => setAdminForm({ ...adminForm, name: e.target.value })}
                    placeholder="แอดมินกิ๊ก, แอดมินส้ม"
                    className="p-2 border border-stone-300 rounded text-sm sm:text-xs focus:ring-1 focus:ring-stone-500 bg-white" 
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-gray-700">บทบาท</label>
                    <select 
                      value={adminForm.role || 'Admin'} 
                      onChange={(e) => setAdminForm({ ...adminForm, role: e.target.value })}
                      className="p-2 border border-stone-300 rounded text-sm sm:text-xs bg-white focus:outline-none"
                    >
                      <option value="Super Admin">ผู้ดูแลสูงสุด</option>
                      <option value="Admin">ผู้ดูแลหลัก</option>
                      <option value="Staff">พนักงาน</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-gray-700">รหัสพนักงาน</label>
                    <input 
                      type="text" 
                      value={adminForm.employee_id || ''} 
                      onChange={(e) => setAdminForm({ ...adminForm, employee_id: e.target.value })}
                      placeholder="EMP01"
                      className="p-2 border border-stone-300 rounded text-sm sm:text-xs bg-white text-center" 
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-gray-700">สถานะเปิดใช้งาน</label>
                  <select 
                    value={adminForm.status || 'เปิด'} 
                    onChange={(e) => setAdminForm({ ...adminForm, status: e.target.value })}
                    className="p-2 border border-stone-300 rounded text-sm sm:text-xs bg-white focus:outline-none"
                  >
                    <option value="เปิด">เปิดใช้งานปกติ</option>
                    <option value="ปิด">ระงับสิทธิ์ชั่วคราว</option>
                  </select>
                </div>

                <button 
                  type="submit" 
                  disabled={savingRole || loadingSettings}
                  className="w-full mt-2 py-2.5 bg-stone-700 hover:bg-stone-800 disabled:opacity-50 text-white rounded text-xs font-bold transition-all shadow cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {(savingRole || loadingSettings) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{savingRole ? 'กำลังบันทึก...' : (editingOriginalEmail ? 'อัปเดตข้อมูลและสิทธิ์' : 'บันทึกข้อมูลและสิทธิ์')}</span>
                </button>
              </form>

              {/* List panel */}
              <div className="flex-1 flex flex-col min-w-0">
                <h4 className="font-bold text-xs text-gray-800 border-b pb-1.5 mb-2 flex justify-between items-center">
                  <span>ผู้มีสิทธิ์เข้าระบบทั้งหมด ({adminRolesList.length} บัญชี)</span>
                  {loadingSettings && <Loader2 className="w-4 h-4 text-stone-800 animate-spin" />}
                </h4>
                
                <div className="overflow-x-auto border rounded-lg max-h-[50vh]">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-stone-50 text-stone-900 border-b font-bold">
                      <tr>
                        <th className="p-2">รหัสพนักงาน</th>
                        <th className="p-2">ชื่อผู้ใช้</th>
                        <th className="p-2">อีเมลล็อกอิน</th>
                        <th className="p-2">บทบาท</th>
                        <th className="p-2">สถานะ</th>
                        <th className="p-2 text-center">จัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y bg-white">
                      {adminRolesList.map((item) => (
                        <tr key={item.email} className="hover:bg-stone-50/30">
                          <td className="p-2 font-mono font-bold text-gray-600">{item.employee_id || '-'}</td>
                          <td className="p-2 font-bold text-stone-900">{item.name}</td>
                          <td className="p-2 font-semibold text-gray-500">{item.email}</td>
                          <td className="p-2">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${getRoleBadgeClass(item.role)}`}>
                              {getRoleLabel(item.role)}
                            </span>
                          </td>
                          <td className="p-2">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              item.status === 'เปิด' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                            }`}>
                              {item.status === 'เปิด' ? 'เปิดใช้งาน' : 'ปิดการใช้งาน'}
                            </span>
                          </td>
                          <td className="p-2 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button 
                                type="button"
                                onClick={() => {
                                  setAdminForm({
                                    email: item.email || '',
                                    name: item.name || '',
                                    role: item.role || 'Admin',
                                    employee_id: item.employee_id || '',
                                    status: item.status || 'เปิด'
                                  });
                                  setEditingOriginalEmail(item.email);
                                }}
                                className="px-2 py-1 bg-stone-100 text-stone-700 border border-stone-200 rounded text-[10px] font-bold hover:bg-stone-200 cursor-pointer"
                              >
                                แก้ไข
                              </button>
                              {item.email?.toLowerCase() !== adminUser?.email?.toLowerCase() && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteAdmin(item)}
                                  className="px-1.5 py-1 bg-red-50 text-red-700 border border-red-200 rounded text-[10px] font-bold hover:bg-red-100 cursor-pointer"
                                  title="ลบสิทธิ์บัญชีนี้"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Google Drive / Sheets Archiving Section */}
            <div className="bg-blue-50/70 border-t-2 border-blue-300 p-4 shrink-0 flex flex-col gap-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5 text-left">
                  <span className="font-black text-xs text-blue-950 flex items-center gap-1.5">
                    📦 จัดเก็บประวัติข้อมูลเข้า Google Sheets (Google Drive Archive)
                  </span>
                  <span className="text-[11px] text-blue-900 font-medium">
                    สร้างไฟล์ Google Sheets สรุปข้อมูลการจอง รายเดือน และบัญชีแยกตามเดือน ส่งตรงเข้าโฟลเดอร์ Google Drive อัตโนมัติ
                  </span>
                </div>
                <a
                  href="https://drive.google.com/drive/folders/1kmBElcZAAX0UbQ61cI3fbgbJHHzi6eXu"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-blue-300 hover:bg-blue-100/70 text-blue-900 rounded-lg text-xs font-bold shadow-2xs transition-all w-fit cursor-pointer shrink-0"
                >
                  <span>📂 เปิดโฟลเดอร์ Google Drive</span>
                  <ExternalLink className="w-3.5 h-3.5 text-blue-700" />
                </a>
              </div>

              {/* Webhook Configuration & Archive Actions Card */}
              <div className="bg-white p-3.5 rounded-xl border border-blue-200 flex flex-col gap-3 shadow-xs">
                {/* Row 1: Webhook URL Input & Save */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <label className="text-xs font-bold text-gray-700 shrink-0 flex items-center gap-1">
                    <span>Webhook URL:</span>
                  </label>
                  <div className="flex-1 flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="วาง Google Apps Script Webhook URL (เช่น https://script.google.com/macros/s/.../exec)"
                      value={archiveWebhookUrl}
                      onChange={(e) => {
                        setArchiveWebhookUrl(e.target.value);
                        if (typeof window !== 'undefined') {
                          localStorage.setItem('lvt_archive_webhook_url', e.target.value);
                        }
                      }}
                      className="flex-1 p-2 border border-gray-300 rounded-lg text-xs font-mono text-gray-800 bg-gray-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof window !== 'undefined') {
                          localStorage.setItem('lvt_archive_webhook_url', archiveWebhookUrl);
                          showAlert('บันทึก Google Apps Script Webhook URL สำเร็จเรียบร้อย', 'บันทึกสำเร็จ');
                        }
                      }}
                      className="px-3 py-2 bg-stone-800 hover:bg-stone-900 active:scale-95 text-white rounded-lg text-xs font-bold shrink-0 cursor-pointer shadow-xs transition-all"
                    >
                      บันทึก URL
                    </button>
                  </div>
                </div>

                {/* Row 2: Month Selector & Action Buttons */}
                <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-2.5 border-t border-gray-100">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-gray-700 shrink-0">เลือกรอบเดือนที่ต้องการจัดเก็บ:</span>
                    <select
                      value={archiveSelectedMonth}
                      onChange={(e) => setArchiveSelectedMonth(e.target.value)}
                      className="p-1.5 px-2.5 border border-blue-300 rounded-lg bg-blue-50/60 text-xs font-bold text-blue-950 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      {(() => {
                        const thaiMonths = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
                        const endYear = new Date().getFullYear() + 1;
                        const opts = [];
                        for (let y = 2026; y <= endYear; y++) {
                          for (let m = 0; m < 12; m++) {
                            const val = `${y}-${String(m + 1).padStart(2, '0')}`;
                            const doneTag = archivedMonthSet.has(val) ? ' ✓ สำรองแล้ว' : '';
                            opts.push(<option key={val} value={val}>{thaiMonths[m]} {y + 543} ({val}){doneTag}</option>);
                          }
                        }
                        return opts;
                      })()}
                    </select>
                  </div>

                  <div className="flex items-center gap-2 justify-end">
                    {/* Backup Only */}
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await handleArchiveMonthToGoogleSheets(archiveSelectedMonth, false);
                        if (res?.success) loadMaintenanceMeta();
                      }}
                      disabled={archivingMonth}
                      className="px-4 py-2 bg-blue-700 hover:bg-blue-800 active:scale-95 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      title="สำรองข้อมูลรอบเดือนที่เลือกไปสร้าง Google Sheet ใน Google Drive"
                    >
                      {archivingMonth ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
                      <span>{archivingMonth ? 'กำลังสำรองข้อมูล...' : '📤 สำรองเข้า Google Sheet'}</span>
                    </button>

                    {/* Backup and Purge from Supabase */}
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await handleArchiveMonthToGoogleSheets(archiveSelectedMonth, true);
                        if (res?.success) loadMaintenanceMeta();
                      }}
                      disabled={archivingMonth}
                      className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 active:scale-95 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      title="สำรองข้อมูลเข้า Google Drive และล้างข้อมูลรายวันของเดือนนี้ออกจากฐานข้อมูลสดเพื่อประหยัดพื้นที่"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>สำรอง & ล้างฐานข้อมูลสด</span>
                    </button>
                  </div>
                </div>

                {/* Archive History Log */}
                {archiveLogs.length > 0 && (
                  <div className="pt-2.5 border-t border-gray-100 flex flex-col gap-1.5">
                    <span className="text-[11px] font-extrabold text-blue-950">ประวัติรอบเดือนที่สำรองเข้า Google Drive แล้ว:</span>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                      {archiveLogs.map((log) => (
                        <div key={log.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-bold text-blue-900">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span>{log.monthThai || log.monthStr}</span>
                          {log.purged && <span className="px-1.5 py-0.2 bg-rose-100 text-rose-700 rounded-full text-[9px]">ล้างสดแล้ว</span>}
                          {log.fileUrl && (
                            <a href={log.fileUrl} target="_blank" rel="noreferrer" className="text-blue-700 underline hover:text-blue-950">
                              เปิดไฟล์
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Receipt Storage Retention Cleanup Bar */}
                <div className="pt-2.5 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-[11px] text-gray-700 flex items-center gap-1.5 flex-wrap">
                    <ImageIcon className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span className="font-bold text-gray-800">รูปใบเสร็จมือถือใน Storage:</span>
                    {receiptStats ? (
                      <span>
                        ทั้งหมด <strong>{receiptStats.total.toLocaleString()}</strong> รูป
                        (รายวัน {receiptStats.daily.toLocaleString()} • รายเดือน {receiptStats.monthly.toLocaleString()} • ห้องเช่า {receiptStats.room.toLocaleString()})
                      </span>
                    ) : (
                      <span className="text-gray-400">กำลังตรวจสอบ...</span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={cleaningReceipts}
                    onClick={async () => {
                      setCleaningReceipts(true);
                      try {
                        const res = await cleanupExpiredReceipts();
                        await loadMaintenanceMeta();
                        showAlert(
                          `ล้างรูปใบเสร็จที่ครบกำหนดแล้ว ${res.deletedCount.toLocaleString()} รูป (คงเหลือ ${res.keptCount.toLocaleString()} รูป — รายวันล่วงหน้าและบิลยังไม่ครบกำหนดยังอยู่ครบ)`,
                          'ล้างรูปใบเสร็จสำเร็จ'
                        );
                      } catch (err) {
                        showAlert('ล้างรูปใบเสร็จไม่สำเร็จ: ' + (err?.message || err), 'ข้อผิดพลาด', true);
                      } finally {
                        setCleaningReceipts(false);
                      }
                    }}
                    className="px-3 py-1.5 bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    title="ลบเฉพาะรูปภาพใบเสร็จที่ครบกำหนด (รายวันหลังปิดยอด / รายเดือนเกิน 90 วัน / ห้องเช่าเกิน 1 ปี) ไม่ลบข้อมูลในฐานข้อมูล"
                  >
                    {cleaningReceipts ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    <span>ล้างรูปใบเสร็จครบกำหนด</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
  );
}
