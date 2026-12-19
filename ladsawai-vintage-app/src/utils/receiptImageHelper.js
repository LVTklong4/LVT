/**
 * Utility functions for capturing, copying, sharing, and printing 80mm receipt images.
 * - Desktop PC: copyReceiptImage copies a crisp PNG directly to clipboard.
 * - Mobile / Tablet: copyReceiptImage uploads the PNG to Supabase Storage ('receipts')
 *   and copies a shareable /receipt/<token> link (iOS Safari user-gesture safe)
 *   so staff can paste directly into LINE Official Account chat.
 */
import { toBlob, toPng } from 'html-to-image';
import { supabase } from '@/lib/supabase';

const RECEIPTS_BUCKET = 'receipts';

export function normalizePaymentMethodThai(method) {
  if (!method) return 'เงินสด';
  const m = String(method).trim().toLowerCase();
  if (m === 'cash' || m.includes('เงินสด')) return 'เงินสด';
  if (m === 'transfer' || m.includes('โอน')) return 'โอนเงิน';
  return method;
}

/**
 * Reliably detects mobile / tablet touch devices (including iPadOS desktop-UA mode).
 */
export function isMobileDevice() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const uaMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const isCoarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches &&
    window.innerWidth <= 1024;
  return uaMobile || isIPadOS || isCoarsePointer;
}

function getBangkokCompactDate(isoDateStr = null) {
  if (isoDateStr) {
    const clean = String(isoDateStr).slice(0, 10).replace(/-/g, '');
    if (/^\d{8}$/.test(clean)) return clean;
  }
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }).replace(/-/g, '');
}

function generateReceiptToken({ category = 'monthly', tradingDate = null } = {}) {
  const catCode =
    category === 'daily' || category === 'offgrid'
      ? 'd'
      : category === 'room'
      ? 'r'
      : 'm';
  const ymd = getBangkokCompactDate(catCode === 'd' ? tradingDate : null);
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : (Math.random().toString(36).slice(2) + Date.now().toString(36))
          .replace(/[^a-z0-9]/gi, '')
          .slice(0, 12);
  return `rcpt_${catCode}_${ymd}_${rand}`;
}

/**
 * Copies plain text immediately (sync fallback included for iOS Safari & HTTP LAN).
 */
function copyTextImmediately(text) {
  let clipboardPromise = null;
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    clipboardPromise = navigator.clipboard.writeText(text).catch(() => null);
  }
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.setAttribute('readonly', '');
    textArea.style.position = 'fixed';
    textArea.style.top = '-9999px';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    textArea.setSelectionRange(0, text.length);
    document.execCommand('copy');
    document.body.removeChild(textArea);
  } catch (e) {}
  return clipboardPromise;
}

/**
 * Smart copy:
 * - Mobile / Tablet: uploads receipt PNG to Supabase Storage and copies summary + link for LINE OA.
 * - Desktop PC: copies crisp PNG image directly to clipboard (Ctrl+V / Cmd+V).
 */
export async function copyReceiptImage(element, options = {}) {
  if (!element) throw new Error(options.notFoundMessage || 'ไม่พบข้อมูลเอกสาร');

  // Mobile path: pre-generate retention-tagged link and copy synchronously inside user gesture (iOS Safari safe)
  if (isMobileDevice() && !options.forceImageCopy) {
    const token = generateReceiptToken({
      category: options.category || 'monthly',
      tradingDate: options.tradingDate || null
    });
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://ladsawaivintage.vercel.app';
    const shareUrl = `${origin}/receipt/${token}`;
    const summaryText = options.summaryText ? String(options.summaryText).trim() : '';
    const copyPayload = summaryText ? `${summaryText}\nดูใบเสร็จ: ${shareUrl}` : shareUrl;

    // Copy immediately while user gesture is active on iOS Safari
    const clipPromise = copyTextImmediately(copyPayload);

    const blob = await toBlob(element, {
      pixelRatio: options.pixelRatio || 2,
      backgroundColor: options.backgroundColor || '#ffffff',
      cacheBust: true
    });
    if (!blob) throw new Error('ไม่สามารถสร้างรูปภาพใบเสร็จได้');

    const { error: uploadError } = await supabase.storage
      .from(RECEIPTS_BUCKET)
      .upload(`${token}.png`, blob, {
        contentType: 'image/png',
        cacheControl: '3600',
        upsert: true
      });

    if (uploadError) {
      throw new Error(
        `อัปโหลดรูปใบเสร็จไม่สำเร็จ (${uploadError.message}) — กรุณาตรวจสอบว่าสร้าง Storage Bucket "receipts" บน Supabase แล้ว`
      );
    }

    if (clipPromise) await clipPromise;

    return {
      type: 'link',
      url: shareUrl,
      message: options.mobileSuccessMessage || 'คัดลอกลิงก์ใบเสร็จแล้ว สามารถกดวางใน LINE OA ได้ทันที'
    };
  }

  // Desktop PC path: copy crisp PNG image to clipboard
  const blob = await toBlob(element, {
    pixelRatio: options.pixelRatio || 2.5,
    backgroundColor: options.backgroundColor || '#ffffff',
    cacheBust: true
  });

  if (!blob) throw new Error('ไม่สามารถแปลงเอกสารเป็นรูปภาพได้');

  if (typeof window !== 'undefined' && navigator.clipboard && window.ClipboardItem) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      return {
        type: 'clipboard',
        message: options.successMessage || 'คัดลอกรูปภาพแล้ว สามารถกดวาง (Ctrl+V) ใน LINE ได้ทันที'
      };
    } catch (err) {
      console.warn('Clipboard write error:', err);
      throw new Error('ไม่สามารถเข้าถึงคลิปบอร์ดได้: ' + (err.message || 'กรุณาลองใหม่อีกครั้ง'));
    }
  }

  throw new Error('เบราว์เซอร์นี้ไม่รองรับการคัดลอกรูปภาพลงคลิปบอร์ดโดยตรง');
}

/**
 * Shares receipt image via native Web Share API (Mobile LINE, Photos, AirDrop).
 */
export async function shareReceiptImage(element, filename = `receipt-${Date.now()}.png`, options = {}) {
  if (!element) throw new Error(options.notFoundMessage || 'ไม่พบข้อมูลเอกสาร');

  const blob = await toBlob(element, {
    pixelRatio: options.pixelRatio || 2.5,
    backgroundColor: options.backgroundColor || '#ffffff',
    cacheBust: true
  });

  if (!blob) throw new Error('ไม่สามารถแปลงเอกสารเป็นรูปภาพได้');

  const file = new File([blob], filename, { type: 'image/png' });

  if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: options.title || 'ใบแจ้งหนี้ / ใบเสร็จรับเงิน ลาดสวายวินเทจ',
        text: options.text || 'ใบแจ้งหนี้ / ใบเสร็จรับเงิน ตลาดนัดลาดสวายวินเทจ'
      });
      return { type: 'share', message: 'แชร์รูปภาพเรียบร้อย' };
    } catch (err) {
      if (err.name === 'AbortError') {
        return { type: 'cancelled', message: 'ยกเลิกการแชร์' };
      }
      throw err;
    }
  }

  if (typeof window !== 'undefined' && navigator.clipboard && window.ClipboardItem) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return {
        type: 'clipboard',
        message: 'อุปกรณ์นี้ไม่รองรับการแชร์โดยตรง ระบบได้คัดลอกรูปภาพแล้ว กดวางใน LINE ได้เลยครับ'
      };
    } catch (e) {}
  }

  throw new Error('อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับการแชร์รูปภาพ กรุณาใช้ปุ่ม "คัดลอก" แทน');
}

/**
 * Prints the exact preview DOM element on an 80mm thermal printer window.
 */
export async function printReceiptPreview80mm(element, title = 'ตั๋ว/ใบเสร็จรับเงิน') {
  if (!element) throw new Error('ไม่พบเอกสารสำหรับพิมพ์');
  const w = window.open('', '_blank', 'width=400,height=700');
  if (!w) throw new Error('เบราว์เซอร์บล็อกหน้าต่างป๊อปอัพ กรุณาอนุญาตการเปิดหน้าต่างใหม่');
  try {
    const dataUrl = await toPng(element, { pixelRatio: 2, backgroundColor: '#ffffff', cacheBust: true });
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title>
      <style>@page{size:80mm auto;margin:3mm;}body{margin:0;padding:0;background:#fff;display:flex;justify-content:center;}
      img{width:74mm;max-width:100%;height:auto;display:block;}</style></head><body>
      <img src="${dataUrl}" onload="setTimeout(()=>window.print(),150)" /></body></html>`);
    w.document.close();
  } catch (e) {
    w.close();
    throw e;
  }
}

export const shareOrCopyReceiptImage = shareReceiptImage;
