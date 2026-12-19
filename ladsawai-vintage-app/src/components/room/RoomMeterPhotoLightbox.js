'use client';

import React, { useState } from 'react';
import { X, Droplet, Zap, ExternalLink, Copy, Check, Camera } from 'lucide-react';
import { extractMeterPhotos } from '@/services/room/roomMeterPhotoService';
import { copyTextReliable, formatThaiDate } from '@/services/room/roomContractExpiryService';

export default function RoomMeterPhotoLightbox({
  isOpen,
  onClose,
  room,
  reading,
  billingMonth,
  onEditPhotos
}) {
  const [copiedType, setCopiedType] = useState(null);

  if (!isOpen || !reading) return null;

  const { waterPhotoUrl, elecPhotoUrl } = extractMeterPhotos(reading);

  const handleCopyUrl = async (url, typeKey) => {
    if (!url) return;
    const ok = await copyTextReliable(url);
    if (ok) {
      setCopiedType(typeKey);
      setTimeout(() => setCopiedType(null), 2000);
    }
  };

  const renderPhotoCard = ({ typeKey, title, icon, photoUrl, prevVal, currVal, usedVal, amount, colorClass }) => (
    <div className={`rounded-xl border p-3 space-y-2.5 bg-white ${colorClass}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-extrabold text-xs">
          {icon}
          <span>{title}</span>
        </div>
        <div className="text-[11px] font-mono font-bold text-gray-700">
          {Number(prevVal || 0).toLocaleString()} → {Number(currVal || 0).toLocaleString()} ({Number(usedVal || 0).toLocaleString()} หน่วย · {Number(amount || 0).toLocaleString()} บ.)
        </div>
      </div>

      {photoUrl ? (
        <>
          <a
            href={photoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded-lg overflow-hidden border border-gray-200 bg-slate-950"
          >
            <img
              src={photoUrl}
              alt={title}
              className="w-full max-h-[42dvh] object-contain mx-auto"
            />
          </a>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopyUrl(photoUrl, typeKey)}
              className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
            >
              {copiedType === typeKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedType === typeKey ? 'คัดลอกลิงก์แล้ว' : 'คัดลอกลิงก์ส่ง LINE'}</span>
            </button>
            <a
              href={photoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>เปิดภาพเต็ม</span>
            </a>
          </div>
        </>
      ) : (
        <div className="py-10 rounded-lg border-2 border-dashed border-gray-200 bg-gray-50 text-center text-xs text-gray-400 font-bold">
          ยังไม่ได้แนบรูป{title}
        </div>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 backdrop-blur-xs p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-slate-50 w-full max-w-4xl rounded-2xl shadow-2xl border border-purple-200 overflow-hidden flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950 px-4 py-3 text-white flex items-center justify-between gap-2 shrink-0">
          <div>
            <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
              <Camera className="w-4 h-4 text-amber-300" />
              <span>หลักฐานรูปถ่ายหน้าปัดมิเตอร์ · ห้อง {room?.room_no || '-'}</span>
            </h3>
            <p className="text-[11px] text-purple-200">
              รอบบิล {billingMonth || reading.billing_month || '-'} · วันที่จด {formatThaiDate(reading.reading_date)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onEditPhotos && (
              <button
                type="button"
                onClick={onEditPhotos}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer active:scale-95"
              >
                เพิ่ม / เปลี่ยนรูป
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-white/15 text-purple-200 hover:text-white cursor-pointer"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderPhotoCard({
            typeKey: 'water',
            title: 'มิเตอร์น้ำประปา',
            icon: <Droplet className="w-4 h-4 text-blue-600" />,
            photoUrl: waterPhotoUrl,
            prevVal: reading.prev_water,
            currVal: reading.curr_water,
            usedVal: reading.used_water,
            amount: reading.water_amount,
            colorClass: 'border-blue-200 text-blue-950'
          })}
          {renderPhotoCard({
            typeKey: 'elec',
            title: 'มิเตอร์ไฟฟ้า',
            icon: <Zap className="w-4 h-4 text-amber-600" />,
            photoUrl: elecPhotoUrl,
            prevVal: reading.prev_elec,
            currVal: reading.curr_elec,
            usedVal: reading.used_elec,
            amount: reading.elec_amount,
            colorClass: 'border-amber-200 text-amber-950'
          })}
        </div>
      </div>
    </div>
  );
}
