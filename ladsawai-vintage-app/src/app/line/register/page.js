'use client';

import React, { useState, useCallback, useEffect, useRef } from 'react';
import Script from 'next/script';
import { Store, Phone, CheckCircle2, AlertCircle, Loader2, UserCheck, RefreshCw } from 'lucide-react';
import LineCustomerHub from '@/components/line/LineCustomerHub';
import LineInviteConfirmView from '@/components/line/LineInviteConfirmView';
import '@/components/line/lineVintageStyles.css';

export default function LineRegisterPage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [authTokens, setAuthTokens] = useState({ idToken: '', accessToken: '' });
  const [profile, setProfile] = useState(null);
  const [accountState, setAccountState] = useState(null);
  const [phone, setPhone] = useState('');
  const [successData, setSuccessData] = useState(null);
  const [initialTab, setInitialTab] = useState('overview');
  const [initialAction, setInitialAction] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [invitePreview, setInvitePreview] = useState(null);
  const [inviteError, setInviteError] = useState('');
  const [confirmingInvite, setConfirmingInvite] = useState(false);
  const initCalledRef = useRef(false);

  const liffId = (process.env.NEXT_PUBLIC_LINE_LIFF_ID || '2008895416-VNkDCPju').trim();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (tab) setInitialTab(tab);
      const act = (params.get('action') || '').trim().toLowerCase();
      if (act === 'leave' || act === 'pay') setInitialAction(act);
      const inv = (params.get('invite') || '').trim();
      if (inv) setInviteToken(inv);
    }
  }, []);

  const loadAccountSession = useCallback(async (tokens, fallbackProfile = null) => {
    const bearer = tokens?.idToken || tokens?.accessToken || '';
    const res = await fetch('/api/line/me', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {})
      },
      body: JSON.stringify({
        idToken: tokens?.idToken || '',
        accessToken: tokens?.accessToken || '',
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

  const initLiff = useCallback(async (forceRetry = false) => {
    if (typeof window === 'undefined' || !window.liff) return;
    if (initCalledRef.current && !forceRetry) return;
    initCalledRef.current = true;
    setLoading(true);
    setErrorMsg('');

    try {
      await window.liff.init({ liffId });

      if (!window.liff.isLoggedIn()) {
        window.liff.login({ redirectUri: window.location.href });
        return;
      }

      const idToken = window.liff.getIDToken?.() || '';
      const accessToken = window.liff.getAccessToken?.() || '';
      let userProfile = null;
      try {
        userProfile = await window.liff.getProfile();
      } catch (profErr) {
        console.warn('[LIFF getProfile warning]', profErr);
      }

      const tokens = { idToken, accessToken };
      setProfile(userProfile);
      setAuthTokens(tokens);

      if (idToken || accessToken) {
        const params = new URLSearchParams(window.location.search);
        const invParam = (params.get('invite') || '').trim();
        if (invParam) {
          setInviteToken(invParam);
          const bearer = idToken || accessToken;
          const prevRes = await fetch('/api/line/invite/confirm', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${bearer}`
            },
            body: JSON.stringify({
              action: 'preview',
              token: invParam,
              idToken,
              accessToken,
              displayName: userProfile?.displayName || '',
              pictureUrl: userProfile?.pictureUrl || ''
            })
          });
          const prevJson = await prevRes.json().catch(() => ({}));
          if (prevRes.ok && prevJson.success) {
            setInvitePreview(prevJson);
            setInviteError('');
          } else {
            setInvitePreview(null);
            setInviteError(prevJson.error || 'ลิงก์ยืนยันตัวตนไม่ถูกต้องหรือหมดอายุแล้ว');
          }
        } else {
          await loadAccountSession(tokens, userProfile);
        }
      } else {
        setErrorMsg('ไม่พบโทเคนยืนยันตัวตนจาก LINE กรุณากด "เข้าสู่ระบบ LINE ใหม่" ด้านล่าง');
      }
    } catch (err) {
      console.error('[LIFF Init Error]', err);
      setErrorMsg(err?.message || 'ไม่สามารถเชื่อมต่อกับระบบ LINE ได้ กรุณาลองเปิดใหม่อีกครั้ง');
    } finally {
      setLoading(false);
    }
  }, [liffId, loadAccountSession]);

  // Handle case where LIFF SDK script was already loaded before React attached onLoad
  useEffect(() => {
    if (typeof window !== 'undefined' && window.liff && !initCalledRef.current) {
      initLiff();
    }
  }, [initLiff]);

  const handleReloginLiff = () => {
    if (typeof window !== 'undefined' && window.liff) {
      try {
        if (window.liff.isLoggedIn()) {
          window.liff.logout();
        }
        window.liff.login({ redirectUri: window.location.href });
      } catch (e) {
        window.location.reload();
      }
    } else {
      window.location.reload();
    }
  };

  const handleRefresh = async () => {
    if (!authTokens.idToken && !authTokens.accessToken) return;
    setRefreshing(true);
    try {
      await loadAccountSession(authTokens, profile);
    } catch (err) {
      setErrorMsg(err.message || 'รีเฟรชข้อมูลไม่สำเร็จ');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSwitchTestPhone = async (newPhone) => {
    const bearer = authTokens.idToken || authTokens.accessToken || '';
    const res = await fetch('/api/line/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {})
      },
      body: JSON.stringify({
        idToken: authTokens.idToken,
        accessToken: authTokens.accessToken,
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
    await loadAccountSession(authTokens, profile);
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    const bearer = authTokens.idToken || authTokens.accessToken || '';
    if (!bearer) {
      handleReloginLiff();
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
          Authorization: `Bearer ${bearer}`
        },
        body: JSON.stringify({
          idToken: authTokens.idToken,
          accessToken: authTokens.accessToken,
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
        await loadAccountSession(authTokens, profile);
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

  const handleConfirmInvite = async (pdpaAccepted) => {
    const bearer = authTokens.idToken || authTokens.accessToken || '';
    if (!bearer || !inviteToken) return;
    setConfirmingInvite(true);
    setInviteError('');
    try {
      const res = await fetch('/api/line/invite/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearer}`
        },
        body: JSON.stringify({
          action: 'confirm',
          token: inviteToken,
          pdpaAccepted: Boolean(pdpaAccepted),
          idToken: authTokens.idToken,
          accessToken: authTokens.accessToken,
          displayName: profile?.displayName || '',
          pictureUrl: profile?.pictureUrl || ''
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setInviteError(json.error || 'ไม่สามารถยืนยันตัวตนได้');
        if (res.status === 410) {
          setInvitePreview(null);
        }
        return;
      }

      // Clear ?invite= query param and seamlessly open member hub
      setInviteToken('');
      setInvitePreview(null);
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState({}, '', '/line/register?tab=overview');
      }
      await loadAccountSession(authTokens, profile);
    } catch (err) {
      setInviteError(err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อ');
    } finally {
      setConfirmingInvite(false);
    }
  };

  const hasToken = Boolean(authTokens.idToken || authTokens.accessToken);

  // Show One-Time 30-Min Invite Verification + PDPA Consent flow when opened via ?invite=<TOKEN>
  if (!loading && inviteToken) {
    return (
      <>
        <Script
          src="https://static.line-scdn.net/liff/edge/2/sdk.js"
          strategy="afterInteractive"
          onLoad={() => initLiff()}
        />
        <LineInviteConfirmView
          inviteData={invitePreview}
          errorMsg={inviteError}
          confirming={confirmingInvite}
          onConfirm={handleConfirmInvite}
          onClose={handleClose}
        />
      </>
    );
  }

  // Show Unified 3-Category Hub for registered users with Phase 2 enabled
  if (!loading && accountState?.registered && accountState?.featureEnabled) {
    return (
      <>
        <Script
          src="https://static.line-scdn.net/liff/edge/2/sdk.js"
          strategy="afterInteractive"
          onLoad={() => initLiff()}
        />
        <LineCustomerHub
          profile={accountState.profile || profile}
          portfolio={accountState.portfolio}
          authTokens={authTokens}
          isTestUser={accountState.isTestUser}
          initialTab={initialTab}
          initialAction={initialAction}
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
        onLoad={() => initLiff()}
      />

      <div className="lvt-vintage-page flex items-center justify-center p-4">
        <div className="lvt-ticket-card w-full max-w-sm flex flex-col text-[#2A190E] animate-pop-in">
          {/* Vintage Espresso Header */}
          <div className="bg-gradient-to-b from-[#3A2214] to-[#28160C] text-[#FAF3E3] px-5 py-4 flex items-center gap-3 border-b-[3px] border-[#C89B4B]">
            <div className="w-10 h-10 rounded-xl bg-[#5B3C26] border-2 border-[#C89B4B] flex items-center justify-center text-[#F7E3B5] shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">ตลาดนัดลาดสวายวินเทจ</h3>
              <p className="text-xs text-[#F7E3B5] mt-0.5">ระบบบริการผู้ค้าและผู้เช่าผ่าน LINE</p>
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
            ) : !hasToken ? (
              <div className="py-4 flex flex-col items-center text-center gap-3">
                <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div className="text-sm font-extrabold text-stone-800">
                  จำเป็นต้องยืนยันตัวตนผ่าน LINE
                </div>
                {errorMsg && (
                  <div className="w-full p-2.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-semibold break-words">
                    {errorMsg}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleReloginLiff}
                  className="w-full min-h-[48px] py-3 bg-[#06C755] hover:bg-[#05b34c] text-white rounded-xl font-extrabold text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>เข้าสู่ระบบ LINE เพื่อดำเนินการต่อ</span>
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
