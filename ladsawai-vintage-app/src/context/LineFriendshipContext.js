'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const LineFriendshipContext = createContext(null);

const DEFAULT_LIFF_ID = process.env.NEXT_PUBLIC_LIFF_ID || '2008895416-VNkDCPju';
const LINE_OA_URL = process.env.NEXT_PUBLIC_LINE_OA_URL || 'https://line.me/R/ti/p/@ladsawaivintage';

export function LineFriendshipProvider({ children, liffId = DEFAULT_LIFF_ID }) {
  const [isLiffReady, setIsLiffReady] = useState(false);
  const [isLiffInClient, setIsLiffInClient] = useState(false);
  const [isFriend, setIsFriend] = useState(null); // null: loading, true: friend, false: not friend
  const [lineProfile, setLineProfile] = useState(null);
  const [lineUserId, setLineUserId] = useState('');
  const [error, setError] = useState(null);

  // Initialize LIFF
  const initLiff = useCallback(async () => {
    if (typeof window === 'undefined') return;

    // Wait for window.liff script if not yet loaded
    const checkLiffScript = () => {
      return new Promise((resolve) => {
        if (window.liff) return resolve(true);
        let retries = 0;
        const interval = setInterval(() => {
          retries++;
          if (window.liff) {
            clearInterval(interval);
            resolve(true);
          } else if (retries > 30) {
            clearInterval(interval);
            resolve(false);
          }
        }, 100);
      });
    };

    const hasLiff = await checkLiffScript();
    if (!hasLiff || !window.liff) {
      console.warn('[LIFF] SDK script not available, running in standard web mode.');
      setIsLiffReady(true);
      setIsFriend(true); // Graceful fallback
      return;
    }

    try {
      await window.liff.init({ liffId });
      setIsLiffReady(true);

      const inClient = window.liff.isInClient();
      setIsLiffInClient(inClient);

      if (inClient) {
        // 1. Check Friendship (is user a friend of the LINE OA?)
        try {
          const friendship = await window.liff.getFriendship();
          setIsFriend(Boolean(friendship?.friendFlag));
        } catch (friendErr) {
          console.warn('[LIFF getFriendship error]', friendErr);
          setIsFriend(true);
        }

        // 2. Get User Profile (line_user_id)
        try {
          const profile = await window.liff.getProfile();
          setLineProfile(profile);
          setLineUserId(profile?.userId || '');
        } catch (profErr) {
          console.warn('[LIFF getProfile error]', profErr);
        }
      } else {
        // Outside LINE (Desktop browser / standard Chrome)
        // In local development or desktop, check if simulated line_user_id is passed
        const searchParams = new URLSearchParams(window.location.search);
        const simId = searchParams.get('line_user_id') || searchParams.get('simulate_line_id') || sessionStorage.getItem('simulated_line_user_id');
        if (simId) {
          setLineUserId(simId);
          setLineProfile({ userId: simId, displayName: 'ผู้ใช้ทดสอบ LINE' });
          sessionStorage.setItem('simulated_line_user_id', simId);
        }

        // On regular web, default isFriend to true so desktop users can browse
        setIsFriend(true);
      }
    } catch (err) {
      console.error('[LIFF Init Error]', err);
      setError(err);
      setIsLiffReady(true);
      setIsFriend(true); // Graceful fallback on error so site doesn't lock up
    }
  }, [liffId]);

  // Re-check friendship (e.g. after customer clicks Add Friend)
  const recheckFriendship = useCallback(async () => {
    if (typeof window === 'undefined' || !window.liff || !window.liff.isInClient()) return;
    try {
      const friendship = await window.liff.getFriendship();
      const flag = Boolean(friendship?.friendFlag);
      setIsFriend(flag);
      if (flag && !lineProfile) {
        const profile = await window.liff.getProfile();
        setLineProfile(profile);
        setLineUserId(profile?.userId || '');
      }
      return flag;
    } catch (err) {
      console.error('[LIFF Recheck Friendship Error]', err);
      return false;
    }
  }, [lineProfile]);

  useEffect(() => {
    // Inject LIFF SDK script if not already in DOM
    if (typeof window !== 'undefined' && !document.getElementById('line-liff-sdk')) {
      const script = document.createElement('script');
      script.id = 'line-liff-sdk';
      script.src = 'https://static.line-scdn.net/liff/edge/2/sdk.js';
      script.async = true;
      script.onload = () => initLiff();
      document.body.appendChild(script);
    } else {
      initLiff();
    }
  }, [initLiff]);

  const value = {
    isLiffReady,
    isLiffInClient,
    isFriend,
    lineProfile,
    lineUserId,
    lineOaUrl: LINE_OA_URL,
    recheckFriendship,
    setSimulatedLineId: (id) => {
      setLineUserId(id);
      if (typeof window !== 'undefined') {
        if (id) sessionStorage.setItem('simulated_line_user_id', id);
        else sessionStorage.removeItem('simulated_line_user_id');
      }
    }
  };

  return (
    <LineFriendshipContext.Provider value={value}>
      {children}
    </LineFriendshipContext.Provider>
  );
}

export function useLineFriendship() {
  const context = useContext(LineFriendshipContext);
  if (!context) {
    // Return safe default if used outside provider
    return {
      isLiffReady: true,
      isLiffInClient: false,
      isFriend: true,
      lineProfile: null,
      lineUserId: '',
      lineOaUrl: LINE_OA_URL,
      recheckFriendship: async () => true,
      setSimulatedLineId: () => {}
    };
  }
  return context;
}
