'use client';

import React, { useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Loader2, Trash2, ZoomIn, CheckCircle2 } from 'lucide-react';
import { uploadMeterPhoto, deleteMeterPhotoByUrl } from '@/services/room/roomMeterPhotoService';

export default function RoomMeterPhotoInput({
  label,
  meterType = 'water',
  roomNo,
  billingMonth,
  photoUrl,
  onChange,
  onPreview,
  onError,
  disabled = false,
  compact = false
}) {
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [lastSizeKb, setLastSizeKb] = useState(null);

  const isWater = meterType === 'water';
  const accentBorder = isWater ? 'border-blue-200 bg-blue-50/40' : 'border-amber-200 bg-amber-50/40';
  const accentBtn = isWater
    ? 'bg-blue-600 hover:bg-blue-700 text-white'
    : 'bg-amber-600 hover:bg-amber-700 text-white';
  const accentGhost = isWater
    ? 'bg-white hover:bg-blue-50 text-blue-800 border-blue-200'
    : 'bg-white hover:bg-amber-50 text-amber-800 border-amber-200';

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    try {
      const prevUrl = photoUrl;
      const result = await uploadMeterPhoto({
        roomNo,
        billingMonth,
        meterType,
        file
      });
      setLastSizeKb(Math.max(1, Math.round((result.sizeBytes || 0) / 1024)));
      onChange?.(result.url);
      if (prevUrl && prevUrl !== result.url) {
        deleteMeterPhotoByUrl(prevUrl);
      }
    } catch (err) {
      onError?.(err?.message || 'อัปโหลดรูปมิเตอร์ไม่สำเร็จ');
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    if (!photoUrl || uploading || disabled) return;
    const oldUrl = photoUrl;
    onChange?.(null);
    setLastSizeKb(null);
    deleteMeterPhotoByUrl(oldUrl);
  };

  return (
    <div className={`rounded-xl border p-2.5 space-y-2 ${accentBorder}`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs font-extrabold ${isWater ? 'text-blue-900' : 'text-amber-900'}`}>
          {label}
        </span>
        {photoUrl && !uploading && (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
            <CheckCircle2 className="w-3 h-3" />
            <span>{lastSizeKb ? `WebP ${lastSizeKb.toLocaleString()} KB` : 'แนบรูปแล้ว'}</span>
          </span>
        )}
      </div>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
        disabled={disabled || uploading}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        disabled={disabled || uploading}
      />

      {uploading ? (
        <div className="flex items-center justify-center gap-2 py-4 rounded-lg bg-white/80 border border-dashed border-gray-300 text-xs font-bold text-gray-600">
          <Loader2 className="w-4 h-4 animate-spin text-purple-700" />
          <span>กำลังบีบอัด WebP และอัปโหลด...</span>
        </div>
      ) : photoUrl ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onPreview?.(photoUrl)}
            className="relative group block w-full overflow-hidden rounded-lg border border-gray-200 bg-slate-900 cursor-pointer"
          >
            <img
              src={photoUrl}
              alt={label}
              className={`w-full ${compact ? 'h-28' : 'h-36'} object-cover`}
            />
            <span className="absolute bottom-2 right-2 px-2 py-1 rounded-md bg-black/70 text-white text-[10px] font-bold inline-flex items-center gap-1">
              <ZoomIn className="w-3 h-3" />
              <span>ขยายดู</span>
            </span>
          </button>

          {!disabled && (
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className={`min-h-[44px] sm:min-h-[36px] px-2 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95 ${accentBtn}`}
              >
                <Camera className="w-3.5 h-3.5 shrink-0" />
                <span>ถ่ายใหม่</span>
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className={`min-h-[44px] sm:min-h-[36px] px-2 py-1.5 rounded-lg text-[11px] font-bold border inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95 ${accentGhost}`}
              >
                <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                <span>เลือกรูป</span>
              </button>
              <button
                type="button"
                onClick={handleRemove}
                className="min-h-[44px] sm:min-h-[36px] px-2 py-1.5 rounded-lg text-[11px] font-bold bg-white hover:bg-red-50 text-red-600 border border-red-200 inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>ลบ</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => cameraInputRef.current?.click()}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer active:scale-95 disabled:opacity-50 ${accentBtn}`}
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>ถ่ายรูปมิเตอร์</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => galleryInputRef.current?.click()}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-50 ${accentGhost}`}
          >
            <ImageIcon className="w-4 h-4 shrink-0" />
            <span>เลือกจากคลัง</span>
          </button>
        </div>
      )}
    </div>
  );
}
