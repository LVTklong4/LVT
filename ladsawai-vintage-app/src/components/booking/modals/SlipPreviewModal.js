'use client';

import React, { useState, useEffect } from 'react';
import { useBooking } from '@/context/BookingContext';
import { useMonthlyBooking } from '@/context/MonthlyBookingContext';
import { authFetch } from '@/lib/authFetch';
import { X, Loader2, AlertCircle } from 'lucide-react';

function isDirectImageSrc(url) {
  if (!url || typeof url !== 'string') return false;
  return (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('data:image/') ||
    url.startsWith('blob:')
  );
}

export default function SlipPreviewModal() {
  let bookingContext = null;
  let monthlyContext = null;
  try { bookingContext = useBooking(); } catch (e) {}
  try { monthlyContext = useMonthlyBooking(); } catch (e) {}

  const fullScreenSlipUrl = monthlyContext?.fullScreenSlipUrl || bookingContext?.fullScreenSlipUrl;
  const setFullScreenSlipUrl = monthlyContext?.setFullScreenSlipUrl || bookingContext?.setFullScreenSlipUrl;

  const [resolvedUrl, setResolvedUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!fullScreenSlipUrl) {
      setResolvedUrl(null);
      setLoading(false);
      setErrorMsg('');
      return;
    }

    if (isDirectImageSrc(fullScreenSlipUrl)) {
      setResolvedUrl(fullScreenSlipUrl);
      setLoading(false);
      setErrorMsg('');
      return;
    }

    // Resolve private Storage path (e.g., `line/monthly/...`) via authenticated API
    setResolvedUrl(null);
    setLoading(true);
    setErrorMsg('');

    authFetch(`/api/line/slip-url?path=${encodeURIComponent(fullScreenSlipUrl)}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.success || !json.signedUrl) {
          throw new Error(json.error || 'ไม่สามารถเปิดรูปภาพสลิปได้');
        }
        if (!cancelled) setResolvedUrl(json.signedUrl);
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(err.message || 'ไม่สามารถเปิดรูปภาพสลิปได้');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [fullScreenSlipUrl]);

  if (!fullScreenSlipUrl) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-[99999] p-4" onClick={() => setFullScreenSlipUrl(null)}>
      <div className="bg-white rounded-xl max-w-lg w-full overflow-hidden shadow-2xl flex flex-col relative border border-gray-100" onClick={(e) => e.stopPropagation()}>
        <div className="p-3 border-b flex justify-between items-center bg-gray-50">
          <span className="font-bold text-xs text-gray-800">📸 พรีวิวรูปภาพสลิปโอนเงิน</span>
          <button
            type="button"
            onClick={() => setFullScreenSlipUrl(null)}
            className="p-1 rounded-full hover:bg-gray-200 transition-colors text-gray-500 hover:text-gray-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 flex justify-center items-center bg-gray-100 min-h-[200px] max-h-[70dvh] overflow-auto">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-gray-500 text-xs font-bold py-8">
              <Loader2 className="w-6 h-6 animate-spin text-[#8B4513]" />
              <span>กำลังโหลดรูปภาพสลิป...</span>
            </div>
          ) : errorMsg ? (
            <div className="flex flex-col items-center gap-2 text-red-700 text-xs font-bold py-8 text-center px-4">
              <AlertCircle className="w-6 h-6" />
              <span>{errorMsg}</span>
            </div>
          ) : resolvedUrl ? (
            <img
              src={resolvedUrl}
              alt="สลิปโอนเงิน"
              className="max-w-full h-auto max-h-[60dvh] object-contain rounded-lg shadow-sm border border-gray-200"
            />
          ) : null}
        </div>
        <div className="p-3 border-t bg-gray-50 flex justify-end">
          <button
            type="button"
            onClick={() => setFullScreenSlipUrl(null)}
            className="px-4 py-2 bg-gray-800 hover:bg-gray-900 text-white rounded-lg font-bold text-xs shadow cursor-pointer transition-all active:scale-95"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
