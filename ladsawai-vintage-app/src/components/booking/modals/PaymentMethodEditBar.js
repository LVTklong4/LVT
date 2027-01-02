'use client';

import React, { useState } from 'react';
import { Check, X, Loader2 } from 'lucide-react';

const QUICK_REASONS = ['ลูกค้าเปลี่ยนใจ', 'กดเลือกผิด'];

/**
 * Compact inline confirmation bar rendered inside BookingDetailModal's payment card
 * ONLY while editing the payment method (เงินสด <-> โอนจ่าย) of a paid daily booking.
 */
export default function PaymentMethodEditBar({
  hasChanged,
  saving,
  onConfirm,
  onCancel
}) {
  const [reason, setReason] = useState(QUICK_REASONS[0]);

  return (
    <div className="mt-1.5 pt-2 border-t border-dashed border-amber-300 flex flex-col gap-2 bg-amber-50/70 -mx-1 px-2.5 py-2 rounded-lg">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-[11px] font-bold text-amber-950">เลือกเหตุผล:</span>
        <div className="flex items-center gap-1.5">
          {QUICK_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              disabled={saving}
              onClick={() => setReason(r)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                reason === r
                  ? 'bg-[#5D4037] text-white border-[#5D4037] shadow-2xs'
                  : 'bg-white text-gray-600 border-amber-300 hover:bg-amber-100/60'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <X className="w-3.5 h-3.5" /> ยกเลิก
        </button>
        <button
          type="button"
          disabled={saving || !hasChanged}
          onClick={() => onConfirm(reason)}
          className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-extrabold bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
          <span>บันทึกช่องทางใหม่</span>
        </button>
      </div>
    </div>
  );
}
