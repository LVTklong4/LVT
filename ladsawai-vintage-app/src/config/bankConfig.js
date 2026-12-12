/**
 * Configuration for Bank Accounts across LVT System
 * - MARKET: ธนาคารกสิกรไทย สำหรับแผงค้ารายวัน/รายเดือนทั่วไป
 * - ROOM: ธนาคารไทยพาณิชย์ สำหรับห้องเช่า/ห้องพัก (เฉพาะกิจ)
 */

export const BANK_ACCOUNTS = {
  MARKET: {
    id: 'kbank',
    key: 'MARKET',
    bankName: 'ธนาคารกสิกรไทย',
    bankCode: 'KBANK',
    accountName: 'บจก.เดอะเบสพัฒนาและธุรกิจ',
    accountNumber: '204-1-25235-1',
    branch: '',
    accountType: 'กระแสรายวัน/ออมทรัพย์',
    badgeColor: 'text-green-700 bg-green-50 border-green-200'
  },
  ROOM: {
    id: 'scb_room',
    key: 'ROOM',
    bankName: 'ธนาคารไทยพาณิชย์',
    bankCode: 'SCB',
    accountName: 'นาย ทรงยศ ขอจุลช้วน',
    accountNumber: '429-233518-4',
    branch: 'บิ๊กซี ลำลูกกา 2 (คลอง 4)',
    accountType: 'เงินฝากออมทรัพย์',
    badgeColor: 'text-purple-700 bg-purple-50 border-purple-200'
  }
};

/**
 * Determine if a transaction or contract belongs to room rental
 */
export function isRoomRental(itemOrCategory) {
  if (!itemOrCategory) return false;
  if (typeof itemOrCategory === 'string') {
    return (
      itemOrCategory.includes('ห้องเช่า') ||
      itemOrCategory.includes('ห้องพัก') ||
      itemOrCategory === 'Room'
    );
  }
  
  if (itemOrCategory.customer_type === 'Room') return true;
  if (itemOrCategory.type === 'Room') return true;
  
  const cat = itemOrCategory.category || '';
  if (cat.includes('ห้องเช่า') || cat.includes('ห้องพัก')) return true;

  const desc = itemOrCategory.description || itemOrCategory.note || '';
  if (desc.includes('ห้องเช่า') || desc.includes('ห้องพัก')) return true;

  return false;
}

/**
 * Get the relevant bank account based on the contract or category
 */
export function getBankAccount(itemOrCategory) {
  return isRoomRental(itemOrCategory) ? BANK_ACCOUNTS.ROOM : BANK_ACCOUNTS.MARKET;
}
