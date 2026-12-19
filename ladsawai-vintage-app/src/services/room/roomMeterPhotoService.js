import { supabase } from '@/lib/supabase';

export const METER_PHOTOS_BUCKET = 'room-meters';
const MAX_IMAGE_EDGE = 1280;
const WEBP_QUALITY = 0.8;

function getBangkokTimestampLabel() {
  const now = new Date();
  const datePart = now.toLocaleDateString('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const timePart = now.toLocaleTimeString('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  return `${datePart} ${timePart} น.`;
}

function getBangkokCompactDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }).replace(/-/g, '');
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้ กรุณาลองใหม่อีกครั้ง'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Resizes photo so max edge <= 1,280 px, appends non-overlapping timestamp footer,
 * and encodes to WebP (quality 0.8) on client before upload.
 */
export async function compressMeterPhoto(file, { maxEdge = MAX_IMAGE_EDGE, quality = WEBP_QUALITY, stampText = '' } = {}) {
  const img = await loadImageElement(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const scale = Math.min(1, maxEdge / Math.max(srcW, srcH, 1));
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));
  const footerHeight = stampText ? Math.max(30, Math.round(targetW * 0.036)) : 0;

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH + footerHeight;

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  if (stampText && footerHeight > 0) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, targetH, targetW, footerHeight);
    const fontSize = Math.max(12, Math.round(footerHeight * 0.52));
    ctx.font = `700 ${fontSize}px sans-serif`;
    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'middle';
    ctx.fillText(stampText, 12, targetH + footerHeight / 2, targetW - 24);
  }

  let blob = await canvasToBlob(canvas, 'image/webp', quality);
  let mimeType = 'image/webp';
  let ext = 'webp';

  // Fallback for browsers that encode toDataURL/toBlob as PNG instead of WebP
  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', 0.82);
    mimeType = 'image/jpeg';
    ext = 'jpg';
  }

  if (!blob) {
    throw new Error('ไม่สามารถบีบอัดรูปภาพได้');
  }

  return {
    blob,
    width: canvas.width,
    height: canvas.height,
    sizeBytes: blob.size,
    ext,
    mimeType
  };
}

/**
 * Compresses and uploads a water or electric meter photo to Supabase Storage ('room-meters').
 */
export async function uploadMeterPhoto({ roomNo, billingMonth, meterType = 'water', file }) {
  if (!file) throw new Error('ไม่พบไฟล์รูปภาพ');
  const typeLabel = meterType === 'elec' ? 'มิเตอร์ไฟฟ้า' : 'มิเตอร์น้ำประปา';
  const stampText = `ห้อง ${roomNo || '-'} | ${typeLabel} | รอบ ${billingMonth || '-'} | ${getBangkokTimestampLabel()}`;

  const compressed = await compressMeterPhoto(file, { stampText });

  const safeMonth = String(billingMonth || 'unknown').replace(/[^0-9-]/g, '');
  const safeRoom = String(roomNo || 'room').replace(/[^a-zA-Z0-9_-]/g, '_');
  const ymd = getBangkokCompactDate();
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 12);

  const path = `${safeMonth}/${safeRoom}/${meterType}_${ymd}_${rand}.${compressed.ext}`;

  const { error: uploadError } = await supabase.storage
    .from(METER_PHOTOS_BUCKET)
    .upload(path, compressed.blob, {
      contentType: compressed.mimeType,
      cacheControl: '31536000',
      upsert: false
    });

  if (uploadError) {
    const msg = String(uploadError.message || '');
    if (msg.toLowerCase().includes('bucket') || msg.toLowerCase().includes('not found')) {
      throw new Error('ยังไม่พบพื้นที่เก็บรูปมิเตอร์ (room-meters) กรุณารันไฟล์ SQL 20261219_room_meter_photos_and_alerts.sql บน Supabase ก่อนใช้งาน');
    }
    throw new Error(`อัปโหลดรูปมิเตอร์ไม่สำเร็จ: ${msg}`);
  }

  const { data: publicData } = supabase.storage
    .from(METER_PHOTOS_BUCKET)
    .getPublicUrl(path);

  return {
    url: publicData?.publicUrl || '',
    path,
    sizeBytes: compressed.sizeBytes,
    mimeType: compressed.mimeType
  };
}

/**
 * Removes an uploaded meter photo from Supabase Storage by its public URL.
 */
export async function deleteMeterPhotoByUrl(url) {
  if (!url || typeof url !== 'string') return;
  const marker = `/object/public/${METER_PHOTOS_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return;
  const path = decodeURIComponent(url.slice(idx + marker.length).split('?')[0]);
  if (!path) return;
  try {
    await supabase.storage.from(METER_PHOTOS_BUCKET).remove([path]);
  } catch (err) {
    console.warn('Could not delete old meter photo:', err?.message);
  }
}

/**
 * Extracts water & electric photo URLs cleanly, supporting both dedicated columns
 * and JSON/legacy fallback in meter_photo_url.
 */
export function extractMeterPhotos(reading) {
  if (!reading) return { waterPhotoUrl: null, elecPhotoUrl: null, count: 0 };

  let waterPhotoUrl = reading.water_photo_url || null;
  let elecPhotoUrl = reading.elec_photo_url || null;

  if ((!waterPhotoUrl || !elecPhotoUrl) && reading.meter_photo_url) {
    const raw = String(reading.meter_photo_url).trim();
    if (raw.startsWith('{')) {
      try {
        const parsed = JSON.parse(raw);
        if (!waterPhotoUrl && parsed.water) waterPhotoUrl = parsed.water;
        if (!elecPhotoUrl && parsed.elec) elecPhotoUrl = parsed.elec;
      } catch {
        // Ignore malformed JSON
      }
    } else if (!waterPhotoUrl) {
      waterPhotoUrl = raw;
    }
  }

  const count = (waterPhotoUrl ? 1 : 0) + (elecPhotoUrl ? 1 : 0);
  return { waterPhotoUrl, elecPhotoUrl, count };
}

/**
 * Finds the previous water & electric meter values for a room in a given billingMonth:
 * 1. Current month's existing reading prev_water / prev_elec (if editing)
 * 2. Latest prior billing_month reading curr_water / curr_elec
 * 3. Contract initial meter readings (init_water_meter / init_elec_meter)
 */
export function getPreviousMeterValues(meterReadings, roomId, billingMonth, contract) {
  const roomReadings = (meterReadings || []).filter((r) => r.room_id === roomId);
  const current = roomReadings.find((r) => r.billing_month === billingMonth);

  const priorReadings = roomReadings
    .filter((r) => r.billing_month && billingMonth && String(r.billing_month) < String(billingMonth))
    .sort((a, b) => String(b.billing_month).localeCompare(String(a.billing_month)));
  const latestPrior = priorReadings[0] || null;

  const fallbackWater = Number(latestPrior?.curr_water ?? contract?.init_water_meter ?? 0);
  const fallbackElec = Number(latestPrior?.curr_elec ?? contract?.init_elec_meter ?? 0);

  return {
    prevWater: current ? Number(current.prev_water ?? fallbackWater) : fallbackWater,
    prevElec: current ? Number(current.prev_elec ?? fallbackElec) : fallbackElec,
    sourceLabel: latestPrior ? `จากรอบ ${latestPrior.billing_month}` : 'จากเลขมิเตอร์แรกเข้าสัญญา'
  };
}
