import { supabase } from '@/lib/supabase';

const RECEIPTS_BUCKET = 'receipts';
const MONTHLY_RETENTION_DAYS = 90;
const ROOM_RETENTION_DAYS = 365;

function getBangkokTodayStr() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
}

function diffDaysBetween(olderIsoDate, newerIsoDate) {
  const a = new Date(`${olderIsoDate}T00:00:00+07:00`);
  const b = new Date(`${newerIsoDate}T00:00:00+07:00`);
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return 0;
  return Math.floor((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function parseReceiptFileMeta(file) {
  const name = String(file?.name || '');
  const m = name.match(/^rcpt_(d|m|r)_(\d{4})(\d{2})(\d{2})_[a-zA-Z0-9_-]+\.png$/);
  if (m) {
    const code = m[1];
    const dateStr = `${m[2]}-${m[3]}-${m[4]}`;
    const type = code === 'd' ? 'daily' : code === 'r' ? 'room' : 'monthly';
    return { name, type, dateStr, isLegacy: false };
  }
  const createdDate = file?.created_at ? String(file.created_at).slice(0, 10) : null;
  return { name, type: 'legacy', dateStr: createdDate, isLegacy: true };
}

async function listAllReceiptFiles() {
  const files = [];
  let offset = 0;
  const pageSize = 200;
  while (true) {
    const { data, error } = await supabase.storage
      .from(RECEIPTS_BUCKET)
      .list('', { limit: pageSize, offset, sortBy: { column: 'created_at', order: 'asc' } });
    if (error) throw error;
    if (!data || data.length === 0) break;
    files.push(...data.filter((f) => f.name && f.name.endsWith('.png')));
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return files;
}

export async function getReceiptStorageStats() {
  const files = await listAllReceiptFiles();
  const stats = { total: files.length, daily: 0, monthly: 0, room: 0, legacy: 0, totalBytes: 0 };
  files.forEach((f) => {
    const meta = parseReceiptFileMeta(f);
    stats[meta.type] = (stats[meta.type] || 0) + 1;
    stats.totalBytes += Number(f?.metadata?.size || 0);
  });
  return stats;
}

/**
 * Deletes ONLY temporary receipt images in Supabase Storage ('receipts' bucket)
 * that have passed their retention policy (never touches database transaction records):
 * - Daily / Off-grid ('d'): deleted when tradingDate <= latest closed date (keeps future advance tickets!)
 * - Monthly / Storage ('m') & legacy: deleted after 90 days
 * - Room rental ('r'): deleted after 365 days (1 contract year)
 */
export async function cleanupExpiredReceipts({ closingDate = null } = {}) {
  const todayStr = getBangkokTodayStr();
  let effectiveClosingDate = closingDate ? String(closingDate).slice(0, 10) : null;

  if (!effectiveClosingDate) {
    try {
      const { data } = await supabase
        .from('daily_closings')
        .select('date')
        .eq('status', 'CLOSED')
        .order('date', { ascending: false })
        .limit(1);
      if (data?.[0]?.date) {
        effectiveClosingDate = String(data[0].date).slice(0, 10);
      }
    } catch (e) {}
  }

  const files = await listAllReceiptFiles();
  const toDelete = [];
  const deletedByType = { daily: 0, monthly: 0, room: 0, legacy: 0 };

  for (const f of files) {
    const meta = parseReceiptFileMeta(f);
    let expired = false;

    if (meta.type === 'daily') {
      // Only delete daily/off-grid tickets whose trading date is <= closed date (future tickets stay safe)
      if (effectiveClosingDate && meta.dateStr && meta.dateStr <= effectiveClosingDate) {
        expired = true;
      }
    } else if (meta.type === 'monthly' || meta.type === 'legacy') {
      if (meta.dateStr && diffDaysBetween(meta.dateStr, todayStr) > MONTHLY_RETENTION_DAYS) {
        expired = true;
      }
    } else if (meta.type === 'room') {
      if (meta.dateStr && diffDaysBetween(meta.dateStr, todayStr) > ROOM_RETENTION_DAYS) {
        expired = true;
      }
    }

    if (expired) {
      toDelete.push(meta.name);
      deletedByType[meta.type] = (deletedByType[meta.type] || 0) + 1;
    }
  }

  if (toDelete.length > 0) {
    for (let i = 0; i < toDelete.length; i += 100) {
      const batch = toDelete.slice(i, i + 100);
      const { error } = await supabase.storage.from(RECEIPTS_BUCKET).remove(batch);
      if (error) throw error;
    }
  }

  return {
    deletedCount: toDelete.length,
    keptCount: files.length - toDelete.length,
    deletedByType,
    closingDateUsed: effectiveClosingDate
  };
}
