/**
 * LINE Per-User Rich Menu Management & Safe Lifecycle Downgrade Service
 * - Linking / unlinking a user's Rich Menu is 100% FREE (0 Push Quota) on LINE OA.
 * - Strictly respects LINE_TEST_MODE=true so real customers are never touched during testing.
 */
import { isLineTestMode, isLineTestUser } from './lineAuthService';
import { normalizeThaiPhoneNumber, getBookingMonthKey, getBangkokCurrentMonthKey } from './lineService';
import { parseNumber } from '@/utils/numberHelper';

const LINE_API_URL = 'https://api.line.me/v2/bot';
let cachedVendorRichMenuId = null;

/**
 * Resolves the active Vendor (Member) Rich Menu ID from env or LINE Rich Menu list.
 */
export async function getVendorRichMenuId() {
  const fromEnv = (process.env.LINE_VENDOR_RICH_MENU_ID || '').trim();
  if (fromEnv) return fromEnv;
  if (cachedVendorRichMenuId) return cachedVendorRichMenuId;

  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) return null;

  try {
    const res = await fetch(`${LINE_API_URL}/richmenu/list`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => ({}));
    const list = json.richmenus || [];
    const match =
      list.find(rm => rm.name === 'LVT Vendor Menu') ||
      list.find(rm => rm.name === 'LVT Vendor Menu (Test Sandbox)') ||
      list[0];
    if (match?.richMenuId) {
      cachedVendorRichMenuId = match.richMenuId;
      return match.richMenuId;
    }
    return null;
  } catch (err) {
    console.warn('[RichMenu] Failed to list rich menus:', err?.message);
    return null;
  }
}

/**
 * Switches a specific LINE user to the Vendor (Member) 4-button Rich Menu.
 * FREE (0 Push Quota).
 */
export async function linkVendorRichMenuToUser(lineUserId) {
  if (!lineUserId) return { ok: false, reason: 'missing_user_id' };
  if (isLineTestMode() && !isLineTestUser(lineUserId)) {
    return { ok: false, skippedByTestMode: true, reason: 'test_mode_guard' };
  }

  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) return { ok: false, reason: 'missing_token' };

  const richMenuId = await getVendorRichMenuId();
  if (!richMenuId) return { ok: false, reason: 'vendor_rich_menu_not_found' };

  try {
    const res = await fetch(
      `${LINE_API_URL}/user/${encodeURIComponent(lineUserId)}/richmenu/${encodeURIComponent(richMenuId)}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      }
    );
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      console.warn('[RichMenu] Link failed:', res.status, txt);
      return { ok: false, status: res.status, error: txt };
    }
    return { ok: true, richMenuId };
  } catch (err) {
    console.warn('[RichMenu] Link exception:', err?.message);
    return { ok: false, error: err.message };
  }
}

/**
 * Unlinks a specific LINE user's custom Rich Menu so LINE reverts them to the Default (General Customer) Rich Menu.
 * FREE (0 Push Quota).
 */
export async function unlinkVendorRichMenuFromUser(lineUserId) {
  if (!lineUserId) return { ok: false, reason: 'missing_user_id' };
  if (isLineTestMode() && !isLineTestUser(lineUserId)) {
    return { ok: false, skippedByTestMode: true, reason: 'test_mode_guard' };
  }

  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) return { ok: false, reason: 'missing_token' };

  try {
    const res = await fetch(
      `${LINE_API_URL}/user/${encodeURIComponent(lineUserId)}/richmenu`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      }
    );
    // 404 means user had no per-user rich menu linked — treat as already reverted
    if (!res.ok && res.status !== 404) {
      const txt = await res.text().catch(() => '');
      console.warn('[RichMenu] Unlink failed:', res.status, txt);
      return { ok: false, status: res.status, error: txt };
    }
    return { ok: true };
  } catch (err) {
    console.warn('[RichMenu] Unlink exception:', err?.message);
    return { ok: false, error: err.message };
  }
}

/**
 * Safely checks whether a customer phone STILL has ANY active or unpaid asset
 * (Monthly Stall, Room Rental, or Storage) before downgrading their Rich Menu on non-renewal.
 *
 * Rules to protect customers:
 * - If they still have ANY active monthly contract in current/future month that is NOT marked ไม่ต่อสัญญา, KEEP member menu.
 * - If they marked ไม่ต่อสัญญา mid-month, KEEP member menu until the current month ends OR remaining debt is 0 AND move_out_date has passed.
 * - If they still have ANY active room contract or active storage, KEEP member menu.
 * - Only revert Rich Menu to general customer when ZERO active/unpaid assets remain!
 */
export async function syncMemberRichMenuByPhone(supabaseAdmin, rawPhone, now = new Date()) {
  const cleanPhone = normalizeThaiPhoneNumber(rawPhone);
  if (!cleanPhone || cleanPhone.length < 9) return { changed: false, reason: 'invalid_phone' };

  const { data: boundUsers } = await supabaseAdmin
    .from('line_users')
    .select('line_user_id, phone, rich_menu_tier')
    .eq('phone', cleanPhone);

  if (!boundUsers || boundUsers.length === 0) {
    return { changed: false, reason: 'not_linked' };
  }

  const tail4 = cleanPhone.slice(-4);
  const mid4 = cleanPhone.slice(-8, -4);
  const pattern = `%${mid4}%${tail4}%`;
  const currentMonthKey = getBangkokCurrentMonthKey(now);
  const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });

  const [monthlyRes, roomRes, storageRes] = await Promise.all([
    supabaseAdmin
      .from('monthly_bookings')
      .select('id, phone, booking_month, total_price, paid_amount, status, customer_type, renewal_status, move_out_date')
      .ilike('phone', pattern)
      .neq('status', 'ยกเลิก')
      .limit(40),
    supabaseAdmin
      .from('room_contracts')
      .select('id, phone, status')
      .ilike('phone', pattern)
      .limit(10),
    supabaseAdmin
      .from('storage')
      .select('id, phone, status')
      .ilike('phone', pattern)
      .limit(10)
  ]);

  const myMonthly = (monthlyRes.data || []).filter(
    m => normalizeThaiPhoneNumber(m.phone) === cleanPhone && m.customer_type !== 'Regular'
  );
  const myRooms = (roomRes.data || []).filter(
    r => normalizeThaiPhoneNumber(r.phone) === cleanPhone &&
      !['terminated', 'cancelled', 'ended'].includes(String(r.status || '').toLowerCase())
  );
  const myStorage = (storageRes.data || []).filter(
    s => normalizeThaiPhoneNumber(s.phone) === cleanPhone &&
      !['ยกเลิก', 'รับคืนแล้ว', 'คืนของแล้ว'].includes(String(s.status || '').trim())
  );

  // Determine whether any monthly contract still needs active member access
  const hasActiveOrUnpaidMonthly = myMonthly.some(m => {
    const mk = getBookingMonthKey(m.booking_month);
    const rem = Math.max(0, parseNumber(m.total_price) - parseNumber(m.paid_amount));
    // Unpaid balance on any contract still needs access to view bill / submit slip
    if (rem > 0) return true;
    // Future month active contract (not non-renewing)
    if (mk && mk > currentMonthKey && m.renewal_status !== 'ไม่ต่อสัญญา') return true;
    // Current month contract: keep access until month ends unless explicitly moved out before today
    if (mk && mk === currentMonthKey) {
      if (m.renewal_status !== 'ไม่ต่อสัญญา') return true;
      if (!m.move_out_date) return true; // Still selling until end of current month
      if (String(m.move_out_date).split('T')[0] >= todayStr) return true;
    }
    return false;
  });

  const shouldHaveVendorMenu = hasActiveOrUnpaidMonthly || myRooms.length > 0 || myStorage.length > 0;
  const targetTier = shouldHaveVendorMenu ? 'vendor' : 'general';

  const results = [];
  for (const u of boundUsers) {
    if (shouldHaveVendorMenu && u.rich_menu_tier !== 'vendor') {
      const r = await linkVendorRichMenuToUser(u.line_user_id);
      if (r.ok) {
        await supabaseAdmin
          .from('line_users')
          .update({ rich_menu_tier: 'vendor', updated_at: new Date().toISOString() })
          .eq('line_user_id', u.line_user_id);
      }
      results.push({ lineUserId: u.line_user_id, action: 'linked', ...r });
    } else if (!shouldHaveVendorMenu && u.rich_menu_tier !== 'general') {
      const r = await unlinkVendorRichMenuFromUser(u.line_user_id);
      if (r.ok) {
        await supabaseAdmin
          .from('line_users')
          .update({ rich_menu_tier: 'general', updated_at: new Date().toISOString() })
          .eq('line_user_id', u.line_user_id);
      }
      results.push({ lineUserId: u.line_user_id, action: 'unlinked', ...r });
    }
  }

  return {
    changed: results.some(r => r.ok),
    shouldHaveVendorMenu,
    targetTier,
    results
  };
}
