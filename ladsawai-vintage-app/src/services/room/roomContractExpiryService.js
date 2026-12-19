export const EXPIRY_MILESTONES = [90, 60, 30, 20, 15, 7];

const THAI_SHORT_MONTHS = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

const THAI_FULL_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

export function getBangkokTodayIso() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
}

/**
 * Computes signed integer days between Bangkok today and contract end_date.
 * Negative => already expired, 0 => expires today, positive => days remaining.
 */
export function calculateDaysRemaining(endDateStr) {
  if (!endDateStr) return null;
  const cleanEnd = String(endDateStr).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanEnd)) return null;

  const todayIso = getBangkokTodayIso();
  const todayMs = new Date(`${todayIso}T00:00:00+07:00`).getTime();
  const endMs = new Date(`${cleanEnd}T00:00:00+07:00`).getTime();
  if (Number.isNaN(todayMs) || Number.isNaN(endMs)) return null;

  return Math.round((endMs - todayMs) / (1000 * 60 * 60 * 24));
}

export function formatThaiDate(dateStr, { fullMonth = false } = {}) {
  if (!dateStr) return '-';
  const clean = String(dateStr).slice(0, 10);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return clean;
  const [y, m, d] = parts;
  const monthArr = fullMonth ? THAI_FULL_MONTHS : THAI_SHORT_MONTHS;
  return `${d} ${monthArr[m - 1] || m} ${y + 543}`;
}

/**
 * Classifies daysRemaining into exact milestone brackets: 0 (expired), 7, 15, 20, 30, 60, 90.
 */
export function getMilestoneBracket(daysRemaining) {
  if (daysRemaining === null || daysRemaining === undefined) return null;
  if (daysRemaining < 0) {
    return {
      milestone: 0,
      severity: 'expired',
      shortLabel: 'หมดสัญญาแล้ว',
      badgeText: `หมดสัญญาแล้ว ${Math.abs(daysRemaining).toLocaleString()} วัน`
    };
  }
  if (daysRemaining === 0) {
    return {
      milestone: 0,
      severity: 'expired',
      shortLabel: 'หมดสัญญาวันนี้',
      badgeText: 'หมดสัญญาวันนี้'
    };
  }
  if (daysRemaining <= 7) {
    return {
      milestone: 7,
      severity: 'critical',
      shortLabel: 'ระยะ 7 วัน',
      badgeText: `เหลือ ${daysRemaining} วัน (ระยะ 7 วัน)`
    };
  }
  if (daysRemaining <= 15) {
    return {
      milestone: 15,
      severity: 'high',
      shortLabel: 'ระยะ 15 วัน',
      badgeText: `เหลือ ${daysRemaining} วัน (ระยะ 15 วัน)`
    };
  }
  if (daysRemaining <= 20) {
    return {
      milestone: 20,
      severity: 'high',
      shortLabel: 'ระยะ 20 วัน',
      badgeText: `เหลือ ${daysRemaining} วัน (ระยะ 20 วัน)`
    };
  }
  if (daysRemaining <= 30) {
    return {
      milestone: 30,
      severity: 'medium',
      shortLabel: 'ระยะ 30 วัน',
      badgeText: `เหลือ ${daysRemaining} วัน (ระยะ 30 วัน)`
    };
  }
  if (daysRemaining <= 60) {
    return {
      milestone: 60,
      severity: 'notice',
      shortLabel: 'ระยะ 60 วัน',
      badgeText: `เหลือ ${daysRemaining} วัน (ระยะ 60 วัน)`
    };
  }
  if (daysRemaining <= 90) {
    return {
      milestone: 90,
      severity: 'info',
      shortLabel: 'ระยะ 90 วัน',
      badgeText: `เหลือ ${daysRemaining} วัน (ระยะ 90 วัน)`
    };
  }
  return null;
}

export function evaluateContractExpiry(contract, room = null, alertLogs = []) {
  if (!contract || contract.status !== 'active' || !contract.end_date) return null;
  const daysRemaining = calculateDaysRemaining(contract.end_date);
  const bracket = getMilestoneBracket(daysRemaining);
  if (!bracket) return null;

  const logsForContract = (alertLogs || []).filter((l) => l.contract_id === contract.id);
  const notifiedMilestones = new Set(logsForContract.map((l) => Number(l.milestone_days)));
  const currentMilestoneLog = logsForContract.find((l) => Number(l.milestone_days) === bracket.milestone) || null;
  const reachedMilestones = EXPIRY_MILESTONES.filter((m) => daysRemaining <= m);
  const isExactMilestoneDay = [90, 60, 30, 20, 15, 7, 0].includes(daysRemaining);

  return {
    contract,
    room,
    daysRemaining,
    ...bracket,
    isExactMilestoneDay,
    reachedMilestones,
    notifiedMilestones,
    isCurrentMilestoneNotified: notifiedMilestones.has(bracket.milestone),
    currentMilestoneLog
  };
}

/**
 * Evaluates all rooms' latest active contracts and returns sorted expiry alerts + milestone counts.
 */
export function getExpiringContractsSummary(rooms = [], contracts = [], alertLogs = []) {
  const activeContracts = (contracts || []).filter((c) => c.status === 'active');
  const seenRoomKeys = new Set();
  const alerts = [];

  for (const contract of activeContracts) {
    const room = (rooms || []).find((r) => r.id === contract.room_id || r.room_no === contract.room_no) || null;
    const roomKey = room?.id || contract.room_id || contract.room_no || contract.id;
    if (seenRoomKeys.has(roomKey)) continue;
    seenRoomKeys.add(roomKey);

    const evaluated = evaluateContractExpiry(contract, room, alertLogs);
    if (evaluated) alerts.push(evaluated);
  }

  alerts.sort((a, b) => a.daysRemaining - b.daysRemaining);

  const counts = { all: alerts.length, 0: 0, 7: 0, 15: 0, 20: 0, 30: 0, 60: 0, 90: 0 };
  let unacknowledgedCount = 0;
  let urgentCount = 0;

  for (const item of alerts) {
    counts[item.milestone] = (counts[item.milestone] || 0) + 1;
    if (!item.isCurrentMilestoneNotified) unacknowledgedCount++;
    if (item.daysRemaining <= 15) urgentCount++;
  }

  return { alerts, counts, unacknowledgedCount, urgentCount };
}

export function buildExpiryReminderMessage(item) {
  const roomNo = item?.room?.room_no || item?.contract?.room_no || '-';
  const tenantName = item?.contract?.tenant_name || 'ผู้เช่า';
  const contractNo = item?.contract?.contract_no || '-';
  const endDateThai = formatThaiDate(item?.contract?.end_date, { fullMonth: true });
  const days = item?.daysRemaining;

  const statusLine =
    days < 0
      ? `ได้ครบกำหนดสัญญาแล้วเมื่อวันที่ ${endDateThai} (เกินกำหนด ${Math.abs(days)} วัน)`
      : days === 0
      ? `ครบกำหนดสัญญาในวันนี้ (${endDateThai})`
      : `จะครบกำหนดสัญญาในวันที่ ${endDateThai} (คงเหลืออีก ${days} วัน)`;

  return [
    `เรียนคุณ ${tenantName} (ห้องเช่า ${roomNo})`,
    `ตลาดนัดลาดสวายวินเทจ ขอแจ้งเตือนสัญญาเช่าห้องเลขที่ ${contractNo}`,
    statusLine,
    `หากประสงค์ต่อสัญญาเช่า หรือแจ้งย้ายออก กรุณาติดต่อสำนักงานตลาดนัดล่วงหน้าครับ`,
    `สอบถามเพิ่มเติม โทร. 092-869-7774`
  ].join('\n');
}

export async function copyTextReliable(text) {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for HTTP LAN / iOS Safari
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
