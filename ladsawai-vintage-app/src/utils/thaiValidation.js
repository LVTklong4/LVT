/**
 * ตรวจสอบเลขบัตรประชาชนไทย 13 หลัก ด้วยสูตร Checksum มาตรฐานกรมการปกครอง
 * @param {string} id
 * @returns {boolean}
 */
export function validateThaiId(id) {
  const clean = String(id || '').replace(/\D/g, '');
  if (clean.length !== 13) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(clean[i]) * (13 - i);
  }
  const checkDigit = (11 - (sum % 11)) % 10;
  return checkDigit === Number(clean[12]);
}

/**
 * ตรวจสอบเบอร์โทรศัพท์มือถือประเทศไทย (10 หลัก ขึ้นต้นด้วย 0)
 * @param {string} phone
 * @returns {boolean}
 */
export function validateThaiMobile(phone) {
  const clean = String(phone || '').replace(/\D/g, '');
  return /^0[0-9]{9}$/.test(clean);
}

/**
 * จัดรูปแบบที่อยู่ภาษาไทยตามมาตรฐาน (กทม. ใช้ แขวง/เขต ไม่ใส่ จังหวัด)
 */
export function formatThaiAddress({ addressDetail = '', province = '', district = '', subdistrict = '', zipCode = '' }) {
  const parts = [];
  if (addressDetail.trim()) parts.push(addressDetail.trim());
  const isBkk = province === 'กรุงเทพมหานคร';
  if (subdistrict) parts.push(`${isBkk ? 'แขวง' : 'ตำบล'}${subdistrict}`);
  if (district) parts.push(`${isBkk ? 'เขต' : 'อำเภอ'}${district}`);
  if (province) parts.push(isBkk ? 'กรุงเทพมหานคร' : `จังหวัด${province}`);
  if (zipCode) parts.push(String(zipCode));
  return parts.join(' ').trim();
}
