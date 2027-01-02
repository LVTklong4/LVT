'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Store, Home, Package, RefreshCw, FlaskConical, PhoneCall } from 'lucide-react';
import LineMonthlyTab from './LineMonthlyTab';
import LineRoomTab from './LineRoomTab';
import LineStorageTab from './LineStorageTab';
import LineLeaveModal from './LineLeaveModal';
import LineNonRenewalModal from './LineNonRenewalModal';
import LineSlipSubmitModal from './LineSlipSubmitModal';
import LineQuickActionPickerModal, {
  getEligibleLeaveContracts,
  buildPayableItems
} from './LineQuickActionPickerModal';
import './lineVintageStyles.css';

const SLIP_MODAL_SESSION_KEY = 'lvt_line_open_slip_modal';

export default function LineCustomerHub({
  profile,
  portfolio,
  authTokens,
  isTestUser = false,
  initialTab = 'overview',
  initialAction = '',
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
      tabs.push({ id: 'monthly', label: 'ล็อครายเดือน', count: monthly.length, debtCount, icon: Store, color: 'espresso' });
    }
    if (rooms.length > 0) {
      const debtCount = rooms.reduce((s, r) => s + r.invoices.filter(i => i.remaining > 0).length, 0);
      tabs.push({ id: 'room', label: 'ห้องเช่า', count: rooms.length, debtCount, icon: Home, color: 'plum' });
    }
    if (storage.length > 0) {
      const warnCount = storage.filter(s => typeof s.daysLeft === 'number' && s.daysLeft <= 2).length;
      tabs.push({ id: 'storage', label: 'ฝากของ', count: storage.length, debtCount: warnCount, icon: Package, color: 'terracotta' });
    }
    return tabs;
  }, [monthly, rooms, storage]);

  const [activeTab, setActiveTab] = useState(() => {
    if (availableTabs.some(t => t.id === initialTab)) return initialTab;
    return availableTabs[0]?.id || 'monthly';
  });

  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [testPhoneInput, setTestPhoneInput] = useState('');
  const [switchLoading, setSwitchLoading] = useState(false);
  const [switchError, setSwitchError] = useState('');
  const [leaveContract, setLeaveContract] = useState(null);
  const [nonRenewalContract, setNonRenewalContract] = useState(null);
  const [quickPicker, setQuickPicker] = useState(null); // { mode: 'leave'|'pay', options: [] }
  const handledActionRef = useRef(false);
  const [slipModalConfig, setSlipModalConfig] = useState(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = sessionStorage.getItem(SLIP_MODAL_SESSION_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch (_) {
      return null;
    }
  });

  const handleOpenSlipModal = (cfg) => {
    setSlipModalConfig(cfg);
    try {
      if (cfg) sessionStorage.setItem(SLIP_MODAL_SESSION_KEY, JSON.stringify(cfg));
      else sessionStorage.removeItem(SLIP_MODAL_SESSION_KEY);
    } catch (_) {}
  };

  const handleCloseSlipModal = () => {
    setSlipModalConfig(null);
    try { sessionStorage.removeItem(SLIP_MODAL_SESSION_KEY); } catch (_) {}
  };

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some(t => t.id === activeTab)) {
      setActiveTab(availableTabs[0].id);
    }
  }, [availableTabs, activeTab]);

  // Smart Auto-Open from Rich Menu direct actions (?action=leave or ?action=pay)
  useEffect(() => {
    if (!initialAction || handledActionRef.current || !portfolio) return;
    handledActionRef.current = true;

    // Strip ?action=... from URL cleanly so refresh/close won't re-trigger
    try {
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('action');
        window.history.replaceState({}, '', url.toString());
      }
    } catch (_) {}

    if (initialAction === 'leave') {
      const eligible = getEligibleLeaveContracts(monthly);
      if (eligible.length === 1) {
        setLeaveContract(eligible[0]);
      } else if (eligible.length > 1) {
        setQuickPicker({
          mode: 'leave',
          options: eligible.map(c => ({
            key: `leave-${c.id}`,
            badge: c.bookingMonth,
            badgeColor: 'bg-[#3A2214] text-[#FAF3E3]',
            icon: Store,
            title: `ล็อค ${c.stalls}`,
            subtitle: c.product || '-',
            contract: c
          }))
        });
      }
    } else if (initialAction === 'pay') {
      const payables = buildPayableItems(portfolio);
      if (payables.length === 1) {
        handleOpenSlipModal(payables[0].slipConfig);
      } else if (payables.length > 1) {
        setQuickPicker({
          mode: 'pay',
          options: payables
        });
      }
    }
  }, [initialAction, portfolio, monthly]);

  const handleOpenSwitchModal = () => {
    setTestPhoneInput(profile?.phone || '');
    setSwitchError('');
    setShowPhoneModal(true);
  };

  const handleSubmitSwitchPhone = async (e) => {
    e.preventDefault();
    const clean = testPhoneInput.replace(/[^0-9]/g, '');
    if (clean.length < 9) {
      setSwitchError('กรุณากรอกเบอร์มือถือ 10 หลักให้ถูกต้อง');
      return;
    }
    setSwitchLoading(true);
    setSwitchError('');
    try {
      await onSwitchTestPhone(clean);
      setShowPhoneModal(false);
      setTestPhoneInput('');
    } catch (err) {
      setSwitchError(err.message || 'เปลี่ยนเบอร์ทดสอบไม่สำเร็จ');
    } finally {
      setSwitchLoading(false);
    }
  };

  const displayName = portfolio?.customerName || profile?.displayName || 'ผู้ค้าประจำ';
  const initialChar = displayName.trim().charAt(0) || 'L';

  return (
    <div className="lvt-vintage-page">
      <div className="lvt-vintage-shell">
        {/* 1. Vintage Espresso & Brass Header */}
        <header className="lvt-vintage-header">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {profile?.pictureUrl ? (
                <img
                  src={profile.pictureUrl}
                  alt="LINE"
                  className="w-12 h-12 rounded-full border-[2.5px] border-[#C89B4B] object-cover shrink-0 shadow-md"
                />
              ) : (
                <div className="w-12 h-12 rounded-full border-[2.5px] border-[#C89B4B] bg-[#5B3C26] text-[#F7E3B5] flex items-center justify-center font-bold text-lg shrink-0 shadow-md">
                  {initialChar}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-[12px] font-semibold text-[#F7E3B5] tracking-wide">
                  ตลาดนัดลาดสวายวินเทจ
                </div>
                <div className="text-[17px] font-bold text-white leading-tight truncate">
                  {displayName}
                </div>
                {profile?.phone && (
                  <div className="text-[13px] text-[#E3D3BA] tabular-nums mt-0.5">
                    {profile.phone}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="w-11 h-11 rounded-[10px] border-[1.5px] border-[#C89B4B]/70 bg-white/10 hover:bg-white/20 text-[#FAF3E3] inline-flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-all"
              aria-label="รีเฟรชข้อมูล"
            >
              <RefreshCw className={`w-5 h-5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="p-3.5 pb-6 flex-1 flex flex-col gap-3.5">
          {/* 2. Owner Test Mode Banner (visible ONLY to LINE_TEST_USER_IDS) */}
          {isTestUser && (
            <section
              className="bg-[#F7E3B5] border-[1.5px] border-[#8A5A2B] rounded-xl px-3 py-2.5 flex items-center justify-between gap-2.5 shadow-[0_2px_0_rgba(138,90,43,0.25)]"
              aria-label="โหมดทดสอบ"
            >
              <div className="flex items-center gap-2 text-[12.5px] font-bold text-[#4D3012] min-w-0">
                <FlaskConical className="w-4 h-4 text-[#7A4B1A] shrink-0" />
                <span className="truncate">โหมดทดสอบเฉพาะ LINE ส่วนตัวคุณ</span>
              </div>
              <button
                type="button"
                onClick={handleOpenSwitchModal}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border-[1.5px] border-[#4A290E] bg-[#783D12] hover:bg-[#8B4816] text-[#FFF9EE] text-xs font-bold whitespace-nowrap shadow-[0_2px_0_#3E1F09] cursor-pointer active:translate-y-px"
              >
                เปลี่ยนเบอร์ทดสอบ
              </button>
            </section>
          )}

          {/* 3. Dynamic Category Tabs (shown automatically when customer holds > 1 category) */}
          {availableTabs.length > 1 && (
            <div
              className="grid gap-1.5 p-1.5 bg-[#FFFDF7] rounded-2xl border-2 border-[#4A3222] shadow-[0_3px_0_#CDBBA0]"
              style={{ gridTemplateColumns: `repeat(${availableTabs.length}, minmax(0, 1fr))` }}
            >
              {availableTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                const activeClass =
                  tab.color === 'plum'
                    ? 'bg-[#4C1D70] text-[#FAF3E3] border border-[#C89B4B]'
                    : tab.color === 'terracotta'
                      ? 'bg-[#8A4212] text-[#FAF3E3] border border-[#C89B4B]'
                      : 'bg-[#3A2214] text-[#FAF3E3] border border-[#C89B4B]';

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[46px] px-2 py-1.5 rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                      isActive ? activeClass : 'text-[#4A3222] hover:bg-[#F4EDE0]'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </div>
                    <span className={`text-[10.5px] font-semibold ${isActive ? 'text-[#F7E3B5]' : 'text-[#8C7866]'}`}>
                      {tab.count} รายการ{tab.debtCount > 0 ? ` • ค้าง ${tab.debtCount}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 4. Category Views or Empty State */}
          {availableTabs.length === 0 ? (
            <div className="lvt-ticket-card p-6 text-center flex flex-col items-center gap-2">
              <PhoneCall className="w-8 h-8 text-[#8A5A2B]" />
              <div className="font-bold text-sm text-[#2A190E]">
                ยังไม่พบรายการที่เปิดใช้งานในเบอร์ {profile?.phone || '-'}
              </div>
              <p className="text-xs text-[#6B5747]">
                {isTestUser
                  ? 'กดปุ่ม "เปลี่ยนเบอร์ทดสอบ" ด้านบน เพื่อลองดูหน้าจอด้วยเบอร์ลูกค้ารายเดือน หรือผู้เช่าห้องได้เลยครับ'
                  : 'หากข้อมูลไม่ถูกต้อง กรุณาติดต่อสำนักงานตลาดนัดลาดสวายวินเทจ'}
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'monthly' && (
                <LineMonthlyTab
                  monthly={monthly}
                  onOpenLeave={(c) => setLeaveContract(c)}
                  onOpenNonRenewal={(c) => setNonRenewalContract(c)}
                  onOpenSlip={handleOpenSlipModal}
                />
              )}
              {activeTab === 'room' && (
                <LineRoomTab rooms={rooms} onOpenSlip={handleOpenSlipModal} />
              )}
              {activeTab === 'storage' && (
                <LineStorageTab storage={storage} onOpenSlip={handleOpenSlipModal} />
              )}
            </>
          )}
        </main>
      </div>

      {/* Vintage Modal: Switch Test Phone */}
      {showPhoneModal && (
        <div
          className="fixed inset-0 bg-[#22130A]/60 flex items-center justify-center p-4 z-50"
          role="dialog"
          aria-modal="true"
          onClick={(e) => { if (e.target === e.currentTarget) setShowPhoneModal(false); }}
        >
          <form onSubmit={handleSubmitSwitchPhone} className="lvt-vintage-modal w-full max-w-[380px] p-4.5">
            <h2 className="text-[17px] font-bold text-[#2A190E] mb-1.5">เปลี่ยนเบอร์ทดสอบ</h2>
            <p className="text-xs text-[#6B5747] mb-3 leading-relaxed">
              ระบุเบอร์มือถือของลูกค้ารายเดือน / ห้องเช่า / หรือลูกค้าที่มีหลายหมวด เพื่อจำลองมุมมองหน้าจอ (ไม่ส่งข้อความไปหาลูกค้าจริง)
            </p>
            <input
              type="tel"
              inputMode="tel"
              maxLength={10}
              pattern="0[0-9]{9}"
              placeholder="เช่น 0812345678"
              value={testPhoneInput}
              onChange={(e) => setTestPhoneInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
              className="w-full min-h-[46px] px-3 py-2.5 text-base font-bold tabular-nums border-[1.5px] border-[#4A3222] rounded-[10px] bg-[#FCF9F2] text-[#2A190E] focus:outline-none focus:ring-2 focus:ring-[#C89B4B] mb-3"
              autoFocus
            />
            {switchError && (
              <div className="text-xs font-bold text-[#B93824] bg-[#FCECE9] border border-[#B93824]/30 rounded-lg px-2.5 py-2 mb-3">
                {switchError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPhoneModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-lg border-[1.5px] border-[#4A3222] bg-[#F4EDE0] text-[#2A190E] text-sm font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={switchLoading}
                className="min-h-[44px] px-5 py-2 rounded-lg border-[1.5px] border-[#28160C] bg-[#3A2214] text-[#FAF3E3] text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {switchLoading ? 'กำลังสลับ...' : 'บันทึก'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Real LIFF Action Modals */}
      {leaveContract && (
        <LineLeaveModal
          contract={leaveContract}
          authTokens={authTokens}
          onClose={() => setLeaveContract(null)}
          onSuccess={() => onRefresh?.()}
        />
      )}

      {nonRenewalContract && (
        <LineNonRenewalModal
          contract={nonRenewalContract}
          authTokens={authTokens}
          onClose={() => setNonRenewalContract(null)}
          onSuccess={() => onRefresh?.()}
        />
      )}

      {slipModalConfig && (
        <LineSlipSubmitModal
          config={slipModalConfig}
          authTokens={authTokens}
          onClose={handleCloseSlipModal}
          onSuccess={() => onRefresh?.()}
        />
      )}

      {quickPicker && (
        <LineQuickActionPickerModal
          mode={quickPicker.mode}
          options={quickPicker.options}
          onClose={() => setQuickPicker(null)}
          onSelect={(opt) => {
            const mode = quickPicker.mode;
            setQuickPicker(null);
            if (mode === 'leave' && opt.contract) {
              setLeaveContract(opt.contract);
            } else if (mode === 'pay' && opt.slipConfig) {
              handleOpenSlipModal(opt.slipConfig);
            }
          }}
        />
      )}
    </div>
  );
}
