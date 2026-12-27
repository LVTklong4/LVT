'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { Store, Home, Package, RefreshCw, FlaskConical, PhoneCall, X } from 'lucide-react';
import LineMonthlyTab from './LineMonthlyTab';
import LineRoomTab from './LineRoomTab';
import LineStorageTab from './LineStorageTab';

export default function LineCustomerHub({
  profile,
  portfolio,
  isTestUser = false,
  initialTab = 'overview',
  onRefresh,
  onSwitchTestPhone,
  refreshing = false
}) {
  const monthly = portfolio?.monthly || [];
  const rooms = portfolio?.rooms || [];
  const storage = portfolio?.storage || [];

  const availableTabs = useMemo(() => {
    const tabs = [];
    if (monthly.length > 0) {
      const debtCount = monthly.filter(m => m.remaining > 0).length;
      tabs.push({ id: 'monthly', label: 'ล็อครายเดือน', count: monthly.length, debtCount, icon: Store, color: 'amber' });
    }
    if (rooms.length > 0) {
      const debtCount = rooms.reduce((s, r) => s + r.invoices.filter(i => i.remaining > 0).length, 0);
      tabs.push({ id: 'room', label: 'ห้องเช่า', count: rooms.length, debtCount, icon: Home, color: 'purple' });
    }
    if (storage.length > 0) {
      const warnCount = storage.filter(s => typeof s.daysLeft === 'number' && s.daysLeft <= 2).length;
      tabs.push({ id: 'storage', label: 'ฝากของ', count: storage.length, debtCount: warnCount, icon: Package, color: 'orange' });
    }
    return tabs;
  }, [monthly, rooms, storage]);

  const [activeTab, setActiveTab] = useState(() => {
    if (availableTabs.some(t => t.id === initialTab)) return initialTab;
    return availableTabs[0]?.id || 'monthly';
  });

  const [showSwitchBox, setShowSwitchBox] = useState(false);
  const [testPhoneInput, setTestPhoneInput] = useState('');
  const [switchLoading, setSwitchLoading] = useState(false);
  const [switchError, setSwitchError] = useState('');

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some(t => t.id === activeTab)) {
      setActiveTab(availableTabs[0].id);
    }
  }, [availableTabs, activeTab]);

  const handleSubmitSwitchPhone = async (e) => {
    e.preventDefault();
    const clean = testPhoneInput.replace(/[^0-9]/g, '');
    if (clean.length < 9) {
      setSwitchError('กรุณากรอกเบอร์มือถือ 10 หลัก');
      return;
    }
    setSwitchLoading(true);
    setSwitchError('');
    try {
      await onSwitchTestPhone(clean);
      setShowSwitchBox(false);
      setTestPhoneInput('');
    } catch (err) {
      setSwitchError(err.message || 'เปลี่ยนเบอร์ทดสอบไม่สำเร็จ');
    } finally {
      setSwitchLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5EFE6] text-[#4A3B32] flex flex-col">
      {/* Top Identity Header */}
      <div className="bg-[#5D4037] text-white px-4 py-3.5 shadow-md sticky top-0 z-20">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {profile?.pictureUrl ? (
              <img
                src={profile.pictureUrl}
                alt="LINE"
                className="w-10 h-10 rounded-full border-2 border-amber-300 object-cover shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-amber-800 border-2 border-amber-300 flex items-center justify-center font-black shrink-0">
                L
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[11px] text-amber-200 font-bold leading-tight">
                ตลาดนัดลาดสวายวินเทจ
              </div>
              <div className="font-extrabold text-sm truncate">
                {portfolio?.customerName || profile?.displayName || 'ผู้ค้าประจำ'}
              </div>
              {profile?.phone && (
                <div className="text-[11px] text-amber-100/80 font-mono">{profile.phone}</div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer active:scale-95"
            aria-label="รีเฟรชข้อมูล"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="max-w-md w-full mx-auto p-4 flex-1 flex flex-col gap-3.5">
        {/* Owner Test-Mode Banner (visible ONLY to LINE_TEST_USER_IDS) */}
        {isTestUser && (
          <div className="bg-amber-100/90 border border-amber-400 rounded-2xl p-3 text-xs text-amber-950 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold flex items-center gap-1.5">
                <FlaskConical className="w-4 h-4 text-amber-800 shrink-0" />
                โหมดทดสอบเฉพาะ LINE ส่วนตัวคุณ
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowSwitchBox(prev => !prev);
                  setSwitchError('');
                }}
                className="min-h-[36px] px-2.5 py-1 rounded-lg bg-amber-800 text-white font-bold text-[11px] cursor-pointer shrink-0"
              >
                {showSwitchBox ? 'ปิด' : 'เปลี่ยนเบอร์ทดสอบ'}
              </button>
            </div>

            {showSwitchBox && (
              <form onSubmit={handleSubmitSwitchPhone} className="flex flex-col gap-2 pt-1 border-t border-amber-300">
                <div className="text-[11px] text-amber-900">
                  ใส่เบอร์จริงของลูกค้าที่มีเฉพาะรายเดือน / ห้องเช่า / หรือมีทั้ง 2 อย่าง เพื่อจำลองมุมมองหน้าจอ (ไม่ส่งข้อความไปหาลูกค้าจริง)
                </div>
                <div className="flex gap-2">
                  <input
                    type="tel"
                    inputMode="tel"
                    maxLength={10}
                    pattern="0[0-9]{9}"
                    placeholder="เช่น 0812345678"
                    value={testPhoneInput}
                    onChange={(e) => setTestPhoneInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-white border border-amber-400 text-base font-bold text-stone-900 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={switchLoading}
                    className="min-h-[44px] px-4 rounded-xl bg-[#5D4037] text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                  >
                    {switchLoading ? 'กำลังสลับ...' : 'สลับเบอร์'}
                  </button>
                </div>
                {switchError && <div className="text-red-700 font-bold text-[11px]">{switchError}</div>}
              </form>
            )}
          </div>
        )}

        {/* Dynamic Category Tabs (shown automatically when customer holds > 1 category) */}
        {availableTabs.length > 1 && (
          <div className="grid gap-1.5 p-1 bg-white rounded-2xl border border-stone-200 shadow-xs" style={{ gridTemplateColumns: `repeat(${availableTabs.length}, minmax(0, 1fr))` }}>
            {availableTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const activeClass =
                tab.color === 'purple'
                  ? 'bg-purple-700 text-white shadow-sm'
                  : tab.color === 'orange'
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'bg-[#8B4513] text-white shadow-sm';

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-extrabold flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                    isActive ? activeClass : 'text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </div>
                  <span className={`text-[10px] font-bold ${isActive ? 'text-white/90' : 'text-stone-400'}`}>
                    {tab.count} รายการ{tab.debtCount > 0 ? ` • ค้าง ${tab.debtCount}` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Empty State if linked phone has no active contracts in any module */}
        {availableTabs.length === 0 ? (
          <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center flex flex-col items-center gap-2">
            <PhoneCall className="w-8 h-8 text-amber-700" />
            <div className="font-extrabold text-sm text-stone-800">
              ยังไม่พบรายการที่เปิดใช้งานในเบอร์ {profile?.phone || '-'}
            </div>
            <p className="text-xs text-stone-500">
              {isTestUser
                ? 'กดปุ่ม "เปลี่ยนเบอร์ทดสอบ" ด้านบน เพื่อลองดูหน้าจอด้วยเบอร์ของลูกค้ารายเดือน หรือผู้เช่าห้องได้เลยครับ'
                : 'หากข้อมูลไม่ถูกต้อง กรุณาติดต่อสำนักงานตลาดนัดลาดสวายวินเทจ'}
            </p>
          </div>
        ) : (
          <>
            {activeTab === 'monthly' && <LineMonthlyTab monthly={monthly} />}
            {activeTab === 'room' && <LineRoomTab rooms={rooms} />}
            {activeTab === 'storage' && <LineStorageTab storage={storage} />}
          </>
        )}
      </div>
    </div>
  );
}
