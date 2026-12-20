import { supabase } from '@/lib/supabase';
import { METER_PHOTOS_BUCKET, compressMeterPhoto } from './roomMeterPhotoService';

function getBangkokCompactDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }).replace(/-/g, '');
}

/**
 * Extracts payment amount from OCR text recognized from a Thai bank slip.
 */
export function extractSlipAmountFromText(text) {
  if (!text) return '';
  const lines = String(text).split('\n');
  const amtRegex = /[0-9,]+\.[0-9]{2}/;

  for (const line of lines) {
    if (
      line.includes('จำนวนเงิน') ||
      line.toLowerCase().includes('amount') ||
      line.includes('บาท') ||
      line.includes('ยอดเงิน')
    ) {
      const match = line.replace(/\s/g, '').match(amtRegex);
      if (match) return match[0].replace(/,/g, '');
    }
  }

  const allMatches = String(text).match(/[0-9,]+\.[0-9]{2}/g);
  if (allMatches) {
    const parsedVals = allMatches
      .map((m) => parseFloat(m.replace(/,/g, '')))
      .filter((v) => !Number.isNaN(v) && v > 10);
    if (parsedVals.length > 0) {
      return String(Math.max(...parsedVals));
    }
  }
  return '';
}

/**
 * Standalone OCR scanner for room rental transfer slips (decoupled from market services).
 */
export async function scanRoomSlipFile(file) {
  if (!file) throw new Error('ไม่พบไฟล์รูปสลิป');
  const Tesseract = (await import('tesseract.js')).default;
  const result = await Tesseract.recognize(file, 'tha+eng');
  const text = result?.data?.text || '';
  const detectedAmount = extractSlipAmountFromText(text);
  return {
    text,
    amount: detectedAmount,
    detectedAmount
  };
}

/**
 * Compresses a room transfer slip to WebP (<= 1,280 px, quality 0.8) and uploads
 * to Supabase Storage under room-meters/slips/ so it is preserved as verifiable proof.
 */
export async function uploadRoomSlipPhoto({ roomNo, billingMonth, file }) {
  if (!file) throw new Error('ไม่พบไฟล์รูปสลิป');

  const compressed = await compressMeterPhoto(file, { maxEdge: 1280, quality: 0.8, stampText: '' });
  const safeMonth = String(billingMonth || 'general').replace(/[^0-9-]/g, '');
  const safeRoom = String(roomNo || 'room').replace(/[^a-zA-Z0-9_-]/g, '_');
  const ymd = getBangkokCompactDate();
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 12);

  const path = `slips/${safeMonth}/${safeRoom}/slip_${ymd}_${rand}.${compressed.ext}`;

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
      throw new Error('ยังไม่พบพื้นที่เก็บไฟล์ room-meters กรุณารันไฟล์ SQL 20261219_room_meter_photos_and_alerts.sql บน Supabase ก่อนใช้งาน');
    }
    throw new Error(`อัปโหลดรูปสลิปไม่สำเร็จ: ${msg}`);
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
