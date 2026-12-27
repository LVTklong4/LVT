'use client';

import React, { useState, useCallback, useEffect } from 'react';
import Script from 'next/script';
import { Store, Phone, CheckCircle2, AlertCircle, Loader2, UserCheck } from 'lucide-react';
import LineCustomerHub from '@/components/line/LineCustomerHub';

export default function LineRegisterPage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [idToken, setIdToken] = useState('');
  const [profile, setProfile] = useState(null);
  const [accountState, setAccountState] = useState(null);
  const [phone, setPhone] = useState('');
  const [successData, setSuccessData] = useState(null);
  const [initialTab, setInitialTab] = useState('overview');

  const liffId = process.env.NEXT_PUBLIC_LINE_LIFF_ID || '2008895416-VNkDCPju';

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (tab) setInitialTab(tab);
    }
  }, []);

  const loadAccountSession = useCallback(async (token, fallbackProfile = null) => {
    const res = await fetch('/api/line/me', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        displayName: fallbackProfile?.displayName || '',
        pictureUrl: fallbackProfile?.pictureUrl || ''
      })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'ไม่สามารถโหลดข้อมูลบัญชีได้');
    }
    setAccountState(data);
    return data;
  }, []);

  const initLiff = async () => {
    if (typeof window === 'undefined' || !window.liff) return;

    try {
      await window.liff.init({ liffId });

      if (!window.liff.isLoggedIn()) {
        if (!window.liff.isInClient()) {
          window.liff.login();
          return;
        }
      }

      const [userProfile, token] = await Promise.all([
        window.liff.getProfile(),
        Promise.resolve(window.liff.getIDToken())
      ]);

      setProfile(userProfile);
      setIdToken(token || '');

      if (token) {
        await loadAccountSession(token, userProfile);
      } else {
        setErrorMsg('ไม่พบสิทธิ์ยืนยันตัวตน (openid) กรุณาเปิดผ่านแอป LINE ใหม่อีกครั้ง');
      }
    } catch (err) {
      console.error('[LIFF Init Error]', err);
      setErrorMsg(err.message || 'ไม่สามารถเชื่อมต่อกับระบบ LINE ได้ กรุณาลองเปิดใหม่อีกครั้ง');
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    if (!idToken) return;
    setRefreshing(true);
    try {
      await loadAccountSession(idToken, profile);
    } catch (err) {
      setErrorMsg(err.message || 'รีเฟรชข้อมูลไม่สำเร็จ');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSwitchTestPhone = async (newPhone) => {
    const res = await fetch('/api/line/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({
        phone: newPhone,
        displayName: profile?.displayName || '',
        pictureUrl: profile?.pictureUrl || '',
        allowSwitchPhone: true
      })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || data.error || 'สลับเบอร์ทดสอบไม่สำเร็จ');
    }
    await loadAccountSession(idToken, profile);
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!idToken) {
      setErrorMsg('กรุณาเปิดหน้านี้ผ่านแอป LINE เพื่อยืนยันตัวตน');
      return;
    }

    const clean = phone.replace(/[^0-9]/g, '');
    if (clean.length < 9) {
      setErrorMsg('กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลักให้ถูกต้อง');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/line/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          phone: clean,
          displayName: profile?.displayName || '',
          pictureUrl: profile?.pictureUrl || ''
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || data.error || 'การลงทะเบียนไม่สำเร็จ');
      }

      if (data.featureEnabled) {
        await loadAccountSession(idToken, profile);
      } else {
        setSuccessData(data);
      }
    } catch (err) {
      console.error('[Register Error]', err);
      setErrorMsg(err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    if (typeof window !== 'undefined' && window.liff && window.liff.isInClient()) {
      window.liff.closeWindow();
    } else {
      window.close();
    }
  };

  // Show Unified 3-Category Hub for registered users with Phase 2 enabled
  if (!loading && accountState?.registered && accountState?.featureEnabled) {
    return (
      <>
        <Script
          src="https://static.line-scdn.net/liff/edge/2/sdk.js"
          strategy="afterInteractive"
          onLoad={initLiff}
        />
        <LineCustomerHub
          profile={accountState.profile || profile}
          portfolio={accountState.portfolio}
          isTestUser={accountState.isTestUser}
          initialTab={initialTab}
          onRefresh={handleRefresh}
          onSwitchTestPhone={handleSwitchTestPhone}
          refreshing={refreshing}
        />
      </>
    );
  }

  return (
    <>
      <Script
        src="https://static.line-scdn.net/liff/edge/2/sdk.js"
        strategy="afterInteractive"
        onLoad={initLiff}
      />

      <div className="min-h-[100dvh] bg-[#F5EFE6] flex items-center justify-center p-4">
        <div className="bg-[#FFFDF9] rounded-2xl shadow-xl w-full max-w-sm border-2 border-[#8B4513] overflow-hidden flex flex-col text-[#4A3B32] animate-pop-in">
          {/* Header */}
          <div className="bg-[#5D4037] text-amber-50 px-5 py-4 flex items-center gap-2.5 border-b border-[#8B4513]/30">
            <Store className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <h3 className="font-extrabold text-sm leading-none">ตลาดนัดลาดสวายวินเทจ</h3>
              <p className="text-[11px] text-amber-200 mt-1">ระบบบริการผู้ค้าและผู้เช่าผ่าน LINE</p>
            </div>
          </div>

          <div className="p-5 flex flex-col gap-4">
            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-center text-gray-500 font-bold text-xs">
                <Loader2 className="w-8 h-8 text-[#8B4513] animate-spin" />
                <span>กำลังโหลดข้อมูล LINE...</span>
              </div>
            ) : successData ? (
              <div className="py-6 flex flex-col items-center text-center gap-3 animate-pop-in">
                <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center text-green-700 shadow-inner">
                  <CheckCircle2 className="w-10 h-10 stroke-[2.5]" />
                </div>
                <div className="flex flex-col gap-1">
                  <h4 className="text-lg font-black text-green-800">ผูกบัญชีร้านค้าสำเร็จ</h4>
                  <p className="text-xs text-gray-600 font-bold">
                    ยินดีต้อนรับคุณ <span className="text-[#8B4513] font-black">{successData.customerName}</span>
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    สามารถพิมพ์ <strong className="text-[#8B4513]">&quot;เช็คยอด&quot;</strong> ในแชท LINE เพื่อตรวจสอบยอดได้ทันที
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full min-h-[44px] mt-4 py-2.5 bg-[#8B4513] hover:bg-[#5D4037] text-white rounded-xl font-bold text-sm shadow-md transition-all cursor-pointer"
                >
                  ปิดหน้านี้
                </button>
              </div>
            ) : (
              <form onSubmit={handleRegister} className="flex flex-col gap-4">
                {profile && (
                  <div className="bg-[#FAF0E6] p-3 rounded-xl border border-[#8B4513]/15 flex items-center gap-3">
                    {profile.pictureUrl ? (
                      <img
                        src={profile.pictureUrl}
                        alt="LINE Avatar"
                        className="w-11 h-11 rounded-full border-2 border-white shadow-xs object-cover"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[#8B4513]/15 flex items-center justify-center text-[#8B4513]">
                        <UserCheck className="w-6 h-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] text-gray-500 font-bold">บัญชี LINE ของคุณ</div>
                      <div className="font-extrabold text-sm text-gray-900 truncate">{profile.displayName}</div>
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-extrabold text-[#4A3B32] flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#8B4513]" />
                    เบอร์โทรศัพท์มือถือที่แจ้งไว้กับตลาด
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    maxLength={10}
                    pattern="0[0-9]{9}"
                    placeholder="เช่น 0812345678"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
                    required
                    className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border-2 border-[#8B4513]/30 rounded-xl text-base font-bold text-gray-900 focus:outline-none focus:border-[#8B4513]"
                  />
                  <span className="text-[11px] text-gray-500">
                    รองรับผู้ค้ารายเดือน ผู้เช่าห้อง และลูกค้าฝากของ
                  </span>
                </div>

                {errorMsg && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-bold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] py-3 bg-[#06C755] hover:bg-[#05b34c] text-white rounded-xl font-extrabold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>{submitting ? 'กำลังตรวจสอบข้อมูล...' : 'ยืนยันผูกบัญชี LINE'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
