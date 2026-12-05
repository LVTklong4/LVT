'use client';

import React, { useState } from 'react';
import { useLineFriendship } from '@/context/LineFriendshipContext';
import { MessageCircle, UserPlus, RefreshCw, ShieldCheck, Store, CheckCircle2 } from 'lucide-react';

export default function LineFriendshipGuard({ children }) {
  const { isLiffReady, isLiffInClient, isFriend, lineOaUrl, recheckFriendship } = useLineFriendship();
  const [checking, setChecking] = useState(false);

  // If still initializing LIFF, show brief loading screen
  if (!isLiffReady) {
    return (
      <div className="min-h-screen bg-[#FAF6EE] flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 rounded-full border-3 border-[#8B4513] border-t-transparent animate-spin mb-3" />
        <p className="text-xs font-bold text-[#8B4513]">กำลังโหลดข้อมูลตลาดนัดลาดสวายวินเทจ...</p>
      </div>
    );
  }

  // If inside LINE and user is NOT a friend (or blocked)
  if (isLiffInClient && isFriend === false) {
    const handleRecheck = async () => {
      setChecking(true);
      await recheckFriendship();
      setTimeout(() => setChecking(false), 800);
    };

    return (
      <div className="min-h-screen bg-gradient-to-b from-[#FFFDF9] to-[#FAF6EE] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl border-2 border-[#8B4513]/30 max-w-sm w-full p-6 text-center flex flex-col items-center gap-4 animate-pop-in">
          
          {/* Logo & LINE Icon Badge */}
          <div className="relative">
            <img 
              src="/logo.png" 
              alt="Logo" 
              className="w-20 h-20 object-contain drop-shadow-md rounded-2xl bg-[#FAEBD7] p-2 border border-amber-200" 
            />
            <div className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-[#06C755] border-2 border-white flex items-center justify-center text-white shadow-sm">
              <MessageCircle className="w-4 h-4 fill-current" />
            </div>
          </div>

          <div>
            <span className="text-[11px] font-extrabold text-[#8B4513] bg-amber-100 px-3 py-1 rounded-full border border-amber-200 uppercase tracking-wider">
              ยินดีต้อนรับสู่ตลาดลาดสวายวินเทจ
            </span>
            <h2 className="text-lg font-black text-[#4A3B32] mt-2.5 leading-snug">
              กรุณากดเพิ่มเพื่อน LINE<br />ก่อนเข้าสู่ผังจองล็อค
            </h2>
            <p className="text-xs text-stone-600 mt-2 leading-relaxed">
              เพื่อให้ระบบสามารถยืนยันตัวตน ป้องกันการกั๊กที่ และส่งตั๋วใบเสร็จพร้อมแจ้งเตือนสถานะการจองของท่านได้อย่างถูกต้องครับ
            </p>
          </div>

          {/* Primary Action: Add Friend Button */}
          <a
            href={lineOaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3.5 px-4 bg-[#06C755] hover:bg-[#05b34c] active:scale-95 text-white rounded-xl font-black text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-5 h-5" />
            <span>+ เพิ่มเพื่อนเพื่อดูผังจอง</span>
          </a>

          {/* Secondary Action: Re-check status */}
          <button
            type="button"
            onClick={handleRecheck}
            disabled={checking}
            className="w-full py-2.5 px-3 bg-stone-100 hover:bg-stone-200 active:scale-95 text-stone-700 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'กำลังตรวจสอบ...' : 'ฉันเพิ่มเพื่อนแล้ว · เข้าสู่ผัง'}</span>
          </button>

          <p className="text-[10px] text-stone-400 font-medium">
            * หากเพิ่งกดเพิ่มเพื่อน กรุณากดปุ่ม "ฉันเพิ่มเพื่อนแล้ว" ด้านบนครับ
          </p>
        </div>
      </div>
    );
  }

  // If friend or outside LINE client, allow browsing
  return children;
}
