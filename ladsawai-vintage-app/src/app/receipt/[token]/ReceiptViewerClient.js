'use client';

import React, { useState } from 'react';
import { Download, Printer, Share2, AlertCircle, RefreshCw } from 'lucide-react';

export default function ReceiptViewerClient({ token, imageUrl, isValid }) {
  const [retryCount, setRetryCount] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const imgSrc = retryCount > 0 ? `${imageUrl}?r=${retryCount}` : imageUrl;

  const handleImageError = () => {
    if (retryCount < 3) {
      setTimeout(() => setRetryCount((c) => c + 1), 1000);
    } else {
      setLoadFailed(true);
    }
  };

  const handleSaveOrShare = async () => {
    if (!imageUrl) return;
    setSaving(true);
    try {
      const res = await fetch(imageUrl);
      const blob = await res.blob();
      const filename = `${token || 'receipt'}.png`;
      const file = new File([blob], filename, { type: 'image/png' });

      if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'ใบเสร็จตลาดนัดลาดสวายวินเทจ' });
        return;
      }

      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(objectUrl);
    } catch (e) {
      if (e?.name !== 'AbortError') {
        window.open(imageUrl, '_blank');
      }
    } finally {
      setSaving(false);
    }
  };

  if (!isValid || !imageUrl) {
    return (
      <div className="min-h-dvh bg-[#FDF5E6] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-lg border border-amber-200 p-6 max-w-sm w-full text-center flex flex-col items-center gap-3">
          <AlertCircle className="w-10 h-10 text-red-500" />
          <h1 className="font-extrabold text-base text-[#4A3B32]">ไม่พบลิงก์ใบเสร็จนี้</h1>
          <p className="text-xs text-gray-500">ลิงก์อาจไม่ถูกต้องหรือหมดอายุแล้ว กรุณาติดต่อเจ้าหน้าที่ตลาดนัดลาดสวายวินเทจ</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#FDF5E6] flex flex-col items-center py-6 px-4">
      <div className="w-full max-w-[420px] flex flex-col gap-4">
        <div className="print:hidden flex items-center justify-between bg-[#FAEBD7] border-2 border-[#8B4513] rounded-xl px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/logo.png" alt="Logo" className="w-9 h-9 object-contain shrink-0" />
            <div className="min-w-0">
              <h1 className="font-extrabold text-sm text-[#4A3B32] truncate">ตลาดนัดลาดสวายวินเทจ</h1>
              <p className="text-[11px] text-amber-900 font-semibold">ใบเสร็จ / ใบแจ้งหนี้อิเล็กทรอนิกส์</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSaveOrShare}
              disabled={saving || loadFailed}
              className="min-h-[44px] px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95"
            >
              {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>บันทึกรูป</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={loadFailed}
              className="min-h-[44px] px-3 py-2 bg-[#8B4513] hover:bg-[#5D4037] disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer active:scale-95"
              title="พิมพ์เอกสาร"
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-xl border border-amber-900/15 p-3 flex flex-col items-center justify-center min-h-[280px]">
          {!loaded && !loadFailed && (
            <div className="flex flex-col items-center gap-2 py-12 text-amber-800">
              <RefreshCw className="w-7 h-7 animate-spin" />
              <span className="text-xs font-bold">กำลังโหลดรูปใบเสร็จ...</span>
            </div>
          )}

          {loadFailed ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center px-4">
              <AlertCircle className="w-9 h-9 text-amber-600" />
              <p className="text-sm font-bold text-gray-800">ไม่พบรูปใบเสร็จนี้ในระบบ</p>
              <p className="text-xs text-gray-500">รูปอาจยังอัปโหลดไม่เสร็จหรือถูกลบตามรอบจัดเก็บแล้ว</p>
              <button
                type="button"
                onClick={() => {
                  setLoadFailed(false);
                  setRetryCount((c) => c + 1);
                }}
                className="mt-2 min-h-[44px] px-4 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-xs font-bold cursor-pointer"
              >
                ลองโหลดใหม่อีกครั้ง
              </button>
            </div>
          ) : (
            <img
              src={imgSrc}
              alt="ใบเสร็จตลาดนัดลาดสวายวินเทจ"
              onLoad={() => setLoaded(true)}
              onError={handleImageError}
              className={`w-full max-w-[360px] h-auto rounded-lg transition-opacity ${loaded ? 'opacity-100' : 'opacity-0 h-0'}`}
            />
          )}
        </div>

        <p className="print:hidden text-center text-[11px] text-amber-900/70 font-medium">
          สามารถกดค้างที่รูปภาพเพื่อบันทึก หรือแตะปุ่ม "บันทึกรูป" ด้านบน
        </p>
      </div>
    </div>
  );
}
